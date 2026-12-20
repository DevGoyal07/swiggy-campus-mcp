import world from "../../../data/seed/ride-world.json";
import type { McpManager } from "../mcp/client-manager";
import { assertLlmAllowed } from "../mcp/tool-adapter";
import { estimateTable } from "./bill-split";
import { istDate } from "./campus-calendar";
import { toPaise } from "./density-pricing";
import { DomainError } from "./errors";

type Json = Record<string, unknown>;
export interface DineoutRequest {
  partySize: number;
  /** Wanted arrival time in India, HH:MM. */
  timeSlot: string;
  perHeadBudgetPaise: number;
  /** Look up just this restaurant, including its slots. */
  venueId?: string;
}
export interface DineoutVenue {
  venueId: string;
  restaurantId: string;
  name: string;
  cuisines: string[];
  area: string | null;
  rating: number | null;
  timings: string | null;
  /** As Swiggy words it, such as "0.4 km". */
  distance: string | null;
  costForTwoPaise: number;
  /** The restaurant's own pre-booking discount. Bank and new-user coupons are left out. */
  offer: { title: string; percentOff: number } | null;
  perHeadPaise: number;
  fitsBudget: boolean;
  /** Swiggy returns only how many slots it found, not their times. Null until checked. */
  slots: { count: number; date: string } | null;
  replayed: boolean;
}
export interface DineoutPlan {
  partySize: number;
  timeSlot: string;
  date: string;
  perHeadBudgetPaise: number;
  /** Best first. */
  venues: DineoutVenue[];
}

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, 80) : null);
const records = (value: unknown): Json[] => (Array.isArray(value) ? value.filter((v): v is Json => typeof v === "object" && v !== null) : []);

/** Today, or tomorrow once the wanted time has passed in India. */
export function planDate(timeSlot: string, now: Date): string {
  const today = istDate(now);
  return new Date(`${today}T${timeSlot}:00+05:30`) > now ? today : istDate(now, 1);
}

function bestOffer(offers: unknown): DineoutVenue["offer"] {
  const best = records(offers)
    .filter((o) => o.offerCategory === "prebooking" && Number(o.discountPercentage) > 0 && Number(o.discountPercentage) <= 100)
    .sort((a, b) => Number(b.discountPercentage) - Number(a.discountPercentage))[0];
  return best ? { title: text(best.title) ?? `${Number(best.discountPercentage)}% off`, percentOff: Number(best.discountPercentage) } : null;
}

/** Compares the Dineout restaurants on the map. Uses discovery tools only and never books. */
export async function planDineout(mcp: Pick<McpManager, "callTool">, request: DineoutRequest, now = new Date()): Promise<DineoutPlan> {
  const { partySize, timeSlot, perHeadBudgetPaise } = request;
  const date = planDate(timeSlot, now);
  const places = world.venues.filter((v) => v.kind === "DINEOUT" && (!request.venueId || v.venueId === request.venueId));
  if (!places.length) throw new DomainError("UNKNOWN_VENUE", "That restaurant is not on the map.", 404);

  const call = async (tool: string, args: Json) => {
    assertLlmAllowed("dineout", tool);
    const result = await mcp.callTool("dineout", tool, args);
    return { data: (result.ok ? result.data : null) as Json | null, replayed: result.status === "REPLAYED" };
  };

  const lookUp = async (place: (typeof places)[number]): Promise<DineoutVenue | null> => {
    const at = { latitude: place.lat, longitude: place.lng };
    const search = await call("search_restaurants_dineout", { query: place.name, ...at });
    const want = normalize(place.name);
    const match = records(search.data?.restaurants).find((r) => normalize(String(r.name)).includes(want)); // Swiggy lists the nearest first.
    if (!match?.id) return null;
    const restaurantId = String(match.id);
    const details = await call("get_restaurant_details", { restaurantId, ...at });
    const info = (details.data?.restaurant ?? {}) as Json;
    const costForTwoPaise = toPaise(/₹\s*([\d,]+)/.exec(String(info.costForTwo ?? match.costForTwo))?.[1]);
    if (!costForTwoPaise) return null; // No price means no honest estimate.
    const offer = bestOffer(details.data?.offers);
    const perHeadPaise = Math.ceil(estimateTable(costForTwoPaise, partySize, offer?.percentOff).totalPaise / partySize);
    return {
      venueId: place.venueId, restaurantId, name: text(info.name) ?? text(match.name) ?? place.name,
      cuisines: (Array.isArray(info.cuisines) ? info.cuisines : []).map(String).slice(0, 3),
      area: text(info.locality) ?? text(match.locality), rating: Number(info.avgRating) > 0 ? Number(info.avgRating) : null, timings: text(info.timings), distance: text(match.distance),
      costForTwoPaise, offer, perHeadPaise, fitsBudget: perHeadPaise <= perHeadBudgetPaise, slots: null, replayed: search.replayed || details.replayed,
    };
  };

  const venues = (await Promise.all(places.map(lookUp)))
    .filter((v) => v !== null)
    .sort((a, b) => Number(b.fitsBudget) - Number(a.fitsBudget) || a.perHeadPaise - b.perHeadPaise || (b.rating ?? 0) - (a.rating ?? 0));
  const best = venues[0];
  if (!best) throw new DomainError("DINEOUT_UNAVAILABLE", "Swiggy Dineout has no details to plan with right now.", 502);

  // Slots are checked for one restaurant at a time, to stay well inside Swiggy's rate limit.
  const place = places.find((p) => p.venueId === best.venueId)!;
  const slots = await call("get_available_slots", { restaurantId: best.restaurantId, date, latitude: place.lat, longitude: place.lng });
  const count = /Found (\d+) available slot/i.exec(String(slots.data?.message))?.[1];
  // A recording answers for the day it was made, so show that date rather than the one asked for.
  if (count !== undefined) best.slots = { count: Number(count), date: text(slots.data?.date) ?? date };
  best.replayed ||= slots.replayed;
  return { partySize, timeSlot, date, perHeadBudgetPaise, venues };
}
