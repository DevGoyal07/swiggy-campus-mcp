import { sql } from "drizzle-orm";
import type { IngestedCalendar } from "../domain/timetable";
import type { MessMenuSeed } from "../domain/mess-menu";
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Timestamps are UTC ISO-8601 strings. All money is integer paise. */

export const POOL_STATUSES = [
  "OPEN", "AWAITING_DISPATCH", "LOCKED", "DISPATCHED", "AT_LOCKER", "DISPATCH_FAILED", "REFUNDED", "CANCELLED_REFUNDED",
] as const;
export const VERTICALS = ["FOOD", "INSTAMART"] as const;
export const SCENARIOS = ["POST_LAB_LUNCH", "QUIZ_NIGHT", "DINEOUT_PLAN"] as const;

export type PoolStatus = (typeof POOL_STATUSES)[number];
export type Scenario = (typeof SCENARIOS)[number];

export interface PoolItem {
  skuId: string;
  /** Instamart only: its cart needs this as well as the SKU. */
  spinId?: string;
  name: string;
  qty: number;
  unitPricePaise: number;
  subtotalPaise: number;
}

export const students = sqliteTable("students", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  hostelId: text("hostel_id").notNull(),
  floor: integer("floor").notNull(),
  budgetDefaultPaise: integer("budget_default_paise").notNull().default(12000),
  dietaryPref: text("dietary_pref", { enum: ["VEG", "NON_VEG", "EGGETARIAN"] }).notNull(),
  equipment: text("equipment", { enum: ["NONE", "ELECTRIC_KETTLE"] }).notNull().default("NONE"),
  schedule: text("schedule_json", { mode: "json" }).$type<unknown>().notNull(),
  /** Quiz and exam dates from the simulated timetable upload. Null until then. */
  ingestedCalendar: text("ingested_calendar_json", { mode: "json" }).$type<IngestedCalendar>(),
});

export const orderMatesGraph = sqliteTable("order_mates_graph", {
  id: text("id").primaryKey(),
  studentId: text("student_id").notNull().references(() => students.id),
  mateId: text("mate_id").notNull().references(() => students.id),
  sharedOrdersCount: integer("shared_orders_count").notNull(),
  lastOrderedTogether: text("last_ordered_together").notNull(),
  usualCravingTag: text("usual_craving_tag").notNull(),
});

export const wingPools = sqliteTable(
  "wing_pools",
  {
    id: text("id").primaryKey(),
    vertical: text("vertical", { enum: VERTICALS }).notNull(),
    hostelId: text("hostel_id").notNull(),
    /** Display default only: anyone in the same hostel may join. */
    floor: integer("floor").notNull(),
    dropPointId: text("drop_point_id").notNull(),
    merchantId: text("merchant_id").notNull(),
    merchantName: text("merchant_name").notNull(),
    windowLabel: text("window_label").notNull(),
    cutoffAt: text("cutoff_at").notNull(),
    minMembers: integer("min_members").notNull().default(2),
    maxMembers: integer("max_members").notNull().default(8),
    /** Cap on the final payable amount, including fees and taxes. */
    maxBasketPaise: integer("max_basket_paise").notNull().default(100000),
    status: text("status", { enum: POOL_STATUSES }).notNull().default("OPEN"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    swiggyOrderId: text("swiggy_order_id"),
    liveSwiggyFeePaise: integer("live_swiggy_fee_paise"),
    lockerPin: text("locker_pin"),
  },
  (t) => [index("wing_pools_hostel_status_idx").on(t.hostelId, t.status)],
);

export const poolMembers = sqliteTable(
  "pool_members",
  {
    id: text("id").primaryKey(),
    poolId: text("pool_id").notNull().references(() => wingPools.id),
    studentId: text("student_id").notNull().references(() => students.id),
    items: text("items_json", { mode: "json" }).$type<PoolItem[]>().notNull(),
    itemsSubtotalPaise: integer("items_subtotal_paise").notNull(),
    paymentStatus: text("payment_status", { enum: ["UNPAID", "PAID_LOCKED", "EVICTED", "REFUNDED"] }).notNull().default("UNPAID"),
    joinedAt: text("joined_at").notNull(),
  },
  (t) => [uniqueIndex("pool_members_pool_student_idx").on(t.poolId, t.studentId)],
);

/** Append-only: triggers in db/index.ts reject UPDATE and DELETE. */
export const ledgerEntries = sqliteTable(
  "ledger_entries",
  {
    id: text("id").primaryKey(),
    poolId: text("pool_id").notNull().references(() => wingPools.id),
    studentId: text("student_id").notNull().references(() => students.id),
    entryType: text("entry_type", { enum: ["HOLD", "SETTLE", "REFUND"] }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    reason: text("reason").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("ledger_pool_student_idx").on(t.poolId, t.studentId),
    check("ledger_amount_is_paise", sql`typeof(${t.amountPaise}) = 'integer' AND ${t.amountPaise} >= 0`),
  ],
);

export const campusContext = sqliteTable("campus_context", {
  id: text("id").primaryKey(),
  campusName: text("campus_name").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  activeDay: text("active_day").notNull(),
  messMenu: text("mess_menu_json", { mode: "json" }).$type<MessMenuSeed>().notNull(),
  /** No longer used: calendarFor() picks the event from the student's or the campus calendar. */
  activeCalendarEvent: text("active_calendar_event", { mode: "json" }).$type<unknown>(),
  activeScenario: text("active_scenario", { enum: SCENARIOS }).notNull(),
});

export const chatMessages = sqliteTable(
  "chat_messages",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id").notNull().references(() => students.id),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content_json", { mode: "json" }).$type<unknown>().notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("chat_student_created_idx").on(t.studentId, t.createdAt)],
);

export const mcpToolCatalog = sqliteTable("mcp_tool_catalog", {
  id: text("id").primaryKey(),
  server: text("server").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  inputSchema: text("input_schema_json", { mode: "json" }).$type<unknown>().notNull(),
  isLlmAllowed: integer("is_llm_allowed", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at").notNull(),
});

export const mcpOauthClients = sqliteTable("mcp_oauth_clients", {
  server: text("server").primaryKey(),
  clientId: text("client_id").notNull(),
  authorizationEndpoint: text("authorization_endpoint").notNull(),
  tokenEndpoint: text("token_endpoint").notNull(),
  createdAt: text("created_at").notNull(),
});

export const oauthStates = sqliteTable("oauth_states", {
  state: text("state").primaryKey(),
  server: text("server").notNull(),
  codeVerifier: text("code_verifier").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const mcpSessions = sqliteTable("mcp_sessions", {
  server: text("server").primaryKey(),
  accessTokenEnc: text("access_token_enc").notNull(),
  refreshTokenEnc: text("refresh_token_enc"),
  expiresAt: text("expires_at").notNull(),
});

export const mcpTelemetryLogs = sqliteTable(
  "mcp_telemetry_logs",
  {
    id: text("id").primaryKey(),
    timestamp: text("timestamp").notNull(),
    server: text("server").notNull(),
    toolName: text("tool_name").notNull(),
    argsRedacted: text("args_redacted_json", { mode: "json" }).$type<unknown>(),
    responseRedacted: text("response_redacted_json", { mode: "json" }).$type<unknown>(),
    latencyMs: integer("latency_ms").notNull(),
    status: text("status", { enum: ["OK", "ERROR", "REPLAYED"] }).notNull(),
  },
  (t) => [index("telemetry_timestamp_idx").on(t.timestamp)],
);
