import prisma from "@/lib/db";
import type { OrderStatus } from "@prisma/client";

/** Record a status change in the order's history. Never throws — history must not block deliveries. */
export async function logEvents(orderIds: string[], status: OrderStatus, note?: string, author?: string): Promise<void> {
  if (orderIds.length === 0) return;
  try {
    await prisma.orderEvent.createMany({
      data: orderIds.map((orderId) => ({ orderId, status, note: note || null, author: author || null })),
    });
  } catch (err) {
    console.warn("Could not log order event:", err instanceof Error ? err.message : err);
  }
}

export function logEvent(orderId: string, status: OrderStatus, note?: string, author?: string) {
  return logEvents([orderId], status, note, author);
}

/** An internal comment on an order. Drivers and the office see it; the customer never does. */
export async function addNote(orderId: string, status: OrderStatus, text: string, author: string) {
  return prisma.orderEvent.create({
    data: { orderId, status, note: text, kind: "NOTE", author },
  });
}

/** Only status changes are shown to customers and API partners. */
export const CUSTOMER_EVENTS = { kind: "STATUS" } as const;
