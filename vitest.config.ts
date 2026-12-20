import { defineConfig } from "vitest/config";

// *.spec.ts files are Playwright tests.
export default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });
