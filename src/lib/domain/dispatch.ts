import { randomBytes } from "node:crypto";
import type { Db } from "../db/index";
import { getMcpManager } from "../mcp/client-manager";
import type { EventBus } from "../mcp/event-bus";
import { singleton } from "../runtime/singletons";
import { DomainError } from "./errors";
import { SimulatedGateway, SwiggyGateway, type OrderGateway, type Placement } from "./order-gateway";
import { abandonDispatch, beginDispatch, lockAndSettle, markDispatched, markDispatchFailed, refundFailedDispatch } from "./pool-engine";
import { realOrdersEnabled } from "./real-orders";

const TOKEN_TTL_MS = 2 * 60_000;

/** Single-use proof that a person just clicked Confirm, tied to one pool and one student. */
export class DispatchTokens {
  private readonly tokens = new Map<string, { poolId: string; studentId: string; expires: number }>();

  issue(poolId: string, studentId: string, now = Date.now()): { dispatchToken: string; expiresAt: string } {
    for (const [token, entry] of this.tokens) if (entry.expires <= now || (entry.poolId === poolId && entry.studentId === studentId)) this.tokens.delete(token);
    const dispatchToken = randomBytes(32).toString("base64url");
    this.tokens.set(dispatchToken, { poolId, studentId, expires: now + TOKEN_TTL_MS });
    return { dispatchToken, expiresAt: new Date(now + TOKEN_TTL_MS).toISOString() };
  }

  consume(token: string, poolId: string, studentId: string, now = Date.now()): void {
    const entry = this.tokens.get(token);
    this.tokens.delete(token);
    if (!entry || entry.poolId !== poolId || entry.studentId !== studentId || entry.expires <= now) {
      throw new DomainError("INVALID_DISPATCH_TOKEN", "This confirmation has expired. Please confirm again.", 403);
    }
  }
}
export const getDispatchTokens = (): DispatchTokens => singleton("dispatchTokens", () => new DispatchTokens());

export const getOrderGateway = (): OrderGateway => (realOrdersEnabled() ? new SwiggyGateway(getMcpManager()) : new SimulatedGateway());

const inProgress = (): Set<string> => singleton("dispatchInProgress", () => new Set<string>());

/**
 * Order of events: stop joins, check the final bill, settle once, place once.
 * Call only after a dispatch token has been consumed.
 */
export async function dispatchPool(deps: { db: Db; bus: EventBus; gateway: OrderGateway }, poolId: string): Promise<{ simulated: boolean }> {
  const { db, bus, gateway } = deps;
  const changed = () => bus.emit({ type: "pool.updated", poolId });
  const running = inProgress();
  if (running.has(poolId)) throw new DomainError("DISPATCH_IN_PROGRESS", "This pool is already being dispatched.", 409);
  running.add(poolId);
  try {
    const start = beginDispatch(db, poolId);
    if (start.kind === "ALREADY_DISPATCHED") return { simulated: gateway.simulated };
    changed();
    if (start.kind === "CANCELLED") throw new DomainError("NOT_ENOUGH_MEMBERS", "Fewer than two people had paid, so the pool was cancelled and refunded.", 409);

    const { pool, members } = start;
    const quote = await gateway
      .quote(pool, members)
      .then((q) => {
        if (q.toPayPaise > pool.maxBasketPaise) throw new DomainError("POOL_CAP_REACHED", "The final bill is over the ₹1000 limit, so nothing was ordered.", 409);
        return q;
      })
      .catch((error: unknown) => {
        abandonDispatch(db, poolId);
        changed();
        throw error;
      });

    lockAndSettle(db, poolId, quote.source === "LIVE" ? quote.feePaise : null);
    changed();

    const placement = await gateway
      .place(pool, quote)
      .catch((): Placement => ({ outcome: "UNKNOWN", reason: "The order request was interrupted" }));
    if (placement.outcome === "PLACED") {
      markDispatched(db, poolId, placement.orderId);
      changed();
      return { simulated: gateway.simulated };
    }
    if (placement.outcome === "UNKNOWN") {
      // Refunding or retrying could both be wrong here, so leave it LOCKED for a person to check.
      throw new DomainError("DISPATCH_UNCONFIRMED", "Swiggy did not confirm the order. Check the Swiggy app before doing anything else.", 502);
    }
    markDispatchFailed(db, poolId);
    changed();
    refundFailedDispatch(db, poolId);
    changed();
    throw new DomainError("DISPATCH_FAILED", "Swiggy did not accept the order. Everyone has been refunded in full.", 502);
  } finally {
    running.delete(poolId);
  }
}
