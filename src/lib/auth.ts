import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || "dev-secret-change-in-production");

export type UserRole = "SUPER_ADMIN" | "ADMIN" | "DRIVER";

export interface TokenPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  /** The company (tenant) this user works for. Only a platform owner may have none. */
  companyId: string | null;
}

export async function createToken(payload: TokenPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(SECRET);
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as TokenPayload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<TokenPayload | null> {
  const token = cookies().get("token")?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function getSessionFromRequest(req: NextRequest): Promise<TokenPayload | null> {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;
  return verifyToken(token);
}

export const SESSION_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 60 * 60 * 12, // 12 hours
  path: "/",
};

export function isAdminRole(role: string | undefined | null): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

function deny(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export interface AuthContext {
  session: TokenPayload;
  /** Every query must be filtered by this. */
  companyId: string;
  isAdmin: boolean;
}

/**
 * Check the caller and return their company. Use in every company API route:
 *   const auth = await authorize(req, "ADMIN"); if (auth instanceof Response) return auth;
 * "DRIVER" lets drivers and admins through; "ADMIN" lets company admins and the platform owner through.
 */
export async function authorize(req: NextRequest, level: "ADMIN" | "DRIVER"): Promise<AuthContext | Response> {
  const session = await getSessionFromRequest(req);
  if (!session) return deny(401, "Not authenticated");
  const admin = isAdminRole(session.role);
  if (level === "ADMIN" && !admin) return deny(403, "Not authorised");
  if (!session.companyId) {
    // Old sessions from before companies existed, or a platform owner with no company of their own
    return deny(401, "Please sign in again");
  }
  // A paused or closed company is shut out at once, even mid-session
  if (session.role !== "SUPER_ADMIN" && (await companyLockedOut(session.companyId))) {
    return NextResponse.json({ error: "This account is paused. Please contact support.", locked: true }, { status: 403 });
  }
  return { session, companyId: session.companyId, isAdmin: admin };
}

const lockCache = new Map<string, { locked: boolean; at: number }>();

/** Paused (SUSPENDED) or closed. Cached for a few seconds so it isn't a query on every request. */
export async function companyLockedOut(companyId: string): Promise<boolean> {
  const hit = lockCache.get(companyId);
  if (hit && Date.now() - hit.at < 10_000) return hit.locked;
  const { default: prisma } = await import("@/lib/db");
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { status: true, closedAt: true } });
  const locked = !c || c.status === "SUSPENDED" || !!c.closedAt;
  lockCache.set(companyId, { locked, at: Date.now() });
  return locked;
}

/** Forget the cached state after the platform owner changes a company. */
export function clearCompanyLock(companyId: string) {
  lockCache.delete(companyId);
}

/** Platform owner only (manages every company). */
export async function authorizePlatform(req: NextRequest): Promise<TokenPayload | Response> {
  const session = await getSessionFromRequest(req);
  if (!session) return deny(401, "Not authenticated");
  if (session.role !== "SUPER_ADMIN") return deny(403, "Not authorised");
  return session;
}
