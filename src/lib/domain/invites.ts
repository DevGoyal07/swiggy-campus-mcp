import { and, eq } from "drizzle-orm";
import type { Db } from "../db/index";
import { orderMatesGraph } from "../db/schema";
import type { EventBus } from "../mcp/event-bus";
import { singleton } from "../runtime/singletons";
import { DomainError } from "./errors";
import type { ItemCatalog } from "./item-catalog";
import { assertCanJoin, assertFitsCap, payAndLock } from "./pool-engine";

export const JOIN_DELAY_MS = 2_500;
const pending = (): Set<string> => singleton("pendingInvites", () => new Set<string>());

export function assertMate(db: Db, studentId: string, mateId: string): void {
  const known = db.select().from(orderMatesGraph).where(and(eq(orderMatesGraph.studentId, studentId), eq(orderMatesGraph.mateId, mateId))).get();
  if (!known) throw new DomainError("NOT_A_MATE", "You can only invite people you have ordered with before.", 403);
}

/** Invites a past order-mate, who then joins after a short, SIMULATED delay. */
export function inviteMate(
  deps: { db: Db; bus: EventBus; catalog: ItemCatalog },
  input: { poolId: string; inviterId: string; mateId: string },
): { mateName: string; joinsInMs: number; simulated: true } {
  const { db, bus, catalog } = deps;
  const { poolId, inviterId, mateId } = input;
  assertMate(db, inviterId, mateId);
  const { pool, student } = assertCanJoin(db, poolId, mateId);
  const item = catalog.suggestFor(student, pool.vertical, pool.merchantId);
  if (!item) throw new DomainError("NO_SUITABLE_ITEM", `Nothing on this menu suits ${student.name}.`, 409);
  assertFitsCap(db, pool, item.subtotalPaise); // Otherwise the friend would be notified and then never join.
  const key = `${poolId}:${mateId}`;
  if (pending().has(key)) throw new DomainError("ALREADY_INVITED", `${student.name} has already been invited.`, 409);
  pending().add(key);
  setTimeout(() => {
    pending().delete(key);
    try {
      payAndLock(db, { poolId, studentId: mateId, items: [item], reason: "SIMULATED_JOIN" });
      bus.emit({ type: "pool.updated", poolId });
    } catch (error) {
      // The pool may have closed or filled up while the invite was on its way.
      if (!(error instanceof DomainError)) console.error("Simulated join failed", error);
    }
  }, JOIN_DELAY_MS).unref();
  return { mateName: student.name, joinsInMs: JOIN_DELAY_MS, simulated: true };
}
