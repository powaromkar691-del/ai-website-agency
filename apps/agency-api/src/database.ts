import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/client/index.js";

export type AgencyDatabase = PrismaClient;

export function createDatabase(databaseUrl: string | undefined): AgencyDatabase | null {
  if (!databaseUrl) return null;

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter });
}
