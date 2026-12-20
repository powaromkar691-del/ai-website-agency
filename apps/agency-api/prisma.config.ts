import "dotenv/config";
import { defineConfig } from "prisma/config";

const databaseUrl = process.env.DATABASE_URL;
const prismaArguments = process.argv.slice(2);
const databaseCommands = new Set(["dev", "deploy", "reset", "resolve", "status"]);

if (
  !databaseUrl &&
  prismaArguments[0] === "migrate" &&
  databaseCommands.has(prismaArguments[1] ?? "")
) {
  throw new Error("Set DATABASE_URL before running Prisma migrations.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl ?? "postgresql://agency:missing@127.0.0.1:1/agency",
  },
});
