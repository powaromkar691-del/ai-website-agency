import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/discovery.test.ts", "src/health.test.ts"],
    exclude: ["**/dist/**"],
    environment: "node",
  },
});
