import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { PAID_PLANS, type PlanId } from "@/lib/plans";
import { priceIdFor, stripe, stripeEnabled } from "@/lib/stripe";

function appUrl(req: NextRequest) {
  return (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
}

/** POST /api/billing/checkout { plan } — returns a Stripe Checkout URL (company admin). */
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  if (!stripeEnabled()) {
    return NextResponse.json({ error: "Online payments aren't switched on yet — contact us to change plan." }, { status: 501 });
  }

  const { plan } = (await req.json().catch(() => ({}))) as { plan?: PlanId };
  if (!plan || !PAID_PLANS.includes(plan)) return NextResponse.json({ error: "Choose a plan" }, { status: 400 });
  const price = priceIdFor(plan);
  if (!price) return NextResponse.json({ error: `STRIPE_PRICE_${plan} is not set` }, { status: 500 });

  const company = await prisma.company.findUnique({ where: { id: auth.companyId } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  try {
    // Already paying? Changing plan happens in the billing portal so proration is handled by Stripe.
    if (company.stripeSubscriptionId && company.status === "ACTIVE" && company.stripeCustomerId) {
      const portal = await stripe<{ url: string }>("POST", "/billing_portal/sessions", {
        customer: company.stripeCustomerId,
        return_url: `${appUrl(req)}/admin/settings?tab=billing`,
      });
      return NextResponse.json({ url: portal.url });
    }

    let customer = company.stripeCustomerId;
    if (!customer) {
      const c = await stripe<{ id: string }>("POST", "/customers", {
        name: company.name,
        email: company.email || auth.session.email,
        "metadata[companyId]": company.id,
      });
      customer = c.id;
      await prisma.company.update({ where: { id: company.id }, data: { stripeCustomerId: customer } });
    }

    const session = await stripe<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: company.id,
      "line_items[0][price]": price,
      "line_items[0][quantity]": 1,
      "metadata[companyId]": company.id,
      "subscription_data[metadata][companyId]": company.id,
      allow_promotion_codes: true,
      success_url: `${appUrl(req)}/admin/settings?tab=billing&paid=1`,
      cancel_url: `${appUrl(req)}/admin/settings?tab=billing`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("Stripe checkout error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Payment provider error" }, { status: 502 });
  }
}
