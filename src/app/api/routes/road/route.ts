import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/auth";
import { roadRoute } from "@/lib/roads";
import { z } from "zod";

const schema = z.object({
  points: z.array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])).min(2).max(60),
});

/** POST /api/routes/road { points: [[lat,lng], …] } — the line along the roads for drawing on a map. */
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;

  let points: [number, number][];
  try {
    points = schema.parse(await req.json()).points;
  } catch {
    return NextResponse.json({ error: "Invalid points" }, { status: 400 });
  }

  const road = await roadRoute(points.map(([lat, lng]) => ({ lat, lng })));
  if (!road) return NextResponse.json({ road: null });
  return NextResponse.json(
    { road },
    { headers: { "Cache-Control": "private, max-age=300" } }
  );
}
