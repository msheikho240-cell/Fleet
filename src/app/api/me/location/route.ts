import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { z } from "zod";

const schema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** POST /api/me/location — the driver app sends the van's position every ~30 seconds while open. */
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const { lat, lng } = schema.parse(await req.json());
    await prisma.user.update({
      where: { id: session.userId },
      data: { lastLat: lat, lastLng: lng, lastLocationAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid location" }, { status: 400 });
  }
}
