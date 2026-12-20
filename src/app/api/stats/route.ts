import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { dayRange, localDateKey } from "@/lib/dates";

/** GET /api/stats — numbers for the admin overview (admin). */
export async function GET(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  const { searchParams } = new URL(req.url);
  const days = Math.min(90, Math.max(7, parseInt(searchParams.get("days") || "30") || 30));

  const today = dayRange(new Date());
  const since = new Date(today.start);
  since.setDate(since.getDate() - (days - 1));

  const [delivered, failed, pendingCount, onTheRoad, todayRoutes, drivers, recentFeedback] = await Promise.all([
    prisma.order.findMany({
      where: { companyId, status: "DELIVERED", deliveredAt: { gte: since } },
      select: {
        deliveredAt: true,
        sellingPrice: true,
        driverId: true,
        rating: true,
        services: { select: { name: true, price: true } },
      },
    }),
    prisma.order.findMany({
      where: { companyId, status: "FAILED", updatedAt: { gte: since } },
      select: { updatedAt: true, driverId: true, failureReason: true },
    }),
    prisma.order.count({ where: { companyId, status: "PENDING" } }),
    prisma.order.count({ where: { companyId, status: { in: ["IN_TRANSIT", "OUT_FOR_DELIVERY"] } } }),
    prisma.route.findMany({
      where: { companyId, date: { gte: today.start, lte: today.end } },
      select: {
        id: true,
        name: true,
        startedAt: true,
        completedAt: true,
        distanceKm: true,
        estimatedMinutes: true,
        driver: { select: { name: true, lastLocationAt: true } },
        vehicle: { select: { registration: true } },
        orders: { select: { status: true, sellingPrice: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({ where: { companyId, role: "DRIVER" }, select: { id: true, name: true, active: true } }),
    prisma.order.findMany({
      where: { companyId, rating: { not: null } },
      select: { trackingNumber: true, customerName: true, rating: true, feedback: true, feedbackAt: true, driver: { select: { name: true } } },
      orderBy: { feedbackAt: "desc" },
      take: 6,
    }),
  ]);

  // ---- Daily series ----
  const series: Record<string, { date: string; delivered: number; failed: number; revenue: number }> = {};
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    const key = localDateKey(d);
    series[key] = { date: key, delivered: 0, failed: 0, revenue: 0 };
  }

  const orderValue = (o: { sellingPrice: number | null; services: { price: number }[] }) =>
    (o.sellingPrice || 0) + o.services.reduce((s, x) => s + (x.price || 0), 0);

  for (const o of delivered) {
    const key = localDateKey(o.deliveredAt!);
    if (series[key]) {
      series[key].delivered++;
      series[key].revenue += orderValue(o);
    }
  }
  for (const o of failed) {
    const key = localDateKey(o.updatedAt);
    if (series[key]) series[key].failed++;
  }

  // ---- Totals ----
  const goodsRevenue = delivered.reduce((s, o) => s + (o.sellingPrice || 0), 0);
  const servicesRevenue = delivered.reduce((s, o) => s + o.services.reduce((a, x) => a + (x.price || 0), 0), 0);
  const rated = delivered.filter((o) => o.rating != null);
  const attempts = delivered.length + failed.length;
  const todayKey = localDateKey(new Date());

  // ---- Drivers ----
  const driverRows = drivers
    .map((d) => {
      const mine = delivered.filter((o) => o.driverId === d.id);
      const myFailed = failed.filter((o) => o.driverId === d.id).length;
      const myRated = mine.filter((o) => o.rating != null);
      return {
        id: d.id,
        name: d.name,
        active: d.active,
        delivered: mine.length,
        failed: myFailed,
        successRate: mine.length + myFailed ? mine.length / (mine.length + myFailed) : null,
        rating: myRated.length ? myRated.reduce((s, o) => s + (o.rating || 0), 0) / myRated.length : null,
        ratingCount: myRated.length,
        revenue: mine.reduce((s, o) => s + orderValue(o), 0),
      };
    })
    .filter((d) => d.active || d.delivered + d.failed > 0)
    .sort((a, b) => b.delivered - a.delivered);

  // ---- Services ----
  const svc: Record<string, { name: string; count: number; revenue: number }> = {};
  for (const o of delivered) {
    for (const s of o.services) {
      const k = s.name.trim();
      svc[k] = svc[k] || { name: k, count: 0, revenue: 0 };
      svc[k].count++;
      svc[k].revenue += s.price || 0;
    }
  }

  // ---- Failure reasons ----
  const reasons: Record<string, number> = {};
  for (const f of failed) {
    const r = (f.failureReason || "Other").trim();
    reasons[r] = (reasons[r] || 0) + 1;
  }

  return NextResponse.json({
    days,
    today: {
      delivered: series[todayKey]?.delivered || 0,
      failed: series[todayKey]?.failed || 0,
      revenue: series[todayKey]?.revenue || 0,
      stops: todayRoutes.reduce((s, r) => s + r.orders.length, 0),
      routes: todayRoutes.length,
      onTheRoad,
      pending: pendingCount,
    },
    period: {
      delivered: delivered.length,
      failed: failed.length,
      successRate: attempts ? delivered.length / attempts : null,
      revenue: goodsRevenue + servicesRevenue,
      goodsRevenue,
      servicesRevenue,
      avgOrderValue: delivered.length ? (goodsRevenue + servicesRevenue) / delivered.length : null,
      rating: rated.length ? rated.reduce((s, o) => s + (o.rating || 0), 0) / rated.length : null,
      ratingCount: rated.length,
    },
    series: Object.values(series),
    drivers: driverRows,
    services: Object.values(svc).sort((a, b) => b.revenue - a.revenue || b.count - a.count).slice(0, 8),
    failureReasons: Object.entries(reasons)
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    todayRoutes: todayRoutes.map((r) => ({
      id: r.id,
      name: r.name,
      driver: r.driver.name,
      driverLastSeen: r.driver.lastLocationAt,
      vehicle: r.vehicle?.registration || null,
      total: r.orders.length,
      delivered: r.orders.filter((o) => o.status === "DELIVERED").length,
      failed: r.orders.filter((o) => o.status === "FAILED").length,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      distanceKm: r.distanceKm,
      estimatedMinutes: r.estimatedMinutes,
    })),
    recentFeedback,
  });
}
