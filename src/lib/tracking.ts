/**
 * Generate a tracking number with DXP or FH prefix.
 * Format: DXP-XXXXXXXX (8 random digits)
 */
export function generateTrackingNumber(prefix: "DXP" | "FH" = "DXP"): string {
  const digits = Math.floor(10000000 + Math.random() * 90000000).toString();
  return `${prefix}-${digits}`;
}

/**
 * Validate tracking number format.
 */
export function isValidTrackingNumber(tn: string): boolean {
  return /^(DXP|FH)-\d{8}$/.test(tn);
}

/**
 * Status labels for display.
 */
export const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  ASSIGNED: "Assigned to Driver",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  FAILED: "Delivery Failed",
};

export const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-gray-100 text-gray-700",
  ASSIGNED: "bg-blue-100 text-blue-700",
  IN_TRANSIT: "bg-yellow-100 text-yellow-700",
  OUT_FOR_DELIVERY: "bg-orange-100 text-orange-700",
  DELIVERED: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
};
