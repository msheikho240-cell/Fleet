import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createToken, getSession, SESSION_COOKIE } from "@/lib/auth";
import prisma from "@/lib/db";
import { planInfo, subscriptionState } from "@/lib/plans";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const company = session.companyId
    ? await prisma.company.findUnique({
        where: { id: session.companyId },
        select: { id: true, name: true, brandColor: true, plan: true, status: true, trialEndsAt: true, currentPeriodEnd: true, trackingPrefixes: true },
      })
    : null;

  return NextResponse.json({
    user: session,
    company: company
      ? { ...company, planName: planInfo(company.plan).name, subscription: subscriptionState(company) }
      : null,
  });
}

const accountSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "Use at least 8 characters").max(200).optional(),
    newEmail: z.string().trim().email("Enter a valid email").optional(),
  })
  .refine((d) => d.newPassword || d.newEmail, "Nothing to change");

/** PATCH /api/auth/me — change your own login email and/or password (anyone signed in). */
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  let data: z.infer<typeof accountSchema>;
  try {
    data = accountSchema.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.errors[0]?.message : null;
    return NextResponse.json({ error: msg || "Please check the form" }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !(await bcrypt.compare(data.currentPassword, user.password))) {
    return NextResponse.json({ error: "Your current password isn't right" }, { status: 400 });
  }
  if (data.newPassword && data.currentPassword === data.newPassword) {
    return NextResponse.json({ error: "Choose a password you haven't used here" }, { status: 400 });
  }
  const email = data.newEmail?.toLowerCase();
  if (email && email !== user.email.toLowerCase()) {
    const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" }, id: { not: user.id } }, select: { id: true } });
    if (taken) return NextResponse.json({ error: "Someone already signs in with this email" }, { status: 409 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(data.newPassword ? { password: await bcrypt.hash(data.newPassword, 12) } : {}),
      ...(email ? { email } : {}),
    },
  });

  // Keep the session in step with the new email
  const res = NextResponse.json({ ok: true, email: updated.email });
  if (email) {
    const token = await createToken({ ...session, email: updated.email });
    res.cookies.set("token", token, SESSION_COOKIE);
  }
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete("token");
  return res;
}
