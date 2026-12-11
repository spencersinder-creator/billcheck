import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: {
      BILLCHECK_MOCK: "1",
      ENCRYPTION_KEY: "dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktdGVzdC0=",
      SESSION_SECRET: "test-session-secret",
      CRON_SECRET: "test-cron-secret",
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
    },
  },
});
