import { getDb } from "../db";
import { evaluateCutoffs } from "../domain/pool-engine";
import { getEventBus } from "../mcp/event-bus";
import { singleton } from "./singletons";

/** Runs once when the server starts. */
export function start(): void {
  if (process.env.NEXT_PUBLIC_BASE_URL !== "http://localhost:3000") {
    throw new Error('NEXT_PUBLIC_BASE_URL must be exactly "http://localhost:3000".');
  }
  getDb(); // Creates, migrates and seeds the database.
  singleton("cutoffTimer", () =>
    setInterval(() => {
      try {
        for (const poolId of evaluateCutoffs(getDb())) getEventBus().emit({ type: "pool.updated", poolId });
      } catch (error) {
        console.error("Cutoff check failed", error);
      }
    }, 15_000).unref(),
  );
}
