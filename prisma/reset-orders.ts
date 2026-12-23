import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Fresh start after testing (your own company only, slug "dxp-courier"):
 * - every order goes back to Pending, off any route, with test proof, payments, attempts and notes cleared
 * - the routes that are left empty are removed
 * - tracking numbers move to the JO- prefix (same digits where free); DXP and FH stay accepted
 * - "Assembly" and "Fitting" services are merged into "Assembly / Fitting"
 * - the driver collects selling price + service fees (0 = paid)
 *
 * Run:  npx tsx prisma/reset-orders.ts
 */
const NEW_PREFIXES = "JO,DXP,FH";

async function main() {
  const company =
    (await prisma.company.findUnique({ where: { slug: "dxp-courier" } })) ||
    (await prisma.company.findFirst({ orderBy: { createdAt: "asc" } }));
  if (!company) throw new Error("No company found. Run npm run db:seed first.");
  console.log(`Company: ${company.name}`);

  await prisma.company.update({ where: { id: company.id }, data: { trackingPrefixes: NEW_PREFIXES } });
  console.log(`Tracking prefixes: ${NEW_PREFIXES} (new orders start with JO-)`);

  const orders = await prisma.order.findMany({
    where: { companyId: company.id },
    select: {
      id: true,
      trackingNumber: true,
      customerName: true,
      description: true,
      sellingPrice: true,
      services: { select: { id: true, name: true, price: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  let renamed = 0;
  for (const o of orders) {
    // 1. Back to Pending, clean
    await prisma.order.update({
      where: { id: o.id },
      data: {
        status: "PENDING",
        routeId: null,
        driverId: null,
        deliverySequence: null,
        outForDeliveryAt: null,
        deliveredAt: null,
        failureReason: null,
        proofPhoto: null,
        proofPhoto2: null,
        proofSignature: null,
        safePlace: null,
        recipientName: null,
        scheduledFor: null,
        attempts: 0,
        lastAttemptAt: null,
        lastAttemptBy: null,
        attemptPhoto: null,
        cancelledAt: null,
        amountCollected: null,
        paymentMethod: null,
        paymentCollectedAt: null,
        paymentNote: null,
        rating: null,
        feedback: null,
        feedbackAt: null,
      },
    });

    // 2. JO- tracking number, keeping the digits when nobody else has them
    const m = o.trackingNumber.match(/^([A-Z]{2,5})-(\d{8})$/);
    if (m && m[1] !== "JO") {
      let candidate = `JO-${m[2]}`;
      for (let i = 0; i < 10 && (await prisma.order.findUnique({ where: { trackingNumber: candidate }, select: { id: true } })); i++) {
        candidate = `JO-${Math.floor(10000000 + Math.random() * 90000000)}`;
      }
      await prisma.order.update({ where: { id: o.id }, data: { trackingNumber: candidate } });
      console.log(`  ${o.trackingNumber} -> ${candidate}  ${o.customerName}`);
      renamed++;
    }

    // 3. History starts again
    await prisma.orderEvent.deleteMany({ where: { orderId: o.id } });
    await prisma.orderEvent.create({ data: { orderId: o.id, status: "PENDING", note: "Order received" } });
  }

  // 4. "Assembly" and "Fitting" are one service now
  const merged = await prisma.orderService.updateMany({
    where: { order: { companyId: company.id }, name: { in: ["Assembly", "Fitting", "assembly", "fitting"] } },
    data: { name: "Assembly / Fitting" },
  });
  if (merged.count) console.log(`${merged.count} Assembly/Fitting services merged into "Assembly / Fitting"`);

  // 5. Item price + service fees is what the driver collects at the door
  let toCollect = 0;
  for (const o of orders) {
    const total = (o.sellingPrice || 0) + o.services.reduce((t, s) => t + (s.price || 0), 0);
    const amount = total > 0 ? Math.round(total * 100) / 100 : null;
    await prisma.order.update({ where: { id: o.id }, data: { amountToCollect: amount } });
    if (amount) toCollect++;
  }
  console.log(`${toCollect} orders collect item + services on delivery, ${orders.length - toCollect} are paid`);

  // 6. Routes are empty now
  const routes = await prisma.route.deleteMany({ where: { companyId: company.id, orders: { none: {} } } });

  console.log(`\nDone: ${orders.length} orders back in Pending, ${renamed} renumbered to JO-, ${routes.count} empty routes removed.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
