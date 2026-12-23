import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Bring existing orders in line with the current rules, without touching their status or routes:
 * - "Assembly" and "Fitting" services become one "Assembly / Fitting"
 * - amount to collect = selling price + service fees (orders already paid at the door are left alone)
 *
 * Run:  npm run db:sync-collect
 */
async function main() {
  const merged = await prisma.orderService.updateMany({
    where: { name: { in: ["Assembly", "Fitting", "assembly", "fitting"] } },
    data: { name: "Assembly / Fitting" },
  });
  console.log(`${merged.count} Assembly/Fitting services merged into "Assembly / Fitting"`);

  const orders = await prisma.order.findMany({
    where: { paymentCollectedAt: null },
    select: { id: true, trackingNumber: true, sellingPrice: true, amountToCollect: true, services: { select: { price: true } } },
  });

  let changed = 0;
  for (const o of orders) {
    const total = (o.sellingPrice || 0) + o.services.reduce((t, s) => t + (s.price || 0), 0);
    const amount = total > 0 ? Math.round(total * 100) / 100 : null;
    if ((amount ?? 0) !== (o.amountToCollect ?? 0)) {
      await prisma.order.update({ where: { id: o.id }, data: { amountToCollect: amount } });
      console.log(`  ${o.trackingNumber}: collect ${amount ? `£${amount.toFixed(2)}` : "nothing (paid)"}`);
      changed++;
    }
  }
  console.log(`Done: ${changed} of ${orders.length} unpaid orders updated.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
