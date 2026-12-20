import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { z } from "zod";

const schema = z.object({
  registration: z.string().min(1).optional(),
  make: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  active: z.boolean().optional(),
});

// PATCH /api/vehicles/:id — edit or retire a van (admin)
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  try {
    const data = schema.parse(await req.json());
    if (data.registration) data.registration = data.registration.toUpperCase().trim();
    const existing = await prisma.vehicle.findFirst({ where: { id: params.id, companyId: auth.companyId } });
    if (!existing) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    const vehicle = await prisma.vehicle.update({ where: { id: existing.id }, data });
    return NextResponse.json({ vehicle });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    return NextResponse.json({ error: "Vehicle not found or registration already used" }, { status: 400 });
  }
}
