// Starts the built app for a recording: recorded data, built-in ranking, no real orders, and a fresh campus every time.
// Builds first when there is no build, or when anything it is made from has changed since.
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const next = join(root, "node_modules/next/dist/bin/next");
const buildId = join(root, ".next", "BUILD_ID");
const MADE_FROM = ["src", "public", "data/seed", "next.config.ts", "postcss.config.mjs", "package.json", "package-lock.json", ".env.local"];

/** When a file, or anything in a folder, last changed. A folder's own time also covers deleted and renamed files. */
function changedAt(path) {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) return 0;
  return stat.isDirectory() ? Math.max(stat.mtimeMs, ...readdirSync(path).map((name) => changedAt(join(path, name)))) : stat.mtimeMs;
}
// A throwaway database, so the app's own data and Swiggy login are never touched.
const database = join(tmpdir(), "swiggy-campus-demo.db");
try {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(database + suffix, { force: true });
} catch {
  console.error("The demo is already running. Stop it first (Ctrl+C in its window).");
  process.exit(1);
}
const built = changedAt(buildId);
const changed = MADE_FROM.filter((path) => changedAt(join(root, path)) > built);
if (changed.length) {
  console.log(built ? `Changed since the last build: ${changed.join(", ")}. Rebuilding first.` : "No build yet. Building first.");
  const { status } = spawnSync(process.execPath, [next, "build"], { cwd: root, stdio: "inherit" });
  if (status !== 0) {
    rmSync(buildId, { force: true }); // A half-finished build must never be served.
    console.error("The build failed, so the demo was not started.");
    process.exit(1);
  }
}
console.log("Home screen: http://localhost:3000/home\nWorkspace (TOUR): http://localhost:3000");
const server = spawn(process.execPath, [next, "start", "-H", "localhost", "-p", "3000"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, MCP_MODE: "replay", CONCIERGE_RANKER: "code", ENABLE_REAL_ORDERS: "false", DEMO_RECORDING: "true", SWIGGY_CAMPUS_DB: database },
});
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
