import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { checkDriverAllowance } from "@/lib/company";
import bcrypt from "bcryptjs";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const drivers = await prisma.user.findMany({
    where: { role: "DRIVER", companyId: auth.companyId },
    select: { id: true, name: true, email: true, phone: true, active: true, createdAt: true, lastLocationAt: true },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });

  return NextResponse.json({ drivers });
}

const createDriverSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  try {
    const body = await req.json();
    const data = createDriverSchema.parse(body);
    const email = data.email.toLowerCase().trim();

    const blocked = await checkDriverAllowance(companyId);
    if (blocked) return blocked;

    // Emails are unique across the whole platform (one login per person)
    const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (existing) {
      return NextResponse.json({ error: "Email already in use" }, { status: 409 });
    }

    const driver = await prisma.user.create({
      data: {
        name: data.name,
        email,
        password: await bcrypt.hash(data.password, 12),
        phone: data.phone,
        role: "DRIVER",
        companyId,
      },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });

    return NextResponse.json({ driver }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
