import { and, eq, inArray } from "drizzle-orm";
import campusSeed from "../../../data/seed/campus-context.json";
import studentSeed from "../../../data/seed/students-graph.json";
import { istDate } from "../domain/campus-calendar";
import { getItemCatalog } from "../domain/item-catalog";
import { createPool, evaluateCutoffs, payAndLock } from "../domain/pool-engine";
import type { Db } from "./index";
import { campusContext, orderMatesGraph, students, wingPools } from "./schema";

const DEMO = { hostelId: "jamuna", floor: 2, merchantId: "39754", merchantName: "Zaitoon", memberId: "stu_divyansh" };

/** Keeps one open Jamuna pool available; expired ones are closed, never reused. */
function ensureDemoPool(db: Db, now: Date): void {
  evaluateCutoffs(db, now);
  const current = db
    .select({ id: wingPools.id })
    .from(wingPools)
    .where(and(eq(wingPools.hostelId, DEMO.hostelId), inArray(wingPools.status, ["OPEN", "AWAITING_DISPATCH"])))
    .get();
  if (current) return;

  const poolId = createPool(
    db,
    {
      vertical: "FOOD", hostelId: DEMO.hostelId, floor: DEMO.floor, dropPointId: "dp_jamuna_gate",
      merchantId: DEMO.merchantId, merchantName: DEMO.merchantName, windowLabel: "Jamuna Floor 2 pool",
    },
    { now, cutoffMinutes: 60 },
  );
  // Uses a recorded Swiggy menu item, so the seeded basket has a real SKU and price.
  const member = db.select().from(students).where(eq(students.id, DEMO.memberId)).get();
  const item = member && getItemCatalog().suggestFor(member, "FOOD", DEMO.merchantId);
  if (member && item) payAndLock(db, { poolId, studentId: member.id, items: [item], reason: "SIMULATED_SEED_JOIN", now });
}

/** Safe to run on every start: updates reference data, keeps runtime state. */
export function seed(db: Db, now = new Date()): void {
  db.transaction((tx) => {
    for (const { schedule_json, ...s } of studentSeed.students) {
      const row = {
        id: s.id, name: s.name, hostelId: s.hostel_id, floor: s.floor, budgetDefaultPaise: s.budget_default_paise,
        dietaryPref: s.dietary_pref as "VEG" | "NON_VEG" | "EGGETARIAN", equipment: s.equipment as "NONE" | "ELECTRIC_KETTLE", schedule: schedule_json,
      };
      tx.insert(students).values(row).onConflictDoUpdate({ target: students.id, set: row }).run();
    }
    for (const e of studentSeed.order_mates_graph) {
      const row = {
        id: e.id, studentId: e.student_id, mateId: e.mate_id, sharedOrdersCount: e.shared_orders_count,
        lastOrderedTogether: e.last_ordered_together, usualCravingTag: e.usual_craving_tag,
      };
      tx.insert(orderMatesGraph).values(row).onConflictDoUpdate({ target: orderMatesGraph.id, set: row }).run();
    }
    const reference = {
      campusName: campusSeed.campus_name, lat: campusSeed.lat, lng: campusSeed.lng, activeDay: istDate(now), messMenu: campusSeed.mess_menu_json,
    };
    tx.insert(campusContext)
      .values({ id: campusSeed.id, ...reference, activeScenario: "QUIZ_NIGHT" })
      .onConflictDoUpdate({ target: campusContext.id, set: reference })
      .run();
    ensureDemoPool(tx as unknown as Db, now);
  });
}
