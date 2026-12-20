import { randomInt } from "node:crypto";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import campusSeed from "../../../data/seed/campus-context.json";
import type { Db } from "../db/index";
import { ledgerEntries, poolMembers, students, wingPools, type PoolItem, type PoolStatus } from "../db/schema";
import { getCartFee } from "./cart-fee";
import { compareFees, getPerHeadFeePaise, settleMember, splitCartFee, splitPool, WORST_CASE_FEE_PAISE, type CartFee } from "./density-pricing";
import { DomainError } from "./errors";

export { DomainError };
export type Pool = typeof wingPools.$inferSelect;
export type Member = typeof poolMembers.$inferSelect;

export interface NewPool {
  vertical: "FOOD" | "INSTAMART";
  hostelId: string;
  floor: number;
  dropPointId: string;
  merchantId: string;
  merchantName: string;
  windowLabel: string;
}

const ACTIVE: PoolStatus[] = ["OPEN", "AWAITING_DISPATCH", "LOCKED", "DISPATCHED", "AT_LOCKER", "DISPATCH_FAILED"];

export function createPool(db: Db, input: NewPool, options: { now?: Date; cutoffMinutes?: number } = {}): string {
  const hostel = campusSeed.hostels.find((h) => h.id === input.hostelId);
  if (!hostel) throw new DomainError("UNKNOWN_HOSTEL", "That hostel does not exist.");
  if (input.floor > hostel.floors) throw new DomainError("INVALID_FLOOR", `${hostel.name} has ${hostel.floors} floors.`);
  if (!campusSeed.drop_points.some((d) => d.id === input.dropPointId && d.hostel_id === input.hostelId)) {
    throw new DomainError("INVALID_DROP_POINT", "That drop point does not belong to this hostel.");
  }
  const { now = new Date(), cutoffMinutes = 30 } = options;
  const id = crypto.randomUUID();
  db.insert(wingPools)
    .values({ id, ...input, cutoffAt: new Date(now.getTime() + cutoffMinutes * 60_000).toISOString(), idempotencyKey: crypto.randomUUID() })
    .run();
  return id;
}

function requirePool(db: Db, poolId: string): Pool {
  const pool = db.select().from(wingPools).where(eq(wingPools.id, poolId)).get();
  if (!pool) throw new DomainError("POOL_NOT_FOUND", "That pool does not exist.", 404);
  return pool;
}

const setStatus = (db: Db, poolId: string, status: PoolStatus) => db.update(wingPools).set({ status }).where(eq(wingPools.id, poolId)).run();

function paidMembers(db: Db, poolId: string): Member[] {
  return db
    .select()
    .from(poolMembers)
    .where(and(eq(poolMembers.poolId, poolId), eq(poolMembers.paymentStatus, "PAID_LOCKED")))
    .orderBy(asc(poolMembers.joinedAt))
    .all();
}

function addEntry(db: Db, entry: Omit<typeof ledgerEntries.$inferInsert, "id">): void {
  db.insert(ledgerEntries).values({ id: crypto.randomUUID(), ...entry }).run();
}

export interface Balance {
  heldPaise: number;
  settledPaise: number;
  refundedPaise: number;
}

/** Balances always come from the ledger; they are never stored anywhere else. */
export function memberBalance(db: Db, poolId: string, studentId: string): Balance {
  const entries = db.select().from(ledgerEntries).where(and(eq(ledgerEntries.poolId, poolId), eq(ledgerEntries.studentId, studentId))).all();
  const total = (type: "HOLD" | "SETTLE" | "REFUND") => entries.filter((e) => e.entryType === type).reduce((sum, e) => sum + e.amountPaise, 0);
  return { heldPaise: total("HOLD"), settledPaise: total("SETTLE"), refundedPaise: total("REFUND") };
}

/** Returns only what each member has not already been given back, so refunds can never exceed the hold. */
function refundEveryone(db: Db, poolId: string, reason: string, now: Date): void {
  for (const member of paidMembers(db, poolId)) {
    const { heldPaise, refundedPaise } = memberBalance(db, poolId, member.studentId);
    const amountPaise = heldPaise - refundedPaise;
    if (amountPaise > 0) addEntry(db, { poolId, studentId: member.studentId, entryType: "REFUND", amountPaise, reason, createdAt: now.toISOString() });
    db.update(poolMembers).set({ paymentStatus: "REFUNDED" }).where(eq(poolMembers.id, member.id)).run();
  }
}

const evictUnpaid = (db: Db, poolId: string) =>
  db.update(poolMembers).set({ paymentStatus: "EVICTED" }).where(and(eq(poolMembers.poolId, poolId), eq(poolMembers.paymentStatus, "UNPAID"))).run();

/** Runs work atomically. Inside an existing transaction this becomes a savepoint. */
const atomic = <T>(db: Db, work: (tx: Db) => T): T => db.transaction((tx) => work(tx as unknown as Db));

/**
 * Closes pools past their cutoff. Enough paid members: wait for a human to
 * dispatch. Too few: cancel and refund in full. Never dispatches by itself.
 */
export function evaluateCutoffs(db: Db, now = new Date()): string[] {
  return atomic(db, (tx) => {
    const due = tx.select().from(wingPools).where(and(eq(wingPools.status, "OPEN"), lte(wingPools.cutoffAt, now.toISOString()))).all();
    for (const pool of due) {
      if (paidMembers(tx, pool.id).length >= pool.minMembers) {
        setStatus(tx, pool.id, "AWAITING_DISPATCH");
      } else {
        refundEveryone(tx, pool.id, "CUTOFF_MIN_MEMBERS_NOT_MET", now);
        evictUnpaid(tx, pool.id);
        setStatus(tx, pool.id, "CANCELLED_REFUNDED");
      }
    }
    return due.map((pool) => pool.id);
  });
}

/** Checks that a student could join now, without changing anything. */
export function assertCanJoin(db: Db, poolId: string, studentId: string, now = new Date()): { pool: Pool; student: typeof students.$inferSelect } {
  const pool = requirePool(db, poolId);
  if (pool.status !== "OPEN" || pool.cutoffAt <= now.toISOString()) throw new DomainError("POOL_CLOSED", "This pool is no longer accepting people.", 409);
  const student = db.select().from(students).where(eq(students.id, studentId)).get();
  if (!student) throw new DomainError("UNKNOWN_STUDENT", "That student does not exist.", 404);
  if (student.hostelId !== pool.hostelId) throw new DomainError("WRONG_HOSTEL", "Only residents of this hostel can join this pool.", 403);
  const paid = paidMembers(db, poolId);
  if (paid.some((m) => m.studentId === studentId)) throw new DomainError("ALREADY_PAID", `${student.name} has already paid into this pool.`, 409);
  if (paid.length >= pool.maxMembers) throw new DomainError("POOL_FULL", "This pool is full.", 409);
  return { pool, student };
}

/** Only people with money in the pool may dispatch it or collect from the locker. */
export function assertPaidMember(db: Db, poolId: string, studentId: string): void {
  requirePool(db, poolId);
  if (!paidMembers(db, poolId).some((m) => m.studentId === studentId)) throw new DomainError("NOT_A_MEMBER", "Pay into this pool first.", 403);
}

/** The cap covers the final bill, so cart charges count too. The real cart is checked again at dispatch. */
export function assertFitsCap(db: Db, pool: Pool, extraPaise: number, cartFee: CartFee = getCartFee()): void {
  const basket = paidMembers(db, pool.id).reduce((sum, m) => sum + m.itemsSubtotalPaise, 0);
  if (basket + extraPaise + (pool.liveSwiggyFeePaise ?? cartFee.feePaise) > pool.maxBasketPaise) {
    throw new DomainError("POOL_CAP_REACHED", "This would take the final bill over the ₹1000 limit. Open a second pool instead.", 409);
  }
}

function totalOf(items: readonly PoolItem[]): number {
  const total = items.reduce((sum, item) => sum + item.subtotalPaise, 0);
  if (!items.length || !Number.isSafeInteger(total) || total <= 0) throw new DomainError("EMPTY_BASKET", "Add at least one item.");
  return total;
}

/** Holds the item money plus the worst-case Rs 49 fee. Items must already be priced by the server. */
export function payAndLock(
  db: Db,
  input: { poolId: string; studentId: string; items: PoolItem[]; reason?: string; now?: Date; cartFee?: CartFee },
): void {
  const { poolId, studentId, items, now = new Date(), cartFee } = input;
  const itemsPaise = totalOf(items);
  atomic(db, (tx) => {
    const { pool } = assertCanJoin(tx, poolId, studentId, now);
    assertFitsCap(tx, pool, itemsPaise, cartFee);
    const member = { items, itemsSubtotalPaise: itemsPaise, paymentStatus: "PAID_LOCKED" as const, joinedAt: now.toISOString() };
    tx.insert(poolMembers)
      .values({ id: crypto.randomUUID(), poolId, studentId, ...member })
      .onConflictDoUpdate({ target: [poolMembers.poolId, poolMembers.studentId], set: member })
      .run();
    addEntry(tx, {
      poolId, studentId, entryType: "HOLD", amountPaise: itemsPaise + WORST_CASE_FEE_PAISE,
      reason: input.reason ?? "SIMULATED_PAY_AND_LOCK", createdAt: now.toISOString(),
    });
  });
}

/** More dishes for someone who has already paid. Only the dishes are held: their fee was held when they joined. */
export function addDishes(db: Db, input: { poolId: string; studentId: string; items: PoolItem[]; now?: Date; cartFee?: CartFee }): void {
  const { poolId, studentId, items, now = new Date(), cartFee } = input;
  const addedPaise = totalOf(items);
  atomic(db, (tx) => {
    const pool = requirePool(tx, poolId);
    if (pool.status !== "OPEN" || pool.cutoffAt <= now.toISOString()) throw new DomainError("POOL_CLOSED", "This pool is closed, so its dishes can't change.", 409);
    const member = paidMembers(tx, poolId).find((m) => m.studentId === studentId);
    if (!member) throw new DomainError("NOT_A_MEMBER", "Pay into this pool first.", 403);
    assertFitsCap(tx, pool, addedPaise, cartFee);
    const merged = member.items.map((i) => ({ ...i }));
    for (const item of items) {
      const same = merged.find((m) => m.skuId === item.skuId && m.unitPricePaise === item.unitPricePaise);
      if (same) {
        same.qty += item.qty;
        same.subtotalPaise += item.subtotalPaise;
      } else merged.push({ ...item });
    }
    tx.update(poolMembers).set({ items: merged, itemsSubtotalPaise: member.itemsSubtotalPaise + addedPaise }).where(eq(poolMembers.id, member.id)).run();
    addEntry(tx, { poolId, studentId, entryType: "HOLD", amountPaise: addedPaise, reason: "SIMULATED_ADD_DISHES", createdAt: now.toISOString() });
  });
}

export type DispatchStart = { kind: "READY"; pool: Pool; members: Member[] } | { kind: "ALREADY_DISPATCHED" } | { kind: "CANCELLED" };

/** Stops new joins before the bill is checked, so the basket cannot change underneath it. */
export function beginDispatch(db: Db, poolId: string, now = new Date()): DispatchStart {
  return atomic(db, (tx) => {
    const pool = requirePool(tx, poolId);
    if (pool.status === "DISPATCHED" || pool.status === "AT_LOCKER") return { kind: "ALREADY_DISPATCHED" };
    if (pool.status !== "OPEN" && pool.status !== "AWAITING_DISPATCH") {
      throw new DomainError("POOL_NOT_DISPATCHABLE", `This pool cannot be dispatched while it is ${pool.status}.`, 409);
    }
    const members = paidMembers(tx, poolId);
    evictUnpaid(tx, poolId);
    if (members.length < pool.minMembers) {
      refundEveryone(tx, poolId, "DISPATCH_MIN_MEMBERS_NOT_MET", now);
      setStatus(tx, poolId, "CANCELLED_REFUNDED");
      return { kind: "CANCELLED" };
    }
    setStatus(tx, poolId, "AWAITING_DISPATCH");
    return { kind: "READY", pool, members };
  });
}

/** The bill check failed before any money was settled, so allow changes again if there is still time. */
export function abandonDispatch(db: Db, poolId: string, now = new Date()): void {
  const pool = requirePool(db, poolId);
  if (pool.status === "AWAITING_DISPATCH" && pool.cutoffAt > now.toISOString()) setStatus(db, poolId, "OPEN");
}

/** Settles every member exactly once. The status check makes a second settlement impossible. */
export function lockAndSettle(db: Db, poolId: string, liveFeePaise: number | null, now = new Date()): void {
  atomic(db, (tx) => {
    if (requirePool(tx, poolId).status !== "AWAITING_DISPATCH") throw new DomainError("POOL_NOT_DISPATCHABLE", "This pool is already being dispatched.", 409);
    const members = paidMembers(tx, poolId);
    for (const { studentId, itemsSubtotalPaise } of members) {
      const { settlePaise, refundPaise } = settleMember(itemsSubtotalPaise, members.length);
      const entry = { poolId, studentId, createdAt: now.toISOString() };
      addEntry(tx, { ...entry, entryType: "SETTLE", amountPaise: settlePaise, reason: "ITEMS_AND_FINAL_FEE" });
      if (refundPaise > 0) addEntry(tx, { ...entry, entryType: "REFUND", amountPaise: refundPaise, reason: "DENSITY_REFUND" });
    }
    tx.update(wingPools).set({ status: "LOCKED", liveSwiggyFeePaise: liveFeePaise }).where(eq(wingPools.id, poolId)).run();
  });
}

export function markDispatched(db: Db, poolId: string, orderId: string): void {
  db.update(wingPools).set({ status: "DISPATCHED", swiggyOrderId: orderId }).where(and(eq(wingPools.id, poolId), eq(wingPools.status, "LOCKED"))).run();
}

export const markDispatchFailed = (db: Db, poolId: string): void => void setStatus(db, poolId, "DISPATCH_FAILED");

export function refundFailedDispatch(db: Db, poolId: string, now = new Date()): void {
  atomic(db, (tx) => {
    if (requirePool(tx, poolId).status !== "DISPATCH_FAILED") throw new DomainError("NOT_FAILED", "Only failed dispatches can be refunded.", 409);
    refundEveryone(tx, poolId, "DISPATCH_FAILED", now);
    setStatus(tx, poolId, "REFUNDED");
  });
}

/** Simulated locker arrival, started by a person in the UI. */
export function arriveAtLocker(db: Db, poolId: string): void {
  if (requirePool(db, poolId).status !== "DISPATCHED") throw new DomainError("NOT_DISPATCHED", "This order is not on its way yet.", 409);
  db.update(wingPools)
    .set({ status: "AT_LOCKER", lockerPin: String(randomInt(0, 10_000)).padStart(4, "0") })
    .where(eq(wingPools.id, poolId))
    .run();
}

/** Active pools by default; asking for one pool returns it whatever its status. */
export function listPools(db: Db, viewerId: string, filter: { hostelId?: string; poolId?: string } = {}, cartFee: CartFee = getCartFee()) {
  const pools = db
    .select()
    .from(wingPools)
    .where(
      filter.poolId
        ? eq(wingPools.id, filter.poolId)
        : and(inArray(wingPools.status, ACTIVE), filter.hostelId ? eq(wingPools.hostelId, filter.hostelId) : undefined),
    )
    .orderBy(asc(wingPools.cutoffAt))
    .all();
  if (!pools.length) return [];
  const members = db
    .select({ member: poolMembers, name: students.name, floor: students.floor })
    .from(poolMembers)
    .innerJoin(students, eq(students.id, poolMembers.studentId))
    .where(inArray(poolMembers.poolId, pools.map((p) => p.id)))
    .orderBy(asc(poolMembers.joinedAt))
    .all();

  return pools.map(({ idempotencyKey: _private, lockerPin, ...pool }) => {
    const mine = members.filter((m) => m.member.poolId === pool.id);
    const paid = mine.filter((m) => m.member.paymentStatus === "PAID_LOCKED");
    const isMember = mine.some((m) => m.member.studentId === viewerId);
    const projectedFeePaise = getPerHeadFeePaise(paid.length);
    const basketTotalPaise = paid.reduce((sum, m) => sum + m.member.itemsSubtotalPaise, 0);
    const fee: CartFee = pool.liveSwiggyFeePaise === null ? cartFee : { feePaise: pool.liveSwiggyFeePaise, source: "LIVE" };
    return {
      ...pool,
      lockerPin: isMember ? lockerPin : null,
      members: mine.map(({ member, name, floor }) => ({
        studentId: member.studentId, name, floor, items: member.items, itemsSubtotalPaise: member.itemsSubtotalPaise,
        paymentStatus: member.paymentStatus, joinedAt: member.joinedAt,
        /** Everyone except the person using the app is a simulated co-orderer. */
        simulated: member.studentId !== viewerId,
      })),
      paidCount: paid.length,
      basketTotalPaise,
      projectedFeePaise,
      projectedRefundPaise: WORST_CASE_FEE_PAISE - projectedFeePaise,
      /** Swiggy's own cart charges split between members, shown beside our policy tier. */
      cartFee: { ...fee, perHeadPaise: splitCartFee(fee.feePaise, paid.length) },
      /** Swiggy's real charges per head beside the Campus price, with the gap labelled as a modeled subsidy. */
      feeComparison: compareFees(fee, paid.length),
      /** Itemized split: dishes, pool fee and total for each person. */
      split: splitPool(paid.map(({ member }) => ({ studentId: member.studentId, foodPaise: member.itemsSubtotalPaise })), fee.feePaise),
      estimatedPayablePaise: basketTotalPaise + (paid.length ? fee.feePaise : 0),
      myLedger: isMember ? memberBalance(db, pool.id, viewerId) : null,
    };
  });
}
