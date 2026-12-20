import type { Scenario } from "../db/schema";
import type { CalendarSource } from "../domain/campus-calendar";
import type { messRadar, todaysMesses } from "../domain/mess-menu";
import type { listPools } from "../domain/pool-engine";
import type { CampusEvent } from "../mcp/event-bus";
import type { McpServer } from "../mcp/servers";

export type { ConciergePick, ConciergeReply, PoolSuggestion } from "../agent/concierge";
export type { AuthReason, CampusEvent } from "../mcp/event-bus";
export type { DineoutPlan, DineoutVenue } from "../domain/dineout-plan";
export type { IngestResult } from "../domain/timetable";
export type { MapVenue } from "../domain/venue-info";
export type { Scenario };

export type PoolView = ReturnType<typeof listPools>[number];
export type WireCall = Extract<CampusEvent, { type: "mcp.call" }>;

export interface CampusView {
  context: {
    campusName: string;
    scenario: Scenario;
    activeCalendarEvent: { name: string; startsAt: string } | null;
    /** Quizzes and exams still to come, soonest first. */
    calendar: { source: CalendarSource; events: { name: string; date: string; startsAt: string }[] };
    messes: ReturnType<typeof todaysMesses>;
    messRadar: ReturnType<typeof messRadar>;
    hostels: { id: string; name: string; floors: number; drop_point_id: string }[];
    lockers: { id: string; name: string; near: string }[];
  };
  student: {
    id: string; name: string; hostelId: string; floor: number; budgetDefaultPaise: number; dietaryPref: string; equipment: string;
    schedule: { classes?: { label: string }[] } | null;
  };
  orderMates: {
    id: string; name: string; hostelId: string; floor: number; sharedOrdersCount: number; lastOrderedTogether: string;
    usualCravingTag: string; canJoinYourPools: boolean;
  }[];
}

export interface StatusView {
  servers: Record<McpServer, { connected: boolean; toolCount: number }>;
  mode: "LIVE" | "HYBRID_FALLBACK";
  replayOnly: boolean;
  realOrders: boolean;
  rateLimitedUntil: string | null;
}
