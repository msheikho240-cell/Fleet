import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

/**
 * Safe to run any time (and after every update):
 * - makes sure the platform owner's own company exists,
 * - moves any data from before multi-company support into that company,
 * - creates the demo logins and sample orders if they are missing.
 */
async function main() {
  console.log("Seeding database...");

  const companyName = process.env.DEFAULT_COMPANY_NAME || "JO Courier";
  const depotPostcode = process.env.DEPOT_POSTCODE || "HP18 9QQ";

  // 1. Your own company — free forever on the Business plan
  const company = await prisma.company.upsert({
    where: { slug: "dxp-courier" },
    update: {},
    create: {
      name: companyName,
      slug: "dxp-courier",
      trackingPrefixes: "JO,DXP,FH",
      depotPostcode,
      plan: "BUSINESS",
      status: "ACTIVE",
    },
  });
  // Renamed from "DXP Courier"
  if (company.name === "DXP Courier" && companyName !== "DXP Courier") {
    await prisma.company.update({ where: { id: company.id }, data: { name: companyName } });
    console.log(`Renamed company: DXP Courier -> ${companyName}`);
  }
  console.log("Company:", companyName);
  // Move companies still on the old default colour to the new brand green
  await prisma.company.updateMany({ where: { brandColor: "#4f46e5" }, data: { brandColor: "#0b7a5c" } });

  // 2. Anything created before companies existed belongs to it
  const moved = await Promise.all([
    prisma.user.updateMany({ where: { companyId: null }, data: { companyId: company.id } }),
    prisma.order.updateMany({ where: { companyId: null }, data: { companyId: company.id } }),
    prisma.route.updateMany({ where: { companyId: null }, data: { companyId: company.id } }),
    prisma.vehicle.updateMany({ where: { companyId: null }, data: { companyId: company.id } }),
  ]);
  const movedTotal = moved.reduce((s, r) => s + r.count, 0);
  if (movedTotal) console.log(`Moved ${movedTotal} existing records into ${company.name}`);

  // 3. Platform owner (you): admin of your company + the Platform panel
  const ownerEmail = (process.env.OWNER_EMAIL || "admin@jocourier.co.uk").toLowerCase();
  const existingOwner = await prisma.user.findUnique({ where: { email: ownerEmail } });
  if (existingOwner) {
    if (existingOwner.role !== "SUPER_ADMIN") {
      await prisma.user.update({ where: { id: existingOwner.id }, data: { role: "SUPER_ADMIN", companyId: existingOwner.companyId || company.id } });
      console.log("Upgraded to platform owner:", ownerEmail);
    }
  } else {
    await prisma.user.create({
      data: {
        email: ownerEmail,
        password: await bcrypt.hash(process.env.OWNER_PASSWORD || "admin123", 12),
        name: "Admin",
        role: "SUPER_ADMIN",
        companyId: company.id,
      },
    });
    console.log("Platform owner:", ownerEmail);
  }

  // 4. Demo driver + van
  // Older installs used driver1@dxpcourier.co.uk for the same demo driver
  const driver =
    (await prisma.user.findFirst({ where: { email: { in: ["driver1@jocourier.co.uk", "driver1@dxpcourier.co.uk"] } } })) ||
    (await prisma.user.create({
      data: {
        email: "driver1@jocourier.co.uk",
        password: await bcrypt.hash("driver123", 12),
        name: "Demo Driver",
        role: "DRIVER",
        phone: "07700900001",
        companyId: company.id,
      },
    }));
  console.log("Driver user:", driver.email);

  const van = await prisma.vehicle.findFirst({ where: { companyId: company.id, registration: "AB12 CDE" } });
  if (!van) {
    await prisma.vehicle.create({ data: { registration: "AB12 CDE", make: "Mercedes", model: "Sprinter", companyId: company.id } });
    console.log("Vehicle: AB12 CDE");
  }

  // 5. Sample orders (only the ones that don't exist yet)
  const sampleOrders = [
    { customerName: "John Smith", deliveryAddress: "14 High Street, Aylesbury", postcode: "HP20 1SQ", description: "3-seater sofa bed", trackingNumber: "JO-10000001", sellingPrice: 649, services: [{ name: "Room of Choice Delivery", price: 0 }] },
    { customerName: "Sarah Jones", deliveryAddress: "22 Buckingham Road, Bicester", postcode: "OX26 6BT", description: "Coffee table", trackingNumber: "JO-10000002", sellingPrice: 189 },
    { customerName: "Michael Brown", deliveryAddress: "7 Church Lane, Thame", postcode: "OX9 3AJ", description: "Wardrobe set", trackingNumber: "JO-10000003", sellingPrice: 899, services: [{ name: "Assembly / Fitting", price: 45 }] },
    { customerName: "Emma Wilson", deliveryAddress: "31 Station Road, Haddenham", postcode: "HP17 8AN", description: "Dining table + 4 chairs", trackingNumber: "JO-10000004", sellingPrice: 549, services: [{ name: "Assembly / Fitting", price: 35 }, { name: "Removal of Old Item", price: 25 }] },
    { customerName: "David Taylor", deliveryAddress: "5 Mill End, Long Crendon", postcode: "HP18 9BG", description: "King size bed frame", trackingNumber: "JO-10000005", sellingPrice: 479, services: [{ name: "Assembly / Fitting", price: 40 }] },
  ];

  // Demo delivery dates so the "Plan these first" colours show: late, today, tomorrow, in 2 days, in 5 days
  const dayFromToday = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(12, 0, 0, 0);
    return d;
  };
  const demoDays = [-1, 0, 1, 2, 5];

  let created = 0;
  let i = -1;
  for (const { services, ...o } of sampleOrders) {
    i++;
    // Older installs used DXP- for the same demo orders
    const exists = await prisma.order.findFirst({
      where: { trackingNumber: { in: [o.trackingNumber, o.trackingNumber.replace(/^JO-/, "DXP-")] } },
    });
    if (exists) continue;
    await prisma.order.create({
      data: {
        ...o,
        // Item price + service fees is what the driver collects at the door
        amountToCollect: o.sellingPrice + (services?.reduce((t, x) => t + x.price, 0) || 0) || null,
        companyId: company.id,
        scheduledFor: dayFromToday(demoDays[i % demoDays.length]),
        services: services?.length ? { create: services } : undefined,
        events: { create: { status: "PENDING", note: "Order received" } },
      },
    });
    created++;
  }
  if (created) console.log(`Created ${created} sample orders`);

  console.log("\n--- Login Credentials ---");
  console.log(`Owner/Admin: ${ownerEmail} / ${existingOwner ? "(your existing password)" : process.env.OWNER_PASSWORD || "admin123"}`);
  console.log(`Driver:      ${driver.email} / driver123`);
  console.log("-------------------------\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
