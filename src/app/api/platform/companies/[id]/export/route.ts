import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorizePlatform } from "@/lib/auth";

/**
 * GET /api/platform/companies/:id/export — everything a company has, as one JSON file (platform owner).
 * For handing a leaving customer their data, or keeping a copy before deleting. No passwords or key secrets.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await authorizePlatform(req);
  if (session instanceof Response) return session;

  const company = await prisma.company.findUnique({ where: { id: params.id } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const [users, vehicles, routes, orders, apiKeys] = await Promise.all([
    prisma.user.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true, email: true, phone: true, role: true, active: true, createdAt: true },
    }),
    prisma.vehicle.findMany({ where: { companyId: company.id } }),
    prisma.route.findMany({ where: { companyId: company.id } }),
    prisma.order.findMany({
      where: { companyId: company.id },
      include: { services: true, events: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.apiKey.findMany({
      where: { companyId: company.id },
      select: { name: true, prefix: true, createdAt: true, lastUsedAt: true, revokedAt: true },
    }),
  ]);

  // The platform owner's private note stays out of the customer's export
  const { ownerNote: _note, stripeCustomerId: _c, stripeSubscriptionId: _s, ...profile } = company;
  void _note;
  void _c;
  void _s;

  const body = JSON.stringify(
    { exportedAt: new Date().toISOString(), company: profile, users, vehicles, routes, orders, apiKeys },
    null,
    2
  );
  const file = `${company.slug}-export-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
