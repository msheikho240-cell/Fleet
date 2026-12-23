import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getSession } from "@/lib/auth";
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

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "Use at least 8 characters").max(200),
});

/** PATCH /api/auth/me — change your own password (anyone signed in). */
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  let data: z.infer<typeof passwordSchema>;
  try {
    data = passwordSchema.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.errors[0]?.message : null;
    return NextResponse.json({ error: msg || "Please check the form" }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !(await bcrypt.compare(data.currentPassword, user.password))) {
    return NextResponse.json({ error: "Your current password isn't right" }, { status: 400 });
  }
  if (data.currentPassword === data.newPassword) {
    return NextResponse.json({ error: "Choose a password you haven't used here" }, { status: 400 });
  }
  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(data.newPassword, 12) } });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete("token");
  return res;
}
