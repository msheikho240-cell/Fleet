import { isDone, publicFailureReason } from "@/lib/tracking";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCompanyDepot } from "@/lib/company";
import { dayRange, isLive } from "@/lib/dates";
import { BASE_STOP_MINUTES, routeStats, serviceMinutes, type GeoStop, type LatLng } from "@/lib/route-math";
import { roadRoute } from "@/lib/roads";

const ACTIVE = ["ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY"];

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const trackingNumber = searchParams.get("tracking")?.trim().toUpperCase();
  const postcode = searchParams.get("postcode")?.trim().toUpperCase().replace(/\s+/g, "");

  if (!trackingNumber || !postcode) {
    return NextResponse.json({ error: "Tracking number and postcode are required" }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { trackingNumber },
    select: {
      id: true,
      companyId: true,
      company: { select: { name: true, brandColor: true, phone: true, email: true, closedAt: true } },
      trackingNumber: true,
      status: true,
      customerName: true,
      deliveryAddress: true,
      postcode: true,
      description: true,
      latitude: true,
      longitude: true,
      deliverySequence: true,
      proofPhoto: true,
      proofPhoto2: true,
      safePlace: true,
      amountToCollect: true,
      amountCollected: true,
      paymentCollectedAt: true,
      proofSignature: true,
      recipientName: true,
      deliveredAt: true,
      failureReason: true,
      rating: true,
      feedback: true,
      createdAt: true,
      updatedAt: true,
      sellingPrice: true,
      services: { select: { name: true, price: true } },
      scheduledFor: true,
      attempts: true,
      events: { where: { kind: "STATUS" }, select: { status: true, note: true, createdAt: true }, orderBy: { createdAt: "asc" } },
      driver: { select: { name: true, lastLat: true, lastLng: true, lastLocationAt: true } },
      route: {
        select: {
          date: true,
          startedAt: true,
          orders: {
            select: {
              id: true,
              status: true,
              deliverySequence: true,
              latitude: true,
              longitude: true,
              deliveredAt: true,
              services: { select: { name: true } },
            },
            orderBy: { deliverySequence: "asc" },
          },
        },
      },
    },
  });

  // A company that has left takes its tracking links with it
  if (!order || order.company?.closedAt) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Verify postcode matches (security: only the recipient can track)
  const normalised = order.postcode.toUpperCase().replace(/\s+/g, "");
  if (normalised !== postcode) {
    return NextResponse.json({ error: "Postcode does not match" }, { status: 403 });
  }

  // ---- Where is this order in the driver's day? ----
  let stopsBefore: number | null = null;
  let eta: { from: string; to: string } | null = null;
  let van: { lat: number; lng: number; updatedAt: string } | null = null;
  let path: [number, number][] | null = null;
  let scheduledFor: string | null = null;

  const route = order.route;
  if (route && ACTIVE.includes(order.status)) {
    scheduledFor = route.date.toISOString();
    const mySeq = order.deliverySequence ?? Number.MAX_SAFE_INTEGER;
    const ahead = route.orders.filter(
      (o) => o.id !== order.id && (o.deliverySequence ?? 0) < mySeq && !isDone(o.status)
    );
    stopsBefore = ahead.length;

    const driverLive = order.driver && order.driver.lastLat != null && order.driver.lastLng != null && isLive(order.driver.lastLocationAt);
    const { start, end } = dayRange(new Date());
    const isToday = route.date >= start && route.date <= end;
    const onTheWay = order.status === "IN_TRANSIT" || order.status === "OUT_FOR_DELIVERY";

    if (driverLive && onTheWay && stopsBefore <= 10) {
      van = {
        lat: order.driver!.lastLat!,
        lng: order.driver!.lastLng!,
        updatedAt: order.driver!.lastLocationAt!.toISOString(),
      };
    }

    // ETA: from the van (or the last finished stop, or the depot) through every stop still ahead of us
    if (isToday && onTheWay && order.latitude != null && order.longitude != null) {
      let from: LatLng | null = van;
      if (!from) {
        const lastDone = [...route.orders]
          .filter((o) => isDone(o.status) && o.latitude != null && o.longitude != null)
          .sort((a, b) => (b.deliveredAt?.getTime() || 0) - (a.deliveredAt?.getTime() || 0))[0];
        from = lastDone ? { lat: lastDone.latitude!, lng: lastDone.longitude! } : order.companyId ? (await getCompanyDepot(order.companyId)).depot : null;
      }
      if (from) {
        const stopsPath: (GeoStop | null)[] = [
          ...ahead.map((o) =>
            o.latitude != null && o.longitude != null
              ? { id: o.id, lat: o.latitude, lng: o.longitude, extraMinutes: serviceMinutes(o.services) }
              : null
          ),
          { id: order.id, lat: order.latitude, lng: order.longitude },
        ];
        const stats = routeStats(from, stopsPath);
        const mine = stats.legs.find((l) => l.id === order.id);
        if (mine) {
          // Prefer real road times; add time on site at every stop before this one
          let arrive = mine.arriveAfterMinutes;
          const located = stopsPath.filter((p): p is GeoStop => !!p);
          const road = await roadRoute([from, ...located]);
          if (road && road.legs.length === located.length) {
            const onSite = located.slice(0, -1).reduce((sum, p) => sum + BASE_STOP_MINUTES + (p.extraMinutes || 0), 0);
            arrive = road.legs.reduce((sum, l) => sum + l.minutes, 0) + onSite;
          }
          // Unlocated stops ahead still cost time; widen the window the further away we are
          const unlocated = ahead.length - (stats.located - 1);
          const minutes = arrive + unlocated * 20;
          const spread = 15 + Math.min(45, stopsBefore * 7);
          const now = Date.now();
          const fromT = roundTo15(now + (minutes - spread / 2) * 60000, "down");
          const toT = roundTo15(now + (minutes + spread) * 60000, "up");
          eta = { from: new Date(Math.max(fromT, now)).toISOString(), to: new Date(toT).toISOString() };
        }
      }
    }
  }

  if (van && order.latitude != null && order.longitude != null) {
    const direct = await roadRoute([van, { lat: order.latitude, lng: order.longitude }]);
    path = direct?.path || null;
  }

  const { route: _route, driver, id: _id, companyId: _companyId, ...rest } = order;
  void _route;
  void _id;
  void _companyId;

  return NextResponse.json({
    order: {
      ...rest,
      failureReason: publicFailureReason(rest.failureReason),
      company: rest.company ? { name: rest.company.name, brandColor: rest.company.brandColor, phone: rest.company.phone, email: rest.company.email } : null,
      driver: driver ? { name: driver.name.split(" ")[0] } : null,
    },
    live: { stopsBefore, eta, van, scheduledFor, path },
  });
}

function roundTo15(t: number, dir: "up" | "down"): number {
  const q = 15 * 60000;
  return dir === "up" ? Math.ceil(t / q) * q : Math.floor(t / q) * q;
}
