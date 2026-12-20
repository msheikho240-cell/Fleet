import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorizePlatform } from "@/lib/auth";
import { planInfo, subscriptionState } from "@/lib/plans";

/** GET /api/platform/companies — every company with usage and revenue (platform owner). */
export async function GET(req: NextRequest) {
  const session = await authorizePlatform(req);
  if (session instanceof Response) return session;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const weekAgo = new Date(now.getTime() - 7 * 86400000);

  const [companies, monthOrders, weekOrders, drivers, admins, lastOrders, totalOrders] = await Promise.all([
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
  ]);

  const count = (rows: { companyId: string | null; _count: { _all: number } }[], id: string) =>
    rows.find((r) => r.companyId === id)?._count._all || 0;

  const rows = companies.map((c) => {
    const plan = planInfo(c.plan);
    const sub = subscriptionState(c);
    const owner = admins.find((a) => a.companyId === c.id);
    const isOwnCompany = c.id === session.companyId;
    const paying = c.status === "ACTIVE" && plan.price > 0 && !isOwnCompany;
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
      active: sub.active,
      trialDaysLeft: sub.trialDaysLeft,
      trialEndsAt: c.trialEndsAt,
      currentPeriodEnd: c.currentPeriodEnd,
      hasStripe: !!c.stripeSubscriptionId,
      isOwnCompany,
      paying,
      contact: owner ? { name: owner.name, email: owner.email, phone: owner.phone } : null,
      usage: {
        drivers: count(drivers, c.id),
        driverLimit: plan.drivers,
        ordersThisMonth: count(monthOrders, c.id),
        orderLimit: plan.ordersPerMonth,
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
