import { NextRequest, NextResponse } from "next/server";
import { duplicateMessage, findDuplicate } from "@/lib/duplicates";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { collectAmount, isValidTrackingNumber, parseServicesCell } from "@/lib/tracking";
import { checkOrderAllowance, companyPrefixes, uniqueTrackingNumber } from "@/lib/company";
import { geocodePostcodes, normalisePostcode } from "@/lib/geo";
import { logEvents } from "@/lib/events";
import { parseLocalDate } from "@/lib/dates";
import { parseDateCell } from "@/lib/due";

type Row = Record<string, string | undefined>;

/** Accept the common ways people label columns in their spreadsheets. */
const ALIASES: Record<string, string[]> = {
  customerName: ["customername", "name", "customer", "fullname", "recipient"],
  deliveryAddress: ["deliveryaddress", "address", "addressline1", "street"],
  postcode: ["postcode", "postalcode", "zip", "post code"],
  description: ["description", "item", "items", "product", "products"],
  customerEmail: ["customeremail", "email"],
  customerPhone: ["customerphone", "phone", "mobile", "telephone", "tel"],
  // What the driver collects at the door (empty or 0 = already paid)
  sellingPrice: ["sellingprice", "amounttocollect", "collect", "tocollect", "cod", "cashondelivery", "payondelivery", "balancedue"],
  notes: ["notes", "note", "comment", "comments", "instructions"],
  services: ["services", "service", "extras"],
  trackingNumber: ["trackingnumber", "tracking"],
  externalRef: ["externalref", "reference", "ref", "ordernumber", "orderno", "orderid", "order"],
  prefix: ["prefix"],
  weight: ["weight", "weightkg"],
  // The day the customer expects it. Not plain "date": shops use that for the day the order was placed
  deliveryDate: ["deliverydate", "deliveryday", "delivery", "duedate", "due", "deliverby", "deliverybydate", "scheduledfor", "scheduleddate", "bookeddate", "requesteddate", "requesteddeliverydate"],
};

function pick(row: Row, field: string): string {
  const keys = Object.keys(row);
  for (const alias of ALIASES[field] || [field]) {
    const k = keys.find((key) => key.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/ /g, "") === alias.replace(/ /g, ""));
    if (k && row[k] != null && String(row[k]).trim() !== "") return String(row[k]).trim();
  }
  return "";
}

function money(v: string): number | null {
  if (!v) return null;
  const n = parseFloat(v.replace(/[£,\s]/g, ""));
  return isNaN(n) ? null : n;
}

/**
 * POST /api/orders/import
 * Bulk import orders. Expected JSON body: { orders: [ { customerName, deliveryAddress, postcode, ... } ] }
 * Optional columns: sellingPrice (what the driver collects at the door; empty or 0 = paid),
 * services ("Assembly / Fitting:30;Removal of Old Item:20"), notes, customerEmail, customerPhone,
 * deliveryDate (23/12/2026 or 2026-12-23).
 * The driver collects sellingPrice + service fees.
 */
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  let rows: Row[];
  try {
    const body = await req.json();
    rows = body.orders;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No orders provided" }, { status: 400 });
  }
  if (rows.length > 500) {
    return NextResponse.json({ error: "Maximum 500 orders per import" }, { status: 400 });
  }

  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { csvImport: true } });
  if (company && company.csvImport === false) {
    return NextResponse.json({ error: "Importing orders isn't switched on for this account" }, { status: 403 });
  }
  const blocked = await checkOrderAllowance(companyId, rows.length);
  if (blocked) return blocked;
  const prefixes = await companyPrefixes(companyId);

  // Look up every postcode in one go
  const coords = await geocodePostcodes(rows.map((r) => pick(r, "postcode")).filter(Boolean));

  const createdIds: string[] = [];
  const errors: { row: number; error: string }[] = [];
  let located = 0;
  let duplicates = 0;
  // Rows already seen in this file, so the same order twice in one sheet is caught too
  const seenRefs = new Map<string, number>();
  const seenPeople = new Map<string, number>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const customerName = pick(row, "customerName");
    const deliveryAddress = pick(row, "deliveryAddress");
    const rawPostcode = pick(row, "postcode");

    if (!customerName || !deliveryAddress || !rawPostcode) {
      errors.push({ row: i + 2, error: "Missing customerName, deliveryAddress or postcode" });
      continue;
    }

    const postcode = normalisePostcode(rawPostcode);

    // Duplicates: same order number (in the sheet or already saved), or the same customer + postcode + items
    const ref = pick(row, "externalRef").slice(0, 100);
    const personKey = `${customerName.toLowerCase().replace(/\s+/g, " ")}|${postcode}|${pick(row, "description").toLowerCase()}`;
    if (ref && seenRefs.has(ref.toLowerCase())) {
      errors.push({ row: i + 2, error: `Duplicate: order number ${ref} is also on row ${seenRefs.get(ref.toLowerCase())}` });
      duplicates++;
      continue;
    }
    if (seenPeople.has(personKey)) {
      errors.push({ row: i + 2, error: `Duplicate: same customer, postcode and items as row ${seenPeople.get(personKey)}` });
      duplicates++;
      continue;
    }
    const dup = await findDuplicate(companyId, { externalRef: ref, postcode, customerName });
    if (dup && (dup.kind === "ref" || dup.sameCustomer)) {
      errors.push({ row: i + 2, error: `Duplicate: ${duplicateMessage(dup)}` });
      duplicates++;
      continue;
    }
    if (ref) seenRefs.set(ref.toLowerCase(), i + 2);
    seenPeople.set(personKey, i + 2);

    const ll = coords.get(postcode);
    if (ll) located++;
    const wantedPrefix = pick(row, "prefix").toUpperCase();
    const prefix = prefixes.includes(wantedPrefix) ? wantedPrefix : prefixes[0];
    const given = pick(row, "trackingNumber").toUpperCase();
    const services = parseServicesCell(pick(row, "services"));
    const rawDate = pick(row, "deliveryDate");
    const deliveryDate = parseDateCell(rawDate);
    if (rawDate && !deliveryDate) {
      errors.push({ row: i + 2, error: `Delivery date "${rawDate.slice(0, 20)}" not understood. Use 23/12/2026 or 2026-12-23` });
      continue;
    }
    const weight = parseFloat(pick(row, "weight"));

    try {
      const order = await prisma.order.create({
        data: {
          trackingNumber: given && isValidTrackingNumber(given) ? given : await uniqueTrackingNumber(prefix),
          companyId,
          source: "csv",
          externalRef: ref || null,
          customerName,
          customerEmail: pick(row, "customerEmail") || null,
          customerPhone: pick(row, "customerPhone") || null,
          deliveryAddress,
          postcode,
          latitude: ll?.lat ?? null,
          longitude: ll?.lng ?? null,
          description: pick(row, "description") || null,
          notes: pick(row, "notes") || null,
          weight: isNaN(weight) ? null : weight,
          sellingPrice: money(pick(row, "sellingPrice")),
          amountToCollect: collectAmount(money(pick(row, "sellingPrice")), services),
          services: services.length ? { create: services } : undefined,
          scheduledFor: deliveryDate ? parseLocalDate(deliveryDate) : null,
        },
        select: { id: true },
      });
      createdIds.push(order.id);
    } catch (err: unknown) {
      const msg = err instanceof Error && err.message.includes("Unique constraint") ? "Tracking number already exists" : "Could not save row";
      errors.push({ row: i + 2, error: msg });
    }
  }

  await logEvents(createdIds, "PENDING", "Order received");

  return NextResponse.json({
    imported: createdIds.length,
    failed: errors.length,
    duplicates,
    located,
    errors: errors.slice(0, 20), // Show first 20 errors
  });
}
