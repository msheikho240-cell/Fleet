import prisma from "@/lib/db";
import type { OrderStatus } from "@prisma/client";

/** Record a status change in the order's history. Never throws — history must not block deliveries. */
export async function logEvents(orderIds: string[], status: OrderStatus, note?: string): Promise<void> {
  if (orderIds.length === 0) return;
  try {
    await prisma.orderEvent.createMany({
      data: orderIds.map((orderId) => ({ orderId, status, note: note || null })),
    });
  } catch (err) {
    console.warn("Could not log order event:", err instanceof Error ? err.message : err);
  }
}

export function logEvent(orderId: string, status: OrderStatus, note?: string) {
  return logEvents([orderId], status, note);
}
