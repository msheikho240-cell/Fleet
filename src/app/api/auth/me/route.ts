import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  return NextResponse.json({ user: session });
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete("token");
  return res;
}
