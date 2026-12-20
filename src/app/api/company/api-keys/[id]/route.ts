import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";

// DELETE /api/company/api-keys/:id — revoke (company admin)
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const { count } = await prisma.apiKey.updateMany({
    where: { id: params.id, companyId: auth.companyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) return NextResponse.json({ error: "Key not found" }, { status: 404 });
  return NextResponse.json({ success: true });
}
