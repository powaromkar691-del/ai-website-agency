import "dotenv/config";
import { defineConfig } from "prisma/config";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && process.argv.some((argument) => argument === "migrate")) {
  throw new Error("Set DATABASE_URL before running Prisma migrations.");
}

export default defineConfig({
  schema: "packages/database/prisma/schema.prisma",
  migrations: {
    path: "packages/database/prisma/migrations",
    seed: "tsx packages/database/prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl ?? "postgresql://agency:missing@127.0.0.1:1/agency",
  },
});
