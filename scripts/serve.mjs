// Starts the built app as the hosted public demo: the same recorded experience as `npm run demo`, at any address.
// It never contacts Swiggy or Gemini, never places an order, and gives each visitor a private campus in memory.
// Needs no secret: a cookie key is made at start when ENCRYPTION_SECRET is not set.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const next = join(root, "node_modules/next/dist/bin/next");
const port = process.env.PORT || "3000";
const secret = /^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_SECRET ?? "") ? process.env.ENCRYPTION_SECRET : randomBytes(32).toString("hex");

// Holds only the seeded campus the server checks at start; every visitor's campus lives in memory.
const database = join(tmpdir(), "swiggy-campus-public.db");
for (const suffix of ["", "-wal", "-shm"]) rmSync(database + suffix, { force: true });

const env = {
  ...process.env,
  PUBLIC_DEMO: "true",
  MCP_MODE: "replay",
  CONCIERGE_RANKER: "code",
  ENABLE_REAL_ORDERS: "false",
  DEMO_RECORDING: "true",
  ENCRYPTION_SECRET: secret,
  SWIGGY_CAMPUS_DB: database,
  NODE_ENV: "production",
};
delete env.GEMINI_API_KEY; // Never used by the hosted demo, so never handed to the server.

console.log(`Public demo on port ${port}: recorded Swiggy data, simulated orders.`);
const server = spawn(process.execPath, [next, "start", "-H", "0.0.0.0", "-p", port], { cwd: root, stdio: "inherit", env });
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
