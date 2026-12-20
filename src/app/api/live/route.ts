import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { backfillCompanyCoordinates } from "@/lib/geo";
import { authorize } from "@/lib/auth";
import { dayRange } from "@/lib/dates";
import { getCompanyDepot } from "@/lib/company";

/** GET /api/live — everything the live map needs: vans, today's routes and stops (admin). */
export async function GET(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  const { searchParams } = new URL(req.url);
  const { start, end } = dayRange(searchParams.get("date") || new Date());

  // Older orders may not have map coordinates yet
  await backfillCompanyCoordinates(companyId);

  const [drivers, routes, { depot, postcode }] = await Promise.all([
    prisma.user.findMany({
      where: { role: "DRIVER", active: true, companyId },
      select: { id: true, name: true, phone: true, lastLat: true, lastLng: true, lastLocationAt: true },
      orderBy: { name: "asc" },
    }),
    prisma.route.findMany({
      where: { companyId, date: { gte: start, lte: end } },
      select: {
        id: true,
        name: true,
        driverId: true,
        startedAt: true,
        completedAt: true,
        distanceKm: true,
        estimatedMinutes: true,
        vehicle: { select: { registration: true } },
        orders: {
          select: {
            id: true,
            trackingNumber: true,
            customerName: true,
            postcode: true,
            deliveryAddress: true,
            status: true,
            deliverySequence: true,
            latitude: true,
            longitude: true,
            deliveredAt: true,
          },
          orderBy: { deliverySequence: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    getCompanyDepot(companyId),
  ]);

  return NextResponse.json({ drivers, routes, depot, depotPostcode: postcode, serverTime: new Date() });
}
