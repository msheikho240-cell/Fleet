import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { geocodePostcode, getDepot, normalisePostcode } from "@/lib/geo";
import { planInfo, subscriptionState } from "@/lib/plans";
import { parsePrefixes } from "@/lib/tracking";
import type { LatLng } from "@/lib/route-math";

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "company"
  );
}

export async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; await prisma.company.findUnique({ where: { slug }, select: { id: true } }); i++) {
    slug = `${base}-${i}`;
  }
  return slug;
}

export function getCompany(companyId: string) {
  return prisma.company.findUnique({ where: { id: companyId } });
}

/** The company's depot (where vans start). Falls back to DEPOT_POSTCODE from the environment. */
export async function getCompanyDepot(companyId: string): Promise<{ depot: LatLng | null; postcode: string }> {
  const c = await prisma.company.findUnique({
    where: { id: companyId },
    select: { depotPostcode: true, depotLat: true, depotLng: true },
  });
  if (c?.depotLat != null && c.depotLng != null) {
    return { depot: { lat: c.depotLat, lng: c.depotLng }, postcode: c.depotPostcode || "" };
  }
  if (c?.depotPostcode) {
    const ll = await geocodePostcode(c.depotPostcode);
    if (ll) {
      await prisma.company.update({ where: { id: companyId }, data: { depotLat: ll.lat, depotLng: ll.lng } });
      return { depot: ll, postcode: normalisePostcode(c.depotPostcode) };
    }
  }
  return { depot: await getDepot(), postcode: process.env.DEPOT_POSTCODE || "HP18 9QQ" };
}

export async function companyPrefixes(companyId: string): Promise<string[]> {
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { trackingPrefixes: true } });
  return parsePrefixes(c?.trackingPrefixes);
}

function startOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export async function companyUsage(companyId: string) {
  const [drivers, ordersThisMonth] = await Promise.all([
    prisma.user.count({ where: { companyId, role: "DRIVER", active: true } }),
    prisma.order.count({ where: { companyId, createdAt: { gte: startOfMonth() } } }),
  ]);
  return { drivers, ordersThisMonth };
}

function paymentRequired(error: string) {
  return NextResponse.json({ error, upgrade: true }, { status: 402 });
}

/** null if the company may add `count` orders now, otherwise the error response to return. */
export async function checkOrderAllowance(companyId: string, count = 1): Promise<Response | null> {
  const c = await getCompany(companyId);
  if (!c) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  const state = subscriptionState(c);
  if (!state.active) return paymentRequired(state.message || "Your subscription is not active");
  const limit = planInfo(c.plan).ordersPerMonth;
  if (limit != null) {
    const { ordersThisMonth } = await companyUsage(companyId);
    if (ordersThisMonth + count > limit) {
      const left = Math.max(0, limit - ordersThisMonth);
      return paymentRequired(
        `Your ${planInfo(c.plan).name} plan includes ${limit.toLocaleString("en-GB")} orders a month (${left} left). Upgrade in Settings to add more.`
      );
    }
  }
  return null;
}

export async function checkDriverAllowance(companyId: string): Promise<Response | null> {
  const c = await getCompany(companyId);
  if (!c) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  const state = subscriptionState(c);
  if (!state.active) return paymentRequired(state.message || "Your subscription is not active");
  const limit = planInfo(c.plan).drivers;
  if (limit != null) {
    const { drivers } = await companyUsage(companyId);
    if (drivers >= limit) {
      return paymentRequired(`Your ${planInfo(c.plan).name} plan includes ${limit} drivers. Upgrade in Settings to add more.`);
    }
  }
  return null;
}

/** null if the subscription is usable (for creating routes etc.). */
export async function checkActive(companyId: string): Promise<Response | null> {
  const c = await getCompany(companyId);
  if (!c) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  const state = subscriptionState(c);
  return state.active ? null : paymentRequired(state.message || "Your subscription is not active");
}

/** A tracking number that isn't used yet. */
export async function uniqueTrackingNumber(prefix: string): Promise<string> {
  const { generateTrackingNumber } = await import("@/lib/tracking");
  for (let i = 0; i < 6; i++) {
    const tn = generateTrackingNumber(prefix);
    const taken = await prisma.order.findUnique({ where: { trackingNumber: tn }, select: { id: true } });
    if (!taken) return tn;
  }
  return generateTrackingNumber(prefix);
}
