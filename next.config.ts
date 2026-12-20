import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/** `npm run dev` keeps its files apart, so it can never overwrite the build that `npm run demo` serves. */
const config = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  serverExternalPackages: ["better-sqlite3"],
  outputFileTracingRoot: process.cwd(),
});

export default config;
