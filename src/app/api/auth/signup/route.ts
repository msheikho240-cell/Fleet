import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "@/lib/db";
import { createToken, SESSION_COOKIE } from "@/lib/auth";
import { uniqueSlug } from "@/lib/company";
import { TRIAL_DAYS } from "@/lib/plans";
import { geocodePostcode, normalisePostcode } from "@/lib/geo";
import { isValidPrefix } from "@/lib/tracking";

const schema = z.object({
  companyName: z.string().trim().min(2).max(80),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phone: z.string().trim().max(30).optional(),
  depotPostcode: z.string().trim().max(10).optional(),
  trackingPrefix: z.string().trim().optional(),
});

/** POST /api/auth/signup — a new company starts a free trial and its first admin is signed in. */
export async function POST(req: NextRequest) {
  if (process.env.SIGNUPS_DISABLED === "true") {
    return NextResponse.json({ error: "Sign-ups are closed at the moment" }, { status: 403 });
  }

  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.errors[0]?.message : null;
    return NextResponse.json({ error: msg || "Please check the form" }, { status: 400 });
  }

  const email = data.email.toLowerCase();
  const exists = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  if (exists) {
    return NextResponse.json({ error: "An account with this email already exists — try signing in" }, { status: 409 });
  }

  // Tracking prefix: what they asked for, else letters from the company name
  let prefix = (data.trackingPrefix || "").toUpperCase().replace(/[^A-Z]/g, "");
  if (!isValidPrefix(prefix)) {
    const initials = data.companyName
      .toUpperCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Z]/g, "")[0] || "")
      .join("");
    prefix = (initials.length >= 2 ? initials : data.companyName.toUpperCase().replace(/[^A-Z]/g, "")).slice(0, 4);
    if (!isValidPrefix(prefix)) prefix = "TRK";
  }

  const depotPostcode = data.depotPostcode ? normalisePostcode(data.depotPostcode) : null;
  const depot = depotPostcode ? await geocodePostcode(depotPostcode) : null;

  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 86400000);
  const { company, user } = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: data.companyName,
        slug: await uniqueSlug(data.companyName),
        email,
        phone: data.phone || null,
        trackingPrefixes: prefix,
        depotPostcode,
        depotLat: depot?.lat,
        depotLng: depot?.lng,
        plan: "TRIAL",
        status: "TRIALING",
        trialEndsAt,
      },
    });
    const user = await tx.user.create({
      data: {
        email,
        password: await bcrypt.hash(data.password, 12),
        name: data.name,
        phone: data.phone || null,
        role: "ADMIN",
        companyId: company.id,
      },
    });
    return { company, user };
  });

  const token = await createToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: "ADMIN",
    companyId: company.id,
  });

  const res = NextResponse.json({ company: { id: company.id, name: company.name, trialEndsAt } }, { status: 201 });
  res.cookies.set("token", token, SESSION_COOKIE);
  return res;
}
