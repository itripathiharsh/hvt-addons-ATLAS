import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { PULSE_DATA_FILE: ".data/test-db.json", PULSE_SECRET: "test-secret" },
    fileParallelism: false,
  },
});
