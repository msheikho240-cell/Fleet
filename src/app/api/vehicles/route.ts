import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSessionFromRequest, requireRole } from "@/lib/auth";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "ADMIN");
  if (denied) return denied;

  const vehicles = await prisma.vehicle.findMany({
    where: { active: true },
    orderBy: { registration: "asc" },
  });

  return NextResponse.json({ vehicles });
}

const createVehicleSchema = z.object({
  registration: z.string().min(1),
  make: z.string().min(1),
  model: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "ADMIN");
  if (denied) return denied;

  try {
    const body = await req.json();
    const data = createVehicleSchema.parse(body);

    const vehicle = await prisma.vehicle.create({ data });
    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
