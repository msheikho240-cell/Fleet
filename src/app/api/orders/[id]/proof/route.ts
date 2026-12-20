import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { advanceRoute } from "@/lib/routes";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

/**
 * POST /api/orders/:id/proof — complete a delivery.
 * multipart form: photo (image file, optional), signature (PNG data URL, optional), recipientName (optional).
 * At least a photo or a signature is required.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const { id } = params;

  const order = await prisma.order.findFirst({ where: { id, companyId } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (!isAdmin && order.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your order" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("photo");
    const signature = formData.get("signature");
    const recipientName = String(formData.get("recipientName") || "").trim().slice(0, 120) || null;

    const photo = file instanceof File && file.size > 0 ? file : null;
    const sigData = typeof signature === "string" && signature.startsWith("data:image/png;base64,") ? signature : null;

    if (!photo && !sigData) {
      return NextResponse.json({ error: "Add a photo or a signature" }, { status: 400 });
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads", "proofs");
    await mkdir(uploadDir, { recursive: true });
    const stamp = Date.now();

    let proofPhoto: string | undefined;
    if (photo) {
      if (!photo.type.startsWith("image/")) {
        return NextResponse.json({ error: "File must be an image" }, { status: 400 });
      }
      if (photo.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "File too large (max 10MB)" }, { status: 400 });
      }
      // Extension comes from the MIME type, never from the uploaded file name
      const ext = IMAGE_EXT[photo.type] || "jpg";
      const filename = `${order.trackingNumber}-${stamp}.${ext}`;
      await writeFile(path.join(uploadDir, filename), Buffer.from(await photo.arrayBuffer()));
      proofPhoto = `/uploads/proofs/${filename}`;
    }

    let proofSignature: string | undefined;
    if (sigData) {
      const buf = Buffer.from(sigData.slice("data:image/png;base64,".length), "base64");
      if (buf.length > 2 * 1024 * 1024) {
        return NextResponse.json({ error: "Signature too large" }, { status: 400 });
      }
      const filename = `${order.trackingNumber}-${stamp}-signature.png`;
      await writeFile(path.join(uploadDir, filename), buf);
      proofSignature = `/uploads/proofs/${filename}`;
    }

    const updated = await prisma.order.update({
      where: { id },
      data: {
        ...(proofPhoto ? { proofPhoto } : {}),
        ...(proofSignature ? { proofSignature } : {}),
        recipientName,
        status: "DELIVERED",
        deliveredAt: new Date(),
      },
    });

    await logEvent(id, "DELIVERED", recipientName ? `Received by ${recipientName}` : "Delivered with photo proof");
    if (order.routeId) await advanceRoute(order.routeId);

    return NextResponse.json({ order: updated, proofUrl: proofPhoto });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
