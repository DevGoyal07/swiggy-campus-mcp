// Builds the hosted public demo. City Ride is switched on at build time, as in the recorded video.
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const next = join(root, "node_modules/next/dist/bin/next");
const env = { ...process.env, NEXT_PUBLIC_CITY_RIDE: "on", NEXT_TELEMETRY_DISABLED: "1" };
const { status } = spawnSync(process.execPath, [next, "build"], { cwd: root, stdio: "inherit", env });
process.exit(status ?? 1);
