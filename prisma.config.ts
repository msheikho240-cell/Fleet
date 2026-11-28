generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum OrderStatus {
  Pending
  Delivered
  Rescheduled
}

enum Role {
  ADMIN
  DRIVER
}

model Vehicle {
  id        String   @id @default(cuid())
  plate     String   @unique
  model     String?
  capacity  String?
  notes     String?
  createdAt DateTime @default(now())

  drivers Driver[]
  orders  Order[]
}

model Driver {
  id        String   @id @default(cuid())
  name      String
  phone     String?
  pinHash   String?
  createdAt DateTime @default(now())

  vehicleId String?
  vehicle   Vehicle? @relation(fields: [vehicleId], references: [id], onDelete: SetNull)

  orders Order[]
}

model Order {
  id         String      @id @default(cuid())
  orderNo    String
  customer   String
  phone      String?
  address    String
  items      String?
  date       DateTime    @db.Date
  status     OrderStatus @default(Pending)
  comment    String?
  newDate    DateTime?   @db.Date
  receivedBy String?
  proofUrl   String?
  doneAt     DateTime?
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt

  driverId String?
  driver   Driver? @relation(fields: [driverId], references: [id], onDelete: SetNull)

  vehicleId String?
  vehicle   Vehicle? @relation(fields: [vehicleId], references: [id], onDelete: SetNull)

  @@index([date, status])
  @@index([driverId])
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  name         String?
  role         Role     @default(ADMIN)
  createdAt    DateTime @default(now())
}generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum OrderStatus {
  Pending
  Delivered
  Rescheduled
}

enum Role {
  ADMIN
  DRIVER
}

model Vehicle {
  id        String   @id @default(cuid())
  plate     String   @unique
  model     String?
  capacity  String?
  notes     String?
  createdAt DateTime @default(now())

  drivers Driver[]
  orders  Order[]
}

model Driver {
  id        String   @id @default(cuid())
  name      String
  phone     String?
  pinHash   String?
  createdAt DateTime @default(now())

  vehicleId String?
  vehicle   Vehicle? @relation(fields: [vehicleId], references: [id], onDelete: SetNull)

  orders Order[]
}

model Order {
  id         String      @id @default(cuid())
  orderNo    String
  customer   String
  phone      String?
  address    String
  items      String?
  date       DateTime    @db.Date
  status     OrderStatus @default(Pending)
  comment    String?
  newDate    DateTime?   @db.Date
  receivedBy String?
  proofUrl   String?
  doneAt     DateTime?
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt

  driverId String?
  driver   Driver? @relation(fields: [driverId], references: [id], onDelete: SetNull)

  vehicleId String?
  vehicle   Vehicle? @relation(fields: [vehicleId], references: [id], onDelete: SetNull)

  @@index([date, status])
  @@index([driverId])
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  name         String?
  role         Role     @default(ADMIN)
  createdAt    DateTime @default(now())
}