import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * FOR TEST DATA ONLY. Gives a delivery date to open orders that don't have one, so you can see
 * the "Plan these first" colours: late (yesterday), due today, due tomorrow, in 2 days, in 5 days, then repeats.
 * Orders that already have a delivery date, and delivered or cancelled orders, are not touched.
 *
 * Run:  npm run db:demo-dates
 */
async function main() {
  const orders = await prisma.order.findMany({
    where: { scheduledFor: null, status: { notIn: ["DELIVERED", "CANCELLED"] } },
    select: { id: true, trackingNumber: true, customerName: true },
    orderBy: { createdAt: "asc" },
  });
  const days = [-1, 0, 1, 2, 5];
  const labels: Record<number, string> = { [-1]: "yesterday (late)", 0: "today", 1: "tomorrow", 2: "in 2 days", 5: "in 5 days" };
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i];
    const n = days[i % days.length];
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(12, 0, 0, 0);
    await prisma.order.update({ where: { id: o.id }, data: { scheduledFor: d } });
    console.log(`  ${o.trackingNumber} ${o.customerName}: ${labels[n]}`);
  }
  console.log(`Done: ${orders.length} order${orders.length === 1 ? "" : "s"} given a test delivery date.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
