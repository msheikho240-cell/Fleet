import { isDone } from "@/lib/tracking";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { getCompanyDepot } from "@/lib/company";
import { ROUTE_ORDER_SELECT } from "@/lib/routes";
import { logEvents } from "@/lib/events";

type Ctx = { params: { id: string } };

// GET /api/routes/:id — one route with its stops (admin, or the route's driver)
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const route = await prisma.route.findFirst({
    where: { id: params.id, companyId },
    include: {
      driver: { select: { id: true, name: true, phone: true } },
      vehicle: { select: { registration: true, make: true, model: true } },
      orders: { select: ROUTE_ORDER_SELECT, orderBy: { deliverySequence: "asc" } },
    },
  });
  if (!route) return NextResponse.json({ error: "Route not found" }, { status: 404 });
  if (!isAdmin && route.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your route" }, { status: 403 });
  }

  const { depot, postcode } = await getCompanyDepot(companyId);
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, phone: true } });
  return NextResponse.json({ route, depot, depotPostcode: postcode, company });
}

// DELETE /api/routes/:id — cancel a route; undelivered stops go back to Pending (admin)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const route = await prisma.route.findFirst({
    where: { id: params.id, companyId: auth.companyId },
    include: { orders: { select: { id: true, status: true } } },
  });
  if (!route) return NextResponse.json({ error: "Route not found" }, { status: 404 });

  const open = route.orders.filter((o) => !isDone(o.status)).map((o) => o.id);

  await prisma.$transaction([
    prisma.order.updateMany({
      where: { id: { in: open } },
      data: { status: "PENDING", routeId: null, driverId: null, deliverySequence: null, outForDeliveryAt: null },
    }),
    // Finished stops keep their history but are detached from the deleted route
    prisma.order.updateMany({ where: { routeId: route.id }, data: { routeId: null } }),
    prisma.route.delete({ where: { id: route.id } }),
  ]);

  await logEvents(open, "PENDING", "Route cancelled — waiting for a new slot");

  return NextResponse.json({ success: true, returnedToPending: open.length });
}
