import prisma from "@/lib/db";
import { normalisePostcode } from "@/lib/geo";

export interface DuplicateMatch {
  /** "ref": same order number — always blocked. "postcode": an open order at the same postcode — a warning. */
  kind: "ref" | "postcode";
  sameCustomer: boolean;
  order: { id: string; trackingNumber: string; customerName: string; postcode: string; status: string; externalRef: string | null };
}

const OPEN_STATUSES = ["PENDING", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "FAILED"] as const;
const SELECT = { id: true, trackingNumber: true, customerName: true, postcode: true, status: true, externalRef: true } as const;

const sameName = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Look for an order this one probably repeats.
 * - Same shop order number (any status, even delivered): a real duplicate.
 * - Same postcode with an order that is still open: likely a duplicate, so we ask first.
 */
export async function findDuplicate(
  companyId: string,
  input: { externalRef?: string | null; postcode?: string | null; customerName?: string | null },
  excludeId?: string
): Promise<DuplicateMatch | null> {
  const ref = input.externalRef?.trim();
  if (ref) {
    const byRef = await prisma.order.findFirst({
      where: { companyId, externalRef: { equals: ref, mode: "insensitive" }, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: SELECT,
    });
    if (byRef) return { kind: "ref", sameCustomer: sameName(byRef.customerName, input.customerName || ""), order: byRef };
  }

  if (input.postcode) {
    const pc = normalisePostcode(input.postcode);
    const open = await prisma.order.findMany({
      where: {
        companyId,
        postcode: { in: [pc, pc.replace(/\s/g, "")] },
        status: { in: [...OPEN_STATUSES] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: SELECT,
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    if (open.length) {
      const match = open.find((o) => sameName(o.customerName, input.customerName || "")) || open[0];
      return { kind: "postcode", sameCustomer: sameName(match.customerName, input.customerName || ""), order: match };
    }
  }
  return null;
}

export function duplicateMessage(d: DuplicateMatch): string {
  if (d.kind === "ref") return `Order number ${d.order.externalRef} is already ${d.order.trackingNumber} (${d.order.customerName})`;
  return d.sameCustomer
    ? `${d.order.customerName} at ${d.order.postcode} already has an open order: ${d.order.trackingNumber}`
    : `There's already an open order at ${d.order.postcode}: ${d.order.trackingNumber} (${d.order.customerName})`;
}
