import { NextResponse } from "next/server";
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

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete("token");
  return res;
}
