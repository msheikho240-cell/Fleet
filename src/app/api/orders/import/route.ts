import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSessionFromRequest, requireRole } from "@/lib/auth";
import { generateTrackingNumber } from "@/lib/tracking";

/**
 * POST /api/orders/import
 * Bulk import orders from CSV data.
 * Expected JSON body: { orders: [ { customerName, deliveryAddress, postcode, ... } ] }
 */
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "ADMIN");
  if (denied) return denied;

  try {
    const { orders: rows } = await req.json();

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "No orders provided" }, { status: 400 });
    }

    if (rows.length > 500) {
      return NextResponse.json({ error: "Maximum 500 orders per import" }, { status: 400 });
    }

    const created = [];
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.customerName || !row.deliveryAddress || !row.postcode) {
        errors.push({ row: i + 1, error: "Missing required fields (customerName, deliveryAddress, postcode)" });
        continue;
      }

      try {
        const order = await prisma.order.create({
          data: {
            trackingNumber: row.trackingNumber || generateTrackingNumber(row.prefix || "DXP"),
            customerName: row.customerName,
            customerEmail: row.customerEmail || null,
            customerPhone: row.customerPhone || null,
            deliveryAddress: row.deliveryAddress,
            postcode: row.postcode.toUpperCase(),
            description: row.description || null,
            weight: row.weight ? parseFloat(row.weight) : null,
            notes: row.notes || null,
          },
        });
        created.push(order);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        errors.push({ row: i + 1, error: msg });
      }
    }

    return NextResponse.json({
      imported: created.length,
      failed: errors.length,
      errors: errors.slice(0, 20), // Show first 20 errors
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
