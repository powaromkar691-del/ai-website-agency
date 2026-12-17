import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client/client.js";

const globalForPrisma = globalThis as typeof globalThis & {
  agencyPrisma?: PrismaClient;
};

export class DatabaseUnavailableError extends Error {
  constructor() {
    super("DATABASE_URL is not configured.");
    this.name = "DatabaseUnavailableError";
  }
}

export function getPrisma(): PrismaClient {
  if (!process.env.DATABASE_URL) {
    throw new DatabaseUnavailableError();
  }
  if (!globalForPrisma.agencyPrisma) {
    globalForPrisma.agencyPrisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return globalForPrisma.agencyPrisma;
}
