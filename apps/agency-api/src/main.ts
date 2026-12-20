import { createServer } from "./server.js";
import { env } from "./env.js";

const app = createServer();

try {
  await app.listen({ host: env.API_HOST, port: env.API_PORT });
} catch (error) {
  app.log.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "API startup failed");
  process.exitCode = 1;
}
