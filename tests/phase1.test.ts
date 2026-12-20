import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import campusSeed from "../data/seed/campus-context.json";
import { openDatabase } from "../src/lib/db";
import { ledgerEntries, poolMembers, students, wingPools } from "../src/lib/db/schema";
import { seed } from "../src/lib/db/seed";
import { resolveCalendar, resolveEvent } from "../src/lib/domain/campus-calendar";
import { createPool, evaluateCutoffs, listPools } from "../src/lib/domain/pool-engine";

let handle: ReturnType<typeof openDatabase>;
beforeEach(() => void (handle = openDatabase(":memory:")));
afterEach(() => void handle.sqlite.close());

const later = () => new Date(Date.now() + 2 * 3_600_000);

function payIn(poolId: string, studentId: string, itemsPaise: number) {
  handle.db.insert(poolMembers).values({
    id: crypto.randomUUID(), poolId, studentId, items: [], itemsSubtotalPaise: itemsPaise, paymentStatus: "PAID_LOCKED", joinedAt: new Date().toISOString(),
  }).run();
  handle.db.insert(ledgerEntries).values({
    id: crypto.randomUUID(), poolId, studentId, entryType: "HOLD", amountPaise: itemsPaise + 4900, reason: "TEST", createdAt: new Date().toISOString(),
  }).run();
}

describe("database", () => {
  it("creates exactly the 12 specified tables", () => {
    const names = handle.sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_\\_%' ESCAPE '\\' ORDER BY name")
      .pluck().all();
    expect(names).toEqual([
      "campus_context", "chat_messages", "ledger_entries", "mcp_oauth_clients", "mcp_sessions", "mcp_telemetry_logs",
      "mcp_tool_catalog", "oauth_states", "order_mates_graph", "pool_members", "students", "wing_pools",
    ]);
  });

  it("seeds one Jamuna floor 2 pool with a real recorded item, and stays idempotent", () => {
    seed(handle.db);
    expect(handle.db.select().from(students).all()).toHaveLength(8);
    const pools = listPools(handle.db, "stu_arjun", { hostelId: "jamuna" });
    expect(pools).toHaveLength(1);
    expect(pools[0]).toMatchObject({ floor: 2, status: "OPEN", merchantName: "Zaitoon", paidCount: 1, projectedFeePaise: 4900 });
    expect(pools[0]!.members[0]).toMatchObject({ studentId: "stu_divyansh", simulated: true });
    expect(pools[0]!.basketTotalPaise).toBeGreaterThan(0);
    expect(pools[0]).not.toHaveProperty("idempotencyKey");
  });

  it("rejects ledger edits, deletes and fractional paise", () => {
    expect(() => handle.sqlite.exec("UPDATE ledger_entries SET amount_paise = 1")).toThrow(/append-only/);
    expect(() => handle.sqlite.exec("DELETE FROM ledger_entries")).toThrow(/append-only/);
    const poolId = handle.db.select().from(wingPools).get()!.id;
    expect(() => handle.db.insert(ledgerEntries).values({
      id: "x", poolId, studentId: "stu_arjun", entryType: "HOLD", amountPaise: 10.5, reason: "TEST", createdAt: "",
    }).run()).toThrow();
  });
});

describe("cutoff", () => {
  const newPool = () => createPool(handle.db, {
    vertical: "FOOD", hostelId: "jamuna", floor: 2, dropPointId: "dp_jamuna_gate", merchantId: "1", merchantName: "Test", windowLabel: "Test",
  });
  const statusOf = (id: string) => handle.db.select().from(wingPools).where(eq(wingPools.id, id)).get()!.status;

  it("cancels with a full refund when fewer than two members paid, and refunds once", () => {
    const id = newPool();
    payIn(id, "stu_arjun", 10000);
    evaluateCutoffs(handle.db, later());
    evaluateCutoffs(handle.db, later());
    expect(statusOf(id)).toBe("CANCELLED_REFUNDED");
    const refunds = handle.db.select().from(ledgerEntries).where(eq(ledgerEntries.poolId, id)).all().filter((e) => e.entryType === "REFUND");
    expect(refunds.map((e) => e.amountPaise)).toEqual([14900]);
  });

  it("waits for a human when two or more members paid", () => {
    const id = newPool();
    payIn(id, "stu_arjun", 10000);
    payIn(id, "stu_rahul", 9000);
    evaluateCutoffs(handle.db, later());
    expect(statusOf(id)).toBe("AWAITING_DISPATCH");
  });

  it("leaves pools open before the cutoff", () => {
    const id = newPool();
    evaluateCutoffs(handle.db);
    expect(statusOf(id)).toBe("OPEN");
  });

  it("rejects a drop point from another hostel", () => {
    expect(() => createPool(handle.db, {
      vertical: "FOOD", hostelId: "jamuna", floor: 2, dropPointId: "dp_ganga_gate", merchantId: "1", merchantName: "Test", windowLabel: "Test",
    })).toThrow(/drop point/);
  });
});

describe("relative calendar", () => {
  const quiz = campusSeed.active_calendar_event;
  it("uses today before the start time and tomorrow after it, in IST", () => {
    expect(resolveEvent(quiz, new Date("2027-02-10T10:00:00+05:30"))).toMatchObject({ date: "2027-02-10", startsAt: "2027-02-10T13:30:00.000Z" });
    expect(resolveEvent(quiz, new Date("2027-02-10T20:00:00+05:30"))).toMatchObject({ date: "2027-02-11", startsAt: "2027-02-11T13:30:00.000Z" });
  });
  it("keeps the calendar entry in step with the rolled event", () => {
    const entries = resolveCalendar(campusSeed.academic_calendar, quiz, new Date("2027-02-10T20:00:00+05:30"));
    expect(entries[0]).toMatchObject({ name: quiz.name, date: "2027-02-11" });
    expect(entries[1]!.date).toBe("2027-02-14");
  });
});
