import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { companyUsage } from "@/lib/company";
import { effectiveLimits, PLANS, planInfo, subscriptionState } from "@/lib/plans";
import { geocodePostcode, normalisePostcode } from "@/lib/geo";
import { parsePrefixes } from "@/lib/tracking";
import { stripeEnabled } from "@/lib/stripe";
import { z } from "zod";

// GET /api/company — profile, plan, usage (company admin)
export async function GET(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const company = await prisma.company.findUnique({ where: { id: auth.companyId } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  const usage = await companyUsage(company.id);

  return NextResponse.json({
    company: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      email: company.email,
      phone: company.phone,
      brandColor: company.brandColor,
      trackingPrefixes: company.trackingPrefixes,
      depotPostcode: company.depotPostcode,
      plan: company.plan,
      status: company.status,
      trialEndsAt: company.trialEndsAt,
      currentPeriodEnd: company.currentPeriodEnd,
      hasBilling: !!company.stripeCustomerId,
      createdAt: company.createdAt,
    },
    // The plan's details, with any limits the platform owner set for this company
    plan: (() => {
      const eff = effectiveLimits(company);
      return { ...planInfo(company.plan), drivers: eff.drivers, ordersPerMonth: eff.ordersPerMonth, api: eff.api };
    })(),
    subscription: subscriptionState(company),
    usage,
    plans: Object.values(PLANS),
    billingEnabled: stripeEnabled(),
  });
}

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  trackingPrefixes: z.string().max(40).optional(),
  depotPostcode: z.string().trim().max(10).nullable().optional(),
});

// PATCH /api/company — update profile (company admin)
export async function PATCH(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Please check the form" }, { status: 400 });
  }

  const update: Record<string, unknown> = { ...data };
  if (data.trackingPrefixes !== undefined) update.trackingPrefixes = parsePrefixes(data.trackingPrefixes).join(",");
  if (data.depotPostcode !== undefined) {
    if (data.depotPostcode) {
      const pc = normalisePostcode(data.depotPostcode);
      const ll = await geocodePostcode(pc);
      if (!ll) return NextResponse.json({ error: "We couldn't find that depot postcode" }, { status: 400 });
      Object.assign(update, { depotPostcode: pc, depotLat: ll.lat, depotLng: ll.lng });
    } else {
      Object.assign(update, { depotPostcode: null, depotLat: null, depotLng: null });
    }
  }

  const company = await prisma.company.update({ where: { id: auth.companyId }, data: update });
  return NextResponse.json({ company: { id: company.id, name: company.name } });
}
