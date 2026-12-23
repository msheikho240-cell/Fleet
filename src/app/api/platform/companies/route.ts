import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorizePlatform } from "@/lib/auth";
import { effectiveLimits, isLockedOut, planInfo, subscriptionState, TRIAL_DAYS } from "@/lib/plans";
import { isValidPrefix } from "@/lib/tracking";
import { uniqueSlug } from "@/lib/company";
import { geocodePostcode, normalisePostcode } from "@/lib/geo";
import { parseLocalDate } from "@/lib/dates";
import { tempPassword } from "@/lib/passwords";
import bcrypt from "bcryptjs";
import { z } from "zod";

/** GET /api/platform/companies — every company with usage and revenue (platform owner). */
export async function GET(req: NextRequest) {
  const session = await authorizePlatform(req);
  if (session instanceof Response) return session;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const weekAgo = new Date(now.getTime() - 7 * 86400000);

  const [companies, monthOrders, weekOrders, drivers, admins, lastOrders, totalOrders, allOrders] = await Promise.all([
    prisma.company.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.order.groupBy({ by: ["companyId"], where: { createdAt: { gte: monthStart } }, _count: { _all: true } }),
    prisma.order.groupBy({ by: ["companyId"], where: { createdAt: { gte: weekAgo } }, _count: { _all: true } }),
    prisma.user.groupBy({ by: ["companyId"], where: { role: "DRIVER", active: true }, _count: { _all: true } }),
    prisma.user.findMany({
      where: { role: { in: ["ADMIN", "SUPER_ADMIN"] } },
      select: { companyId: true, name: true, email: true, phone: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.order.groupBy({ by: ["companyId"], _max: { createdAt: true } }),
    prisma.order.count(),
    prisma.order.groupBy({ by: ["companyId"], _count: { _all: true } }),
  ]);

  const count = (rows: { companyId: string | null; _count: { _all: number } }[], id: string) =>
    rows.find((r) => r.companyId === id)?._count._all || 0;

  const rows = companies.map((c) => {
    const plan = planInfo(c.plan);
    const sub = subscriptionState(c);
    const limits = effectiveLimits(c);
    const owner = admins.find((a) => a.companyId === c.id);
    const isOwnCompany = c.id === session.companyId;
    const paying = c.status === "ACTIVE" && sub.active && plan.price > 0 && !isOwnCompany && !c.closedAt;
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      email: c.email,
      phone: c.phone,
      plan: c.plan,
      planName: plan.name,
      price: plan.price,
      status: c.status,
      locked: isLockedOut(c),
      closedAt: c.closedAt,
      message: sub.message,
      active: sub.active,
      trialDaysLeft: sub.trialDaysLeft,
      trialEndsAt: c.trialEndsAt,
      currentPeriodEnd: c.currentPeriodEnd,
      hasStripe: !!c.stripeSubscriptionId,
      controls: {
        maxDrivers: c.maxDrivers,
        maxOrdersPerMonth: c.maxOrdersPerMonth,
        apiAccess: c.apiAccess,
        csvImport: c.csvImport,
        ownerNote: c.ownerNote,
        planApi: plan.api,
        planDrivers: plan.drivers,
        planOrders: plan.ordersPerMonth,
      },
      isOwnCompany,
      paying,
      contact: owner ? { name: owner.name, email: owner.email, phone: owner.phone } : null,
      usage: {
        drivers: count(drivers, c.id),
        driverLimit: limits.drivers,
        ordersThisMonth: count(monthOrders, c.id),
        orderLimit: limits.ordersPerMonth,
        totalOrders: count(allOrders, c.id),
        ordersThisWeek: count(weekOrders, c.id),
      },
      lastOrderAt: lastOrders.find((r) => r.companyId === c.id)?._max.createdAt || null,
      createdAt: c.createdAt,
    };
  });

  const mrr = rows.filter((r) => r.paying).reduce((s, r) => s + r.price, 0);

  return NextResponse.json({
    companies: rows,
    totals: {
      companies: rows.length,
      paying: rows.filter((r) => r.paying).length,
      trialing: rows.filter((r) => r.status === "TRIALING" && r.active).length,
      inactive: rows.filter((r) => !r.active).length,
      mrr,
      arr: mrr * 12,
      ordersThisMonth: monthOrders.reduce((s, r) => s + r._count._all, 0),
      totalOrders,
      drivers: drivers.reduce((s, r) => s + r._count._all, 0),
    },
  });
}

const createSchema = z.object({
  companyName: z.string().trim().min(2).max(80),
  adminName: z.string().trim().min(2).max(80),
  adminEmail: z.string().trim().email(),
  phone: z.string().trim().max(30).optional(),
  depotPostcode: z.string().trim().max(10).optional(),
  trackingPrefix: z.string().trim().max(5).optional(),
  plan: z.enum(["TRIAL", "STARTER", "PRO", "BUSINESS"]).default("TRIAL"),
  /** Free trial length for TRIAL */
  trialDays: z.number().int().min(1).max(365).optional(),
  /** Paid by invoice: service runs until this day (YYYY-MM-DD), then 7 days' grace */
  paidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/**
 * POST /api/platform/companies — set up a new customer company with its own admin login (platform owner).
 * Returns a temporary password once; the admin should change it after signing in.
 */
export async function POST(req: NextRequest) {
  const session = await authorizePlatform(req);
  if (session instanceof Response) return session;

  let data: z.infer<typeof createSchema>;
  try {
    data = createSchema.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.errors[0]?.message : null;
    return NextResponse.json({ error: msg || "Please check the form" }, { status: 400 });
  }

  const email = data.adminEmail.toLowerCase();
  const exists = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
  if (exists) return NextResponse.json({ error: "Someone already signs in with this email. Use another email for this admin." }, { status: 409 });

  // Tracking prefix: as given, else the company's initials
  let prefix = (data.trackingPrefix || "").toUpperCase().replace(/[^A-Z]/g, "");
  if (!isValidPrefix(prefix)) {
    const initials = data.companyName
      .toUpperCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Z]/g, "")[0] || "")
      .join("");
    prefix = (initials.length >= 2 ? initials : data.companyName.toUpperCase().replace(/[^A-Z]/g, "")).slice(0, 4);
    if (!isValidPrefix(prefix)) prefix = "TRK";
  }

  const depotPostcode = data.depotPostcode ? normalisePostcode(data.depotPostcode) : null;
  const depot = depotPostcode ? await geocodePostcode(depotPostcode) : null;
  const trial = data.plan === "TRIAL";
  const password = tempPassword();

  const { company, user } = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: data.companyName,
        slug: await uniqueSlug(data.companyName),
        email,
        phone: data.phone || null,
        trackingPrefixes: prefix,
        depotPostcode,
        depotLat: depot?.lat,
        depotLng: depot?.lng,
        plan: data.plan,
        status: trial ? "TRIALING" : "ACTIVE",
        trialEndsAt: trial ? new Date(Date.now() + (data.trialDays || TRIAL_DAYS) * 86400000) : null,
        currentPeriodEnd: !trial && data.paidUntil ? parseLocalDate(data.paidUntil) : null,
      },
    });
    const user = await tx.user.create({
      data: {
        email,
        password: await bcrypt.hash(password, 12),
        name: data.adminName,
        phone: data.phone || null,
        role: "ADMIN",
        companyId: company.id,
      },
    });
    return { company, user };
  });

  return NextResponse.json(
    { company: { id: company.id, name: company.name, prefix }, login: { email: user.email, password } },
    { status: 201 }
  );
}
