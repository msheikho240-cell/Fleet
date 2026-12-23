import { PrismaClient } from "@prisma/client";
import { readFileSync, writeFileSync, existsSync } from "fs";

const prisma = new PrismaClient();

const FROM = "@dxpcourier.co.uk";
const TO = "@jocourier.co.uk";

/**
 * Move every login ending in @dxpcourier.co.uk to @jocourier.co.uk (same name before the @).
 * Passwords don't change. Also updates OWNER_EMAIL in .env so `npm run db:seed` keeps matching.
 *
 * Run:  npm run db:rename-logins
 */
async function main() {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: FROM, mode: "insensitive" } },
    select: { id: true, email: true, role: true },
  });

  for (const u of users) {
    const next = u.email.toLowerCase().replace(FROM, TO);
    const taken = await prisma.user.findFirst({ where: { email: { equals: next, mode: "insensitive" } }, select: { id: true } });
    if (taken) {
      console.log(`  skipped ${u.email}: ${next} is already used`);
      continue;
    }
    await prisma.user.update({ where: { id: u.id }, data: { email: next } });
    console.log(`  ${u.email} -> ${next}  (${u.role.toLowerCase().replace("_", " ")})`);
  }

  const companies = await prisma.company.updateMany({
    where: { email: { endsWith: FROM, mode: "insensitive" } },
    data: { email: `admin${TO}` },
  });
  if (companies.count) console.log(`  company contact email -> admin${TO}`);

  // Keep the seed pointing at the same owner
  if (existsSync(".env")) {
    const env = readFileSync(".env", "utf8");
    const updated = env.replace(/^(OWNER_EMAIL\s*=\s*["']?)([^"'\n]*)@dxpcourier\.co\.uk(["']?)$/im, `$1$2${TO}$3`);
    if (updated !== env) {
      writeFileSync(".env", updated);
      console.log("  .env OWNER_EMAIL updated");
    }
  }

  console.log(`Done: ${users.length} login${users.length === 1 ? "" : "s"} checked. Passwords are unchanged.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
