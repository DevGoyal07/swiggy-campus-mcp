import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/lib/db";
import { getMapVenue } from "../src/lib/domain/venue-info";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus, type CampusEvent } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";
import { APPROACH, CITY_BOUNDS, CITY_VENUES, cityVenueNear, GATES, leaveBy, OPEN_GATES, stepRider, Streets, toLngLat, toSpot } from "../src/lib/ride/city";

const { lines, trees } = JSON.parse(readFileSync("public/city/roads.json", "utf8")) as { lines: number[][]; trees: number[] };
const streets = new Streets(lines);
const GO = { throttle: 1, steer: 0, boost: false };

describe("city ride streets", () => {
  it("ships the map, its worker and the streets with the app", () => {
    expect(readFileSync("public/city/chennai.pmtiles").subarray(0, 7).toString()).toBe("PMTiles");
    expect(readFileSync("public/city/maplibre-gl-worker.mjs").equals(readFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"))).toBe(true); // Otherwise run scripts/build-city.mjs.
    expect(lines.length).toBeGreaterThan(1000);
    expect(trees.length % 3).toBe(0);
  });
  it("converts positions both ways", () => {
    const [lng, lat] = toLngLat(toSpot({ lng: 80.25084, lat: 13.00657 }));
    expect(lng).toBeCloseTo(80.25084, 9);
    expect(lat).toBeCloseTo(13.00657, 9);
  });
  it("starts beside each gate, and every restaurant can be reached by scooter", () => {
    for (const g of GATES) {
      const rider = leaveBy(g.id, streets);
      expect(Math.hypot(rider.x - g.x, rider.y - g.y), g.name).toBeLessThan(150);
    }
    for (const v of CITY_VENUES) {
      const road = streets.nearest(v)!;
      expect(road.distance, v.name).toBeLessThan(APPROACH);
      expect(v.x > CITY_BOUNDS.min.x && v.x < CITY_BOUNDS.max.x && v.y > CITY_BOUNDS.min.y && v.y < CITY_BOUNDS.max.y, v.name).toBe(true);
    }
  });
  it("offers only gates where holding forward reaches a restaurant within 25 seconds", () => {
    expect(OPEN_GATES.map((g) => g.id)).toEqual(["main"]);
    for (const g of OPEN_GATES) {
      const rider = leaveBy(g.id, streets);
      let seconds = 0;
      while (!cityVenueNear(rider, null) && seconds < 60) {
        stepRider(rider, GO, "DRIVE", streets, 1 / 60);
        seconds += 1 / 60;
      }
      expect(seconds, g.name).toBeLessThan(25);
    }
  });
  it("rides from the Main Gate along Sardar Patel Road to Sangeetha and Anjappar by holding forward", () => {
    const rider = leaveBy("main", streets);
    const visited: string[] = [];
    for (let t = 0; t < 26; t += 1 / 60) {
      stepRider(rider, GO, "DRIVE", streets, 1 / 60);
      const id = cityVenueNear(rider, visited.at(-1) ?? null)?.venueId;
      if (id && id !== visited.at(-1)) visited.push(id);
    }
    expect(visited.slice(0, 2)).toEqual(["city_sangeetha", "city_anjappar"]);
  });
  it("goes the same distance at 20 and 144 frames per second", () => {
    const after = (fps: number) => {
      const rider = leaveBy("main", streets);
      for (let i = 0; i < fps * 4; i++) stepRider(rider, GO, "DRIVE", streets, 1 / fps);
      return rider.x;
    };
    expect(Math.abs(after(20) - after(144))).toBeLessThan(3);
  });
  it("keeps a scooter on the streets and everyone inside the map, while walking may cut through", () => {
    for (const travel of ["DRIVE", "WALK"] as const) {
      const rider = leaveBy("velachery", streets);
      let cutThrough = false;
      for (let i = 0; i < 8000; i++) {
        stepRider(rider, { throttle: i % 900 < 820 ? 1 : -1, steer: Math.sin(i / 71) * 0.6, boost: i % 500 > 250 }, travel, streets, 1 / 60);
        const road = streets.nearest(rider);
        if (travel === "DRIVE") expect(road!.distance - road!.half).toBeLessThanOrEqual(1e-6);
        else cutThrough ||= !road || road.distance > road.half + 5;
        expect(rider.x >= CITY_BOUNDS.min.x && rider.x <= CITY_BOUNDS.max.x && rider.y >= CITY_BOUNDS.min.y && rider.y <= CITY_BOUNDS.max.y).toBe(true);
      }
      expect(cutThrough).toBe(travel === "WALK");
    }
  });
});

describe("city ride cards", () => {
  let opened: ReturnType<typeof openDatabase>;
  let mcp: McpManager;
  let events: CampusEvent[];
  beforeEach(() => {
    opened = openDatabase(":memory:");
    const bus = new EventBus();
    events = [];
    bus.subscribe((e) => void events.push(e));
    mcp = new McpManager({ db: opened.db, bus, tokens: new TokenStore(opened.db, bus), replayOnly: true });
  });
  afterEach(() => void opened.sqlite.close());

  it.each(CITY_VENUES.map((v) => [v.venueId, v] as const))("%s is the recorded Swiggy listing, found with read-only tools", async (id, v) => {
    const card = await getMapVenue(mcp, id);
    expect(card).toMatchObject({ kind: v.kind, venueId: id, replayed: true, rating: expect.any(Number) });
    expect(card.kind === "FOOD" ? card.merchantId : card.restaurantId).toBe(v.merchantId);
    expect(card.name.toLowerCase()).toContain(v.name.toLowerCase().split(/[ ,]/)[0]);
    if (card.kind === "FOOD") expect(card.topDish !== null).toBe(v.menuQuery !== null);
    expect(events.every((e) => e.type === "mcp.call" && e.status === "REPLAYED" && /^search_/.test(e.tool))).toBe(true);
  });
});
