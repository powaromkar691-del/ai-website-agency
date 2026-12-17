import { createServer } from "./server.js";
import { env } from "./env.js";

const app = createServer();

try {
  await app.listen({
    host: env.API_HOST,
    port: env.API_PORT,
  });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
