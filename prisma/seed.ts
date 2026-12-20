import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // Create admin user
  const adminPassword = await bcrypt.hash("admin123", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@dxpcourier.co.uk" },
    update: {},
    create: {
      email: "admin@dxpcourier.co.uk",
      password: adminPassword,
      name: "Admin",
      role: "ADMIN",
    },
  });
  console.log("Admin user:", admin.email);

  // Create a demo driver
  const driverPassword = await bcrypt.hash("driver123", 12);
  const driver = await prisma.user.upsert({
    where: { email: "driver1@dxpcourier.co.uk" },
    update: {},
    create: {
      email: "driver1@dxpcourier.co.uk",
      password: driverPassword,
      name: "Demo Driver",
      role: "DRIVER",
      phone: "07700900001",
    },
  });
  console.log("Driver user:", driver.email);

  // Create a demo vehicle
  const vehicle = await prisma.vehicle.upsert({
    where: { registration: "AB12 CDE" },
    update: {},
    create: {
      registration: "AB12 CDE",
      make: "Mercedes",
      model: "Sprinter",
    },
  });
  console.log("Vehicle:", vehicle.registration);

  // Create sample orders
  const sampleOrders = [
    { customerName: "John Smith", deliveryAddress: "14 High Street, Aylesbury", postcode: "HP20 1SQ", description: "3-seater sofa bed", trackingNumber: "DXP-10000001" },
    { customerName: "Sarah Jones", deliveryAddress: "22 Buckingham Road, Bicester", postcode: "OX26 6BT", description: "Coffee table", trackingNumber: "DXP-10000002" },
    { customerName: "Michael Brown", deliveryAddress: "7 Church Lane, Thame", postcode: "OX9 3AJ", description: "Wardrobe set", trackingNumber: "DXP-10000003" },
    { customerName: "Emma Wilson", deliveryAddress: "31 Station Road, Haddenham", postcode: "HP17 8AN", description: "Dining table + 4 chairs", trackingNumber: "DXP-10000004" },
    { customerName: "David Taylor", deliveryAddress: "5 Mill End, Long Crendon", postcode: "HP18 9BG", description: "King size bed frame", trackingNumber: "DXP-10000005" },
  ];

  for (const o of sampleOrders) {
    await prisma.order.upsert({
      where: { trackingNumber: o.trackingNumber },
      update: {},
      create: o,
    });
  }
  console.log(`Created ${sampleOrders.length} sample orders`);

  console.log("\n--- Login Credentials ---");
  console.log("Admin:  admin@dxpcourier.co.uk / admin123");
  console.log("Driver: driver1@dxpcourier.co.uk / driver123");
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
