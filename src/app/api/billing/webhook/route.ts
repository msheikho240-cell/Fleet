import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { stripe, subscriptionToCompany, verifyStripeEvent, type StripeSubscription } from "@/lib/stripe";

/**
 * POST /api/billing/webhook — Stripe tells us about payments and plan changes.
 * In the Stripe dashboard add this URL and the events:
 * checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.payment_failed
 */
export async function POST(req: NextRequest) {
  const payload = await req.text();
  const event = verifyStripeEvent(payload, req.headers.get("stripe-signature"));
  if (!event) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });

  try {
    const obj = event.data.object as Record<string, unknown>;

    switch (event.type) {
      case "checkout.session.completed": {
        const companyId = (obj.client_reference_id as string) || (obj.metadata as Record<string, string> | undefined)?.companyId;
        const subId = obj.subscription as string | null;
        if (companyId && subId) {
          const sub = await stripe<StripeSubscription>("GET", `/subscriptions/${subId}`);
          await prisma.company.updateMany({ where: { id: companyId }, data: subscriptionToCompany(sub) });
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = obj as unknown as StripeSubscription;
        const company = await findCompany(sub);
        if (company) {
          const data = event.type === "customer.subscription.deleted" ? { ...subscriptionToCompany(sub), status: "CANCELED" as const } : subscriptionToCompany(sub);
          await prisma.company.update({ where: { id: company.id }, data });
        }
        break;
      }
      case "invoice.payment_failed": {
        const customer = obj.customer as string | undefined;
        if (customer) {
          await prisma.company.updateMany({ where: { stripeCustomerId: customer, status: "ACTIVE" }, data: { status: "PAST_DUE" } });
        }
        break;
      }
    }
  } catch (err) {
    console.error("Stripe webhook error:", err);
    return NextResponse.json({ error: "Webhook handling failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

async function findCompany(sub: StripeSubscription) {
  return (
    (await prisma.company.findFirst({ where: { stripeSubscriptionId: sub.id } })) ||
    (sub.metadata?.companyId ? await prisma.company.findUnique({ where: { id: sub.metadata.companyId } }) : null) ||
    (typeof sub.customer === "string" ? await prisma.company.findFirst({ where: { stripeCustomerId: sub.customer } }) : null)
  );
}
