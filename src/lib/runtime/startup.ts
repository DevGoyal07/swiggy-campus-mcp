import { getDb } from "../db";
import { evaluateCutoffs } from "../domain/pool-engine";
import { getEventBus } from "../mcp/event-bus";
import { expiredSandboxes, isPublicDemo, runInSandbox, sandboxIds } from "./public-demo";
import { dropSandbox, sandboxExists, singleton } from "./singletons";

/** Closes pools whose window has ended, in one campus. */
function closeEndedPools(): void {
  for (const poolId of evaluateCutoffs(getDb())) getEventBus().emit({ type: "pool.updated", poolId });
}

/** Runs once when the server starts. */
export function start(): void {
  // The hosted demo never takes a Swiggy login, so it may run at any address.
  if (!isPublicDemo() && process.env.NEXT_PUBLIC_BASE_URL !== "http://localhost:3000") {
    throw new Error('NEXT_PUBLIC_BASE_URL must be exactly "http://localhost:3000".');
  }
  getDb(); // Creates, migrates and seeds the database.
  singleton("cutoffTimer", () =>
    setInterval(() => {
      try {
        closeEndedPools();
        if (!isPublicDemo()) return;
        for (const id of expiredSandboxes()) dropSandbox(id);
        // Without touching a visitor's last-used time, so an open tab alone never keeps a campus forever.
        for (const id of sandboxIds()) if (sandboxExists(id)) runInSandbox(id, closeEndedPools, { touch: false });
      } catch (error) {
        console.error("Cutoff check failed", error);
      }
    }, 15_000).unref(),
  );
}
