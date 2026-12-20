import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const all = new URL(req.url).searchParams.get("all") === "1";
  const vehicles = await prisma.vehicle.findMany({
    where: { companyId: auth.companyId, ...(all ? {} : { active: true }) },
    orderBy: [{ active: "desc" }, { registration: "asc" }],
    include: { _count: { select: { routes: true } } },
  });

  return NextResponse.json({ vehicles });
}

const createVehicleSchema = z.object({
  registration: z.string().min(1),
  make: z.string().min(1),
  model: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  try {
    const body = await req.json();
    const data = createVehicleSchema.parse(body);
    const registration = data.registration.toUpperCase().trim();
    const exists = await prisma.vehicle.findFirst({ where: { companyId, registration } });
    if (exists) return NextResponse.json({ error: "That registration is already added" }, { status: 409 });
    const vehicle = await prisma.vehicle.create({ data: { ...data, registration, companyId } });
    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
