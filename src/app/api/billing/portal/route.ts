import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { stripe, stripeEnabled } from "@/lib/stripe";

/** POST /api/billing/portal — Stripe customer portal (cards, invoices, cancel). Company admin. */
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  if (!stripeEnabled()) return NextResponse.json({ error: "Online payments aren't switched on yet" }, { status: 501 });

  const company = await prisma.company.findUnique({ where: { id: auth.companyId }, select: { stripeCustomerId: true } });
  if (!company?.stripeCustomerId) return NextResponse.json({ error: "No billing account yet — choose a plan first" }, { status: 400 });

  try {
    const base = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
    const portal = await stripe<{ url: string }>("POST", "/billing_portal/sessions", {
      customer: company.stripeCustomerId,
      return_url: `${base}/admin/settings?tab=billing`,
    });
    return NextResponse.json({ url: portal.url });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Payment provider error" }, { status: 502 });
  }
}
