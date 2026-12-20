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
  return { session, companyId: session.companyId, isAdmin: admin };
}

/** Platform owner only (manages every company). */
export async function authorizePlatform(req: NextRequest): Promise<TokenPayload | Response> {
  const session = await getSessionFromRequest(req);
  if (!session) return deny(401, "Not authenticated");
  if (session.role !== "SUPER_ADMIN") return deny(403, "Not authorised");
  return session;
}
