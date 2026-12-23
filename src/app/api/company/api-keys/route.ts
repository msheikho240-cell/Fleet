import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { generateApiKey } from "@/lib/apikeys";
import { effectiveLimits } from "@/lib/plans";
import { z } from "zod";

// GET /api/company/api-keys (company admin)
export async function GET(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const keys = await prisma.apiKey.findMany({
    where: { companyId: auth.companyId, revokedAt: null },
    select: { id: true, name: true, prefix: true, lastUsedAt: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ keys });
}

// POST /api/company/api-keys — create a key; the full key is returned only this once
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const company = await prisma.company.findUnique({ where: { id: auth.companyId }, select: { plan: true, apiAccess: true } });
  if (!company || !effectiveLimits(company).api) {
    return NextResponse.json({ error: "API access isn't included in your plan", upgrade: true }, { status: 402 });
  }

  let name = "API key";
  try {
    name = z.object({ name: z.string().trim().min(1).max(60) }).parse(await req.json()).name;
  } catch {
    /* default name */
  }

  const active = await prisma.apiKey.count({ where: { companyId: auth.companyId, revokedAt: null } });
  if (active >= 10) return NextResponse.json({ error: "You can have up to 10 keys — revoke an old one first" }, { status: 400 });

  const { key, prefix, hash } = generateApiKey();
  const created = await prisma.apiKey.create({
    data: { companyId: auth.companyId, name, prefix, keyHash: hash },
    select: { id: true, name: true, prefix: true, createdAt: true },
  });
  return NextResponse.json({ key: created, secret: key }, { status: 201 });
}
