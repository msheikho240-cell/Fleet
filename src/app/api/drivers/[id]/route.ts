import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { checkDriverAllowance } from "@/lib/company";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().nullable().optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

// PATCH /api/drivers/:id — edit, deactivate or reset a driver's password (admin)
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  try {
    const { password, ...rest } = schema.parse(await req.json());
    const existing = await prisma.user.findFirst({ where: { id: params.id, role: "DRIVER", companyId: auth.companyId } });
    if (!existing) return NextResponse.json({ error: "Driver not found" }, { status: 404 });

    // Their login email must be free (emails are unique across the app)
    if (rest.email) {
      rest.email = rest.email.toLowerCase();
      if (rest.email !== existing.email.toLowerCase()) {
        const taken = await prisma.user.findFirst({ where: { email: { equals: rest.email, mode: "insensitive" }, id: { not: existing.id } }, select: { id: true } });
        if (taken) return NextResponse.json({ error: "Someone already signs in with this email" }, { status: 409 });
      }
    }

    // Re-activating a driver counts towards the plan's driver limit
    if (rest.active === true && !existing.active) {
      const blocked = await checkDriverAllowance(auth.companyId);
      if (blocked) return blocked;
    }

    const driver = await prisma.user.update({
      where: { id: params.id },
      data: { ...rest, ...(password ? { password: await bcrypt.hash(password, 12) } : {}) },
      select: { id: true, name: true, email: true, phone: true, active: true },
    });
    return NextResponse.json({ driver });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
