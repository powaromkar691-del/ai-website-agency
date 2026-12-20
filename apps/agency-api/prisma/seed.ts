import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/client/index.js";

const databaseUrl = process.env.DATABASE_URL;
const ownerEmail = process.env.AGENCY_OWNER_EMAIL?.trim().toLowerCase();
const ownerPassword = process.env.AGENCY_OWNER_PASSWORD;

if (!databaseUrl || !ownerEmail || !ownerPassword || ownerPassword.length < 12) {
  throw new Error(
    "Set DATABASE_URL, AGENCY_OWNER_EMAIL and AGENCY_OWNER_PASSWORD (at least 12 characters) before seeding.",
  );
}

const database = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

try {
  const existing = await database.user.findUnique({ where: { email: ownerEmail } });
  if (existing) {
    throw new Error("The requested owner account already exists; refusing to overwrite it.");
  }

  const passwordHash = await bcrypt.hash(ownerPassword, 12);
  await database.workspace.create({
    data: {
      name: process.env.AGENCY_WORKSPACE_NAME?.trim() || "Agency Workspace",
      users: {
        create: {
          email: ownerEmail,
          passwordHash,
          role: "OWNER",
        },
      },
      systemSettings: {
        create: [
          { key: "outbound.enabled", value: false },
          { key: "allowPaidAI", value: false },
          { key: "allowPaidServices", value: false },
          { key: "maxMonthlySpend", value: 0 },
          { key: "automation.paused", value: true },
        ],
      },
    },
  });
  console.log("Created the initial owner and workspace.");
} finally {
  await database.$disconnect();
}
