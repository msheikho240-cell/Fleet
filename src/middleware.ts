import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";

const PUBLIC_PREFIXES = [
  "/track",
  "/signup",
  "/api/auth",
  "/api/tracking",
  "/api/files",
  "/api/v1", // third-party API: checks its own API key
  "/api/billing/webhook", // Stripe: checks its own signature
  "/_next",
  "/favicon",
  "/icons",
];
const PUBLIC_FILES = ["/", "/login", "/manifest.webmanifest", "/icon.svg", "/apple-icon.png", "/robots.txt"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public routes — no auth needed
  if (PUBLIC_FILES.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const isApi = pathname.startsWith("/api/");
  const token = req.cookies.get("token")?.value;
  const session = token ? await verifyToken(token) : null;

  if (!session) {
    // APIs answer with JSON; pages go to the login screen
    const res = isApi
      ? NextResponse.json({ error: "Not authenticated" }, { status: 401 })
      : NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname)}`, req.url));
    if (token) res.cookies.delete("token");
    return res;
  }

  const isAdmin = session.role === "ADMIN" || session.role === "SUPER_ADMIN";

  // Role-based route protection
  if (pathname.startsWith("/platform") && session.role !== "SUPER_ADMIN") {
    return NextResponse.redirect(new URL(isAdmin ? "/admin/overview" : "/driver/dashboard", req.url));
  }
  if (pathname.startsWith("/admin") && !isAdmin) {
    return NextResponse.redirect(new URL("/driver/dashboard", req.url));
  }
  // Sessions from before companies existed must sign in again
  if (!session.companyId && session.role !== "SUPER_ADMIN" && !isApi) {
    const res = NextResponse.redirect(new URL("/login", req.url));
    res.cookies.delete("token");
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|uploads|icons).*)"],
};
