import city from "../../../data/seed/city-ride.json";
import world from "../../../data/seed/ride-world.json";
import type { McpManager } from "../mcp/client-manager";
import { assertLlmAllowed } from "../mcp/tool-adapter";
import { toPaise } from "./density-pricing";
import { planDineout, type DineoutVenue } from "./dineout-plan";
import { DomainError } from "./errors";

const MENU_QUERY: Record<string, string> = { ccd_iitm: "coffee", zaitoon: "biryani", london_waffle: "waffle", dominos_iitm: "pizza" };

type Json = Record<string, unknown>;
export interface VenueInfo {
  venueId: string;
  merchantId: string;
  name: string;
  area: string | null;
  rating: number | null;
  etaMins: number | null;
  costForTwo: string | null;
  open: boolean;
  topDish: { name: string; pricePaise: number; isVeg: boolean } | null;
  replayed: boolean;
}

const normalize = (name: string) => name.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
const list = (data: unknown, field: string): Json[] => {
  const value = (data as Json | null)?.[field];
  return Array.isArray(value) ? (value as Json[]) : [];
};
const positive = (value: unknown): number | null => (Number(value) > 0 ? Number(value) : null);

export type MapVenue = ({ kind: "FOOD" } & VenueInfo) | ({ kind: "DINEOUT" } & DineoutVenue);

/** Any restaurant on the map: Food pins through Food MCP, Dineout places through Dineout's read-only tools. */
export async function getMapVenue(mcp: Pick<McpManager, "callTool">, venueId: string): Promise<MapVenue> {
  const inCity = city.venues.find((v) => v.venueId === venueId);
  if (inCity?.kind === "DINEOUT") return { kind: "DINEOUT", ...(await findDineout(mcp, inCity)) };
  if (inCity) return { kind: "FOOD", ...(await findFood(mcp, inCity)) };
  if (world.venues.some((v) => v.venueId === venueId && v.kind === "DINEOUT")) {
    const plan = await planDineout(mcp, { partySize: 2, timeSlot: "20:00", perHeadBudgetPaise: Number.MAX_SAFE_INTEGER, venueId });
    return { kind: "DINEOUT", ...plan.venues[0]! };
  }
  return { kind: "FOOD", ...(await getVenueInfo(mcp, venueId)) };
}

interface Place {
  venueId: string;
  name: string;
  merchantId?: string;
  searchQuery: string;
  /** Null means the top dish is not looked up. */
  menuQuery: string | null;
  lat: number;
  lng: number;
}

/** Looks up a restaurant pin through Food MCP. The position is schematic; everything else comes from Swiggy. */
export async function getVenueInfo(mcp: Pick<McpManager, "callTool">, venueId: string): Promise<VenueInfo> {
  const venue = world.venues.find((v) => v.venueId === venueId && v.kind === "FOOD");
  if (!venue) throw new DomainError("UNKNOWN_VENUE", "That restaurant is not on the map.", 404);
  return findFood(mcp, { ...venue, searchQuery: venue.name.replace(/\s*\(.*?\)/, ""), menuQuery: MENU_QUERY[venueId] ?? venue.name });
}

/** A City Ride Dineout place, from Dineout's read-only search. Details and slots are left to the planner. */
async function findDineout(mcp: Pick<McpManager, "callTool">, place: Place): Promise<DineoutVenue> {
  const tool = "search_restaurants_dineout";
  assertLlmAllowed("dineout", tool);
  const result = await mcp.callTool("dineout", tool, { query: place.searchQuery, latitude: place.lat, longitude: place.lng });
  const match = list(result.ok ? result.data : null, "restaurants").find((r) => String(r.id) === place.merchantId);
  if (!match) throw new DomainError("VENUE_UNAVAILABLE", `Swiggy has no details for ${place.name} right now.`, 502);
  const offer = list(match, "offers")[0]?.offerTitle;
  return {
    venueId: place.venueId, restaurantId: String(match.id), name: String(match.name), cuisines: Array.isArray(match.cuisine) ? match.cuisine.map(String).slice(0, 3) : [],
    area: match.locality ? String(match.locality) : null, rating: positive((match.rating as Json | undefined)?.value), timings: null, distance: null, // Swiggy's distance is from the search point.
    costForTwoPaise: toPaise(/₹\s*([\d,]+)/.exec(String(match.costForTwo))?.[1]) ?? 0,
    offer: offer ? { title: String(offer).slice(0, 80), percentOff: Number(/(\d+)%/.exec(String(offer))?.[1] ?? 0) } : null,
    perHeadPaise: 0, fitsBudget: false, slots: null, replayed: result.status === "REPLAYED",
  };
}

async function findFood(mcp: Pick<McpManager, "callTool">, venue: Place): Promise<VenueInfo> {
  const { venueId } = venue;
  const at = { latitude: venue.lat, longitude: venue.lng };
  let replayed = false;
  const call = async (tool: string, args: Json) => {
    assertLlmAllowed("food", tool); // Discovery tools only.
    const result = await mcp.callTool("food", tool, { ...args, ...at });
    if (result.status === "REPLAYED") replayed = true;
    return result.ok ? result.data : null;
  };

  const found = list(await call("search_restaurants", { query: venue.searchQuery }), "restaurants");
  const pinnedId = venue.merchantId;
  const want = normalize(venue.name);
  const match = found.find((r) => (pinnedId ? String(r.id) === pinnedId : normalize(String(r.name)).includes(want) || (String(r.name).length > 3 && want.includes(normalize(String(r.name))))));
  if (!match) throw new DomainError("VENUE_UNAVAILABLE", `Swiggy has no details for ${venue.name} right now.`, 502);

  const merchantId = String(match.id);
  const menu = venue.menuQuery === null ? null : await call("search_menu", { query: venue.menuQuery, restaurantIdOfAddedItem: merchantId });
  const dishes = list(menu, "items").filter(
    (i) => String(i.restaurant_id) === merchantId && i.inStock,
  );
  const top = dishes.sort((a, b) => Number(Boolean(b.isBestseller)) - Number(Boolean(a.isBestseller)) || Number(b.rating || 0) - Number(a.rating || 0))[0];
  const pricePaise = top && toPaise(top.price);
  return {
    venueId, merchantId, name: String(match.name).replace(/\s*\(Ad\)\s*$/, ""), area: match.areaName ? String(match.areaName) : null,
    rating: positive(match.avgRating), etaMins: positive(match.deliveryTimeMinutes), costForTwo: match.costForTwo ? String(match.costForTwo) : null,
    open: (match.availabilityStatus ?? "OPEN") === "OPEN",
    topDish: top && pricePaise ? { name: String(top.name), pricePaise, isVeg: top.isVeg === true } : null,
    replayed,
  };
}
