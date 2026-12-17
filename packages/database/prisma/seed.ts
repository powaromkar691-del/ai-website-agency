import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/client/client.js";

const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.OWNER_PASSWORD;
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("Set DATABASE_URL before seeding.");
}
if (!email || !password || password.length < 12) {
  throw new Error("Set OWNER_EMAIL and an OWNER_PASSWORD of at least 12 characters before seeding.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

try {
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new Error("The configured owner email already exists; refusing to overwrite the account.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.workspace.create({
    data: {
      name: "Agency workspace",
      users: {
        create: {
          email,
          name: "Workspace owner",
          passwordHash,
          role: "OWNER",
        },
      },
    },
  });
  console.log("Created the initial owner and workspace.");
} finally {
  await prisma.$disconnect();
}
