import { z } from "zod";
import type { Db } from "../db/index";
import { chatMessages, type Scenario } from "../db/schema";
import { resolveContext, type CampusSituation } from "../domain/context-resolver";
import { getPerHeadFeePaise } from "../domain/density-pricing";
import { extractItems, suitsDiet, type CatalogItem, type Vertical } from "../domain/item-catalog";
import { findCampusAddressId } from "../mcp/campus-address";
import type { McpManager, ToolCallResult } from "../mcp/client-manager";
import type { McpServer } from "../mcp/servers";
import { assertLlmAllowed } from "../mcp/tool-adapter";
import { redact } from "../security/redactor";
import { keepRelevant, routeMessage, type Route } from "./router";

const MAX_RESTAURANTS = 3;
const MAX_CANDIDATES = 12;
const MAX_PICKS = 3;
const INSTAMART = { id: "instamart", name: "Instamart" };

/** The only fields the AI ever sees. */
export interface RankingItem {
  skuId: string;
  name: string;
  pricePaise: number;
  isVeg: boolean;
  rating?: number;
  etaMins?: number;
}
export interface RankingRequest {
  message: string;
  situation: string;
  groups: { vertical: Vertical; items: RankingItem[] }[];
}
/** Returns unvalidated output; the concierge checks it. */
export interface Ranker {
  rank(request: RankingRequest): Promise<unknown>;
}

export const RankingSchema = z.object({
  picks: z.array(z.object({ skuId: z.string().min(1).max(64), reason: z.string().trim().min(1).max(240) })).max(12),
});

interface Candidate extends CatalogItem {
  merchantName: string;
  rating?: number;
  etaMins?: number;
  feePaise: number;
  totalPaise: number;
  openPoolId: string | null;
}
export interface ConciergePick {
  skuId: string;
  name: string;
  pricePaise: number;
  projectedFeePaise: number;
  totalPaise: number;
  isVeg: boolean;
  merchantId: string;
  merchantName: string;
  rating: number | null;
  etaMins: number | null;
  /** Join this pool, or start one for the merchant when null. */
  openPoolId: string | null;
  reason: string;
}
export interface PoolSuggestion {
  vertical: Vertical;
  /** One pool is always one merchant, taken from the top pick. */
  pool: { merchantId: string; merchantName: string; openPoolId: string | null } | null;
  picks: ConciergePick[];
  replayed: boolean;
  note: string | null;
}
export interface ConciergeReply {
  reply: string;
  suggestions: PoolSuggestion[];
  rankedBy: "GEMINI" | "CODE";
  /** IDs the AI returned that were not in the retrieved set. */
  droppedPicks: number;
  budgetPaise: number;
}

type Json = Record<string, unknown>;
const rupees = (paise: number) => `₹${paise % 100 ? (paise / 100).toFixed(2) : paise / 100}`;
const numberOr = (value: unknown): number | undefined => {
  const n = Number(value);
  return value !== null && value !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
};
/** Menu text is written by strangers: no markup, control characters or essays. */
const cleanName = (name: string) => {
  const clean = name.replace(/[<>\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();
  return clean.length <= 80 ? clean : `${clean.slice(0, 79).replace(/[\s,|-]+\S*$/, "")}…`; // Never ends mid-word.
};

/** Needs boiling water, so it is no use to someone without a kettle. */
const needsKettle = (item: CatalogItem) => item.vertical === "INSTAMART" && /noodle|ramen|pasta|macaroni|\bsoup\b|\boats\b|instant coffee|tea bags?/i.test(item.name);

interface Limits {
  diet: "VEG" | "NON_VEG" | "EGGETARIAN";
  hasKettle: boolean;
  budgetPaise: number;
}

class Finder {
  replayed = false;
  failed = false;
  constructor(private readonly mcp: Pick<McpManager, "callTool" | "mode">, private readonly ctx: CampusSituation, private readonly limits: Limits) {}

  private async call(server: McpServer, tool: string, args: Json, replay = false): Promise<ToolCallResult> {
    assertLlmAllowed(server, tool); // The concierge never reaches beyond discovery tools.
    const result = await this.mcp.callTool(server, tool, args, { replay });
    if (result.status === "REPLAYED") this.replayed = true;
    if (!result.ok) this.failed = true;
    return result;
  }

  private withPool(item: CatalogItem, merchantName: string, rating?: number, etaMins?: number): Candidate {
    const pool = this.ctx.openPools.find((p) => p.vertical === item.vertical && (item.vertical === "INSTAMART" || p.merchantId === item.merchantId));
    // Joining adds one person. A new pool needs at least two, so it is priced for two.
    const feePaise = getPerHeadFeePaise(pool ? Math.max(2, pool.paidCount + 1) : 2);
    return { ...item, name: cleanName(item.name), merchantName, rating, etaMins, feePaise, totalPaise: item.pricePaise + feePaise, openPoolId: pool?.id ?? null };
  }

  async food(query: string): Promise<Candidate[]> {
    const found = await this.call("food", "search_restaurants", { query, ...this.ctx.location });
    const pooled = new Set(this.ctx.openPools.filter((p) => p.vertical === "FOOD").map((p) => p.merchantId));
    const restaurants = (((found.data as Json | null)?.restaurants ?? []) as Json[])
      .filter((r) => r.id && (r.availabilityStatus ?? "OPEN") === "OPEN")
      .sort((a, b) => Number(pooled.has(String(b.id))) - Number(pooled.has(String(a.id)))) // Stable: Swiggy's order otherwise.
      .slice(0, MAX_RESTAURANTS);
    const menus = await Promise.all(
      restaurants.map(async (r) => {
        const menu = await this.call("food", "search_menu", { query, restaurantIdOfAddedItem: String(r.id), ...this.ctx.location });
        const merchantName = cleanName(String(r.name ?? "").replace(/\s*\(Ad\)\s*$/, ""));
        return extractItems("food", "search_menu", menu.data)
          .filter((item) => item.merchantId === String(r.id))
          .map((item) => this.withPool(item, merchantName, numberOr(r.avgRating), numberOr(r.deliveryTimeMinutes)));
      }),
    );
    return menus.flat();
  }

  private addressId?: Promise<string | undefined>;
  async instamart(query: string): Promise<Candidate[]> {
    // Signed-in Instamart searches need a saved address. Without a campus one, use recordings.
    if (this.mcp.mode === "LIVE") {
      this.addressId ??= this.mcp.callTool("food", "get_addresses").then((r) => (r.ok ? findCampusAddressId(r.data) : undefined));
    }
    const addressId = await this.addressId;
    const found = await this.call("im", "search_products", addressId ? { query, addressId } : { query }, !addressId);
    return extractItems("im", "search_products", found.data).map((item) => this.withPool({ ...item, merchantId: INSTAMART.id }, INSTAMART.name));
  }

  /** Budget, diet and equipment rules. Arithmetic is never left to the AI. */
  split(items: Candidate[]): { fits: Candidate[]; allowed: Candidate[] } {
    const unique = [...new Map(items.map((i) => [i.skuId, i])).values()];
    const allowed = unique.filter((i) => i.inStock && !i.configurable && suitsDiet(i, this.limits.diet) && (this.limits.hasKettle || !needsKettle(i)));
    const fits = allowed
      .filter((i) => i.totalPaise <= this.limits.budgetPaise)
      .sort((a, b) => Number(Boolean(b.openPoolId)) - Number(Boolean(a.openPoolId)) || (b.rating ?? 0) - (a.rating ?? 0) || a.totalPaise - b.totalPaise || a.skuId.localeCompare(b.skuId))
      .slice(0, MAX_CANDIDATES);
    return { fits, allowed };
  }
}

interface Found {
  vertical: Vertical;
  candidates: Candidate[];
  replayed: boolean;
  note: string | null;
}

async function findFor(vertical: Vertical, searches: string[], mcp: Pick<McpManager, "callTool" | "mode">, ctx: CampusSituation, limits: Limits): Promise<Found> {
  const finder = new Finder(mcp, ctx, limits);
  let cheapest: Candidate | undefined;
  let sawItems = false;
  for (const query of searches) {
    const items = keepRelevant(vertical, query, vertical === "FOOD" ? await finder.food(query) : await finder.instamart(query));
    sawItems ||= items.length > 0;
    const { fits, allowed } = finder.split(items);
    if (fits.length) {
      const note = query === searches[0] ? null : `No ${searches[0]} fits your budget and needs, so here is ${query} instead.`;
      return { vertical, candidates: fits, replayed: finder.replayed, note };
    }
    for (const item of allowed) if (!cheapest || item.totalPaise < cheapest.totalPaise) cheapest = item;
  }
  const note = cheapest
    ? `Nothing fits ${rupees(limits.budgetPaise)}. The cheapest match is ${cheapest.name} at ${rupees(cheapest.totalPaise)} with the pool fee.`
    : sawItems
      ? limits.diet === "NON_VEG" ? "Nothing suitable is in stock." : "Swiggy does not confirm any of these items as suitable for your diet, so I left them out."
      : finder.failed ? "Swiggy results are unavailable right now. Please try again shortly." : "Swiggy has no matches for that.";
  return { vertical, candidates: [], replayed: finder.replayed, note };
}

function describe(ctx: CampusSituation): string {
  if (ctx.event) return `The student has ${ctx.event.type === "EXAM" ? "an exam" : "a quiz"} coming up.`;
  if (ctx.scenario === "POST_LAB_LUNCH") return ctx.messIsPoor ? "The student just finished a lab and the mess food is poor today." : "The student just finished a lab.";
  return "No special event.";
}

const defaultReason = (c: Candidate) => (c.openPoolId ? "Your hostel already has an open pool here." : "Fits your budget with the pool fee included.");

const toPick = (c: Candidate, reason: string): ConciergePick => ({
  skuId: c.skuId, name: c.name, pricePaise: c.pricePaise, projectedFeePaise: c.feePaise, totalPaise: c.totalPaise, isVeg: c.isVeg,
  merchantId: c.merchantId, merchantName: c.merchantName, rating: c.rating ?? null, etaMins: c.etaMins ?? null, openPoolId: c.openPoolId, reason,
});

export async function askConcierge(
  deps: { db: Db; mcp: Pick<McpManager, "callTool" | "mode">; ranker: Ranker | null },
  input: { studentId: string; message: string; scenarioOverride?: Scenario },
): Promise<ConciergeReply> {
  const { db, mcp, ranker } = deps;
  const ctx = resolveContext(db, input.studentId, input.scenarioOverride);
  // Quiz Night puts snacks first only while the calendar has a quiz or exam coming up.
  const scenario = ctx.scenario === "QUIZ_NIGHT" && !ctx.event ? "POST_LAB_LUNCH" : ctx.scenario;
  const route: Route = routeMessage(input.message, scenario, ctx.student.budgetDefaultPaise);
  const limits: Limits = {
    // A message can tighten the saved diet but never loosen it.
    diet: route.vegOnly ? "VEG" : ctx.student.dietaryPref,
    hasKettle: ctx.student.equipment === "ELECTRIC_KETTLE" && !route.noKettle,
    budgetPaise: route.budgetPaise,
  };
  const found = await Promise.all(
    (Object.entries(route.searches) as [Vertical, string[]][]).map(([vertical, searches]) => findFor(vertical, searches, mcp, ctx, limits)),
  );

  const retrieved = new Map(found.flatMap((f) => f.candidates).map((c) => [c.skuId, c]));
  const chosen = new Map<string, string>();
  let rankedBy: ConciergeReply["rankedBy"] = "CODE";
  let droppedPicks = 0;
  if (ranker && retrieved.size) {
    try {
      const raw = await ranker.rank({
        message: String(redact(input.message)),
        situation: describe(ctx),
        groups: found.filter((f) => f.candidates.length).map((f) => ({
          vertical: f.vertical,
          items: f.candidates.map(({ skuId, name, pricePaise, isVeg, rating, etaMins }) => ({ skuId, name, pricePaise, isVeg, rating, etaMins })),
        })),
      });
      for (const { skuId, reason } of RankingSchema.parse(raw).picks) {
        if (!retrieved.has(skuId)) droppedPicks++;
        else if (!chosen.has(skuId)) chosen.set(skuId, reason);
      }
      if (chosen.size) rankedBy = "GEMINI";
    } catch (error) {
      console.error("AI ranking unavailable, using the built-in order:", error instanceof z.ZodError ? "invalid output" : error instanceof Error ? error.name : "unknown error");
    }
  }

  const suggestions = found.map(({ vertical, candidates, replayed, note }): PoolSuggestion => {
    const order = [...chosen.keys()];
    const ranked = candidates.filter((c) => chosen.has(c.skuId)).sort((a, b) => order.indexOf(a.skuId) - order.indexOf(b.skuId));
    const picks = (ranked.length ? ranked : candidates).slice(0, MAX_PICKS).map((c) => toPick(c, chosen.get(c.skuId) ?? defaultReason(c)));
    const top = picks[0];
    return { vertical, pool: top ? { merchantId: top.merchantId, merchantName: top.merchantName, openPoolId: top.openPoolId } : null, picks, replayed, note };
  });

  const ready = suggestions.filter((s) => s.pool);
  const reply: ConciergeReply = {
    reply:
      ready.length === 0 ? (suggestions[0]?.note ?? "I could not find a match.")
      : ready.length === 1 ? `Best match: ${ready[0]!.picks[0]!.name} from ${ready[0]!.pool!.merchantName}.`
      : `That needs two separate pools: ${ready.map((s) => s.pool!.merchantName).join(" and ")}.`,
    suggestions, rankedBy, droppedPicks, budgetPaise: route.budgetPaise,
  };
  const now = Date.now();
  db.insert(chatMessages)
    .values([
      { id: crypto.randomUUID(), studentId: input.studentId, role: "user", content: { text: input.message }, createdAt: new Date(now).toISOString() },
      { id: crypto.randomUUID(), studentId: input.studentId, role: "assistant", content: reply, createdAt: new Date(now + 1).toISOString() },
    ])
    .run();
  return reply;
}
