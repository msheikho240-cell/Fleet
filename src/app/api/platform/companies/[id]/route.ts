import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorizePlatform, clearCompanyLock } from "@/lib/auth";
import { parseLocalDate } from "@/lib/dates";
import { tempPassword } from "@/lib/passwords";
import bcrypt from "bcryptjs";
import { unlink } from "fs/promises";
import path from "path";
import { z } from "zod";

type Ctx = { params: { id: string } };

const schema = z.object({
  plan: z.enum(["TRIAL", "STARTER", "PRO", "BUSINESS"]).optional(),
  status: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "SUSPENDED"]).optional(),
  /** Add days to the trial (from today if it already ended) */
  extendTrialDays: z.number().int().min(1).max(365).optional(),
  /** Paid by invoice: the service runs until this day, then 7 days' grace. null = no end date */
  paidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  // Access control (null = the plan's default)
  maxDrivers: z.number().int().min(0).max(100000).nullable().optional(),
  maxOrdersPerMonth: z.number().int().min(0).max(10_000_000).nullable().optional(),
  apiAccess: z.boolean().nullable().optional(),
  csvImport: z.boolean().optional(),
  ownerNote: z.string().max(2000).nullable().optional(),
  /** pause: nobody can sign in · resume: back on · close: the company has left (data kept until deleted) · reopen */
  action: z.enum(["pause", "resume", "close", "reopen", "resetPassword"]).optional(),
});

/** PATCH /api/platform/companies/:id — plan, access, billing and status for one company (platform owner). */
export async function PATCH(req: NextRequest, { params }: Ctx) {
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
  const own = company.id === session.companyId;
  const switchingOff = (data.status && data.status !== "ACTIVE") || data.action === "pause" || data.action === "close";
  if (own && switchingOff) return NextResponse.json({ error: "You can't pause or close your own company" }, { status: 400 });

  // A fresh temporary password for the company's first admin
  if (data.action === "resetPassword") {
    const admin = await prisma.user.findFirst({
      where: { companyId: company.id, role: { in: ["ADMIN", "SUPER_ADMIN"] } },
      orderBy: { createdAt: "asc" },
    });
    if (!admin) return NextResponse.json({ error: "This company has no admin" }, { status: 400 });
    if (admin.role === "SUPER_ADMIN") return NextResponse.json({ error: "Change your own password from your account" }, { status: 400 });
    const password = tempPassword();
    await prisma.user.update({ where: { id: admin.id }, data: { password: await bcrypt.hash(password, 12) } });
    return NextResponse.json({ login: { email: admin.email, password } });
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
  if (data.paidUntil !== undefined) {
    update.currentPeriodEnd = data.paidUntil ? parseLocalDate(data.paidUntil) : null;
    // Recording a payment turns the account back on
    if (data.paidUntil && parseLocalDate(data.paidUntil) > new Date() && !company.closedAt) update.status = "ACTIVE";
    if (data.paidUntil && company.plan === "TRIAL" && !data.plan) update.plan = "STARTER";
  }
  for (const k of ["maxDrivers", "maxOrdersPerMonth", "apiAccess", "csvImport", "ownerNote"] as const) {
    if (data[k] !== undefined) update[k] = data[k];
  }
  switch (data.action) {
    case "pause":
      update.status = "SUSPENDED";
      break;
    case "resume":
      update.status = "ACTIVE";
      break;
    case "close":
      update.status = "CANCELED";
      update.closedAt = new Date();
      break;
    case "reopen":
      update.status = "ACTIVE";
      update.closedAt = null;
      break;
  }

  const updated = await prisma.company.update({ where: { id: company.id }, data: update });
  clearCompanyLock(company.id);
  // Closing or pausing also stops their API keys from working (checked on every call)
  return NextResponse.json({
    company: { id: updated.id, plan: updated.plan, status: updated.status, trialEndsAt: updated.trialEndsAt, closedAt: updated.closedAt },
  });
}

/**
 * DELETE /api/platform/companies/:id?confirm=<exact company name> — erase a company and all its data for good.
 * Only for companies that were closed first. Delivery photos and signatures are removed from disk too.
 */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const session = await authorizePlatform(req);
  if (session instanceof Response) return session;

  const company = await prisma.company.findUnique({ where: { id: params.id } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  if (company.id === session.companyId) return NextResponse.json({ error: "You can't delete your own company" }, { status: 400 });
  if (!company.closedAt) return NextResponse.json({ error: "Close the account first, then delete it" }, { status: 400 });
  const confirm = new URL(req.url).searchParams.get("confirm") || "";
  if (confirm.trim() !== company.name) return NextResponse.json({ error: "Type the company name exactly to confirm" }, { status: 400 });

  // Uploaded files to remove after the rows are gone
  const files = await prisma.order.findMany({
    where: { companyId: company.id },
    select: { proofPhoto: true, proofPhoto2: true, proofSignature: true, attemptPhoto: true },
  });
  const paths = files.flatMap((f) => [f.proofPhoto, f.proofPhoto2, f.proofSignature, f.attemptPhoto]).filter((p): p is string => !!p && p.startsWith("/uploads/"));

  const counts = await prisma.$transaction(async (tx) => {
    const orders = await tx.order.deleteMany({ where: { companyId: company.id } }); // services + history go with them
    await tx.route.deleteMany({ where: { companyId: company.id } });
    await tx.vehicle.deleteMany({ where: { companyId: company.id } });
    await tx.apiKey.deleteMany({ where: { companyId: company.id } });
    const users = await tx.user.deleteMany({ where: { companyId: company.id } });
    await tx.company.delete({ where: { id: company.id } });
    return { orders: orders.count, users: users.count };
  });

  const root = path.join(process.cwd(), "public");
  let removedFiles = 0;
  for (const p of paths) {
    const full = path.join(root, p);
    if (!full.startsWith(path.join(root, "uploads"))) continue;
    await unlink(full).then(() => removedFiles++).catch(() => {});
  }
  clearCompanyLock(company.id);

  return NextResponse.json({ deleted: true, ...counts, files: removedFiles });
}
