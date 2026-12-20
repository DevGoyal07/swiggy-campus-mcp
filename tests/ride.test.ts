import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { askConcierge } from "../src/lib/agent/concierge";
import { CRAVINGS, DINEOUT_UPTO_PERCENT } from "../src/lib/client/cravings";
import { openDatabase } from "../src/lib/db";
import { getMapVenue } from "../src/lib/domain/venue-info";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus, type CampusEvent } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";
import { spawnBike, stepBike } from "../src/lib/ride/ride-input";
import { approached, CORRIDOR, nearestOnRoad, rideVenues, ROAD_WIDTH, SPOTS } from "../src/lib/ride/world-layout";

const GO = { throttle: 1, steer: 0, boost: false };

describe("ride world", () => {
  it("can be reached by road everywhere, with nothing built on a road", () => {
    expect(SPOTS).toHaveLength(12);
    for (const s of SPOTS) {
      expect(nearestOnRoad(s.stop).distance, s.id).toBeCloseTo(0);
      expect(s.radius, `${s.id} is noticed from anywhere on its road`).toBeGreaterThanOrEqual(CORRIDOR);
      expect(nearestOnRoad(s.building).distance, s.id).toBeGreaterThan(ROAD_WIDTH / 2 + 2.5);
    }
  });
  it("describes its layout without any Swiggy data", () => {
    const { venues } = rideVenues();
    expect(venues.map((v) => v.kind).sort()).toEqual([...Array(3).fill("DINEOUT"), ...Array(4).fill("FOOD"), ...Array(3).fill("HOSTEL")]);
    expect(JSON.stringify(venues)).not.toMatch(/rating|price|offer/i);
  });
});

describe("bike", () => {
  it("rides from the main gate past the locker to Cafe Coffee Day by holding forward", () => {
    const bike = spawnBike();
    const visited: string[] = [];
    for (let t = 0; t < 8; t += 1 / 60) {
      stepBike(bike, GO, 1 / 60);
      const id = approached(bike, visited.at(-1) ?? null)?.id;
      if (id && id !== visited.at(-1)) visited.push(id);
    }
    expect(visited).toEqual(["locker_main_gate", "ccd_iitm"]);
  });
  it("goes the same distance at 20 and 144 frames per second", () => {
    const after = (fps: number) => {
      const bike = spawnBike();
      for (let i = 0; i < fps * 3; i++) stepBike(bike, GO, 1 / fps);
      return bike.z;
    };
    expect(Math.abs(after(20) - after(144))).toBeLessThan(0.5);
  });
  it("never leaves the road corridor, whatever the rider does", () => {
    const bike = spawnBike();
    for (let i = 0; i < 6000; i++) {
      stepBike(bike, { throttle: i % 900 < 800 ? 1 : -1, steer: Math.sin(i / 47), boost: i % 500 > 250 }, 1 / 60);
      expect(nearestOnRoad(bike).distance).toBeLessThanOrEqual(CORRIDOR + 1e-6);
    }
    expect(Number.isFinite(bike.x + bike.z + bike.heading)).toBe(true);
  });
  it("steers right for positive input, cannot turn on the spot, and stops when released", () => {
    const bike = spawnBike();
    stepBike(bike, { throttle: 0, steer: 1, boost: false }, 0.2);
    expect(bike.heading).toBe(spawnBike().heading);
    for (let i = 0; i < 20; i++) stepBike(bike, { ...GO, steer: 1 }, 1 / 60);
    expect(bike.x).toBeGreaterThan(0); // Facing away from the camera, right is +x.
    for (let i = 0; i < 120; i++) stepBike(bike, { throttle: 0, steer: 0, boost: false }, 1 / 60);
    expect(bike.speed).toBe(0);
  });
});

describe("recorded data", () => {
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

  it("fills every approach card, using read-only tools", async () => {
    const places = SPOTS.filter((s) => s.kind === "FOOD" || s.kind === "DINEOUT");
    const cards = await Promise.all(places.map((s) => getMapVenue(mcp, s.id)));
    for (const [i, card] of cards.entries()) expect(card).toMatchObject({ kind: places[i]!.kind, replayed: true, name: expect.any(String), rating: expect.any(Number) });
    expect(cards.flatMap((c) => (c.kind === "DINEOUT" ? [c.slots?.count, c.distance] : []))).toEqual([236, "0.4 km", 293, "0.5 km", 269, "0.8 km"]);
    expect(Math.max(...cards.map((c) => (c.kind === "DINEOUT" ? (c.offer?.percentOff ?? 0) : 0)))).toBe(DINEOUT_UPTO_PERCENT);
    expect(new Set(events.map((e) => e.type === "mcp.call" && e.tool))).toEqual(
      new Set(["search_restaurants", "search_menu", "search_restaurants_dineout", "get_restaurant_details", "get_available_slots"]),
    );
  });

  it.each(CRAVINGS.map((c) => [c.prompt]))("home craving %s finds something to pool", async (message) => {
    const { suggestions } = await askConcierge({ db: opened.db, mcp, ranker: null }, { studentId: "stu_arjun", message });
    expect(suggestions.flatMap((s) => s.picks).length).toBeGreaterThan(0);
    expect(suggestions.every((s) => s.replayed)).toBe(true);
  });
});
