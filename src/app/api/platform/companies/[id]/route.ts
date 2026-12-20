import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorizePlatform } from "@/lib/auth";
import { z } from "zod";

const schema = z.object({
  plan: z.enum(["TRIAL", "STARTER", "PRO", "BUSINESS"]).optional(),
  status: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "SUSPENDED"]).optional(),
  /** Add days to the trial (from today if it already ended) */
  extendTrialDays: z.number().int().min(1).max(365).optional(),
});

/** PATCH /api/platform/companies/:id — change plan or status by hand (platform owner). */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await authorizePlatform(req);
  if (session instanceof Response) return session;

  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const company = await prisma.company.findUnique({ where: { id: params.id } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  if (company.id === session.companyId && data.status && data.status !== "ACTIVE") {
    return NextResponse.json({ error: "You can't pause your own company" }, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  if (data.plan) update.plan = data.plan;
  if (data.status) update.status = data.status;
  if (data.extendTrialDays) {
    const from = company.trialEndsAt && company.trialEndsAt > new Date() ? company.trialEndsAt : new Date();
    update.trialEndsAt = new Date(from.getTime() + data.extendTrialDays * 86400000);
    update.status = "TRIALING";
    if (!data.plan) update.plan = "TRIAL";
  }

  const updated = await prisma.company.update({ where: { id: company.id }, data: update });
  return NextResponse.json({ company: { id: updated.id, plan: updated.plan, status: updated.status, trialEndsAt: updated.trialEndsAt } });
}
