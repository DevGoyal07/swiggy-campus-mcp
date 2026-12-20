import { afterEach, beforeEach, expect, it } from "vitest";
import { openDatabase } from "../src/lib/db";
import { getVenueInfo } from "../src/lib/domain/venue-info";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus, type CampusEvent } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";

let opened: ReturnType<typeof openDatabase>;
let mcp: McpManager;
let events: CampusEvent[];
beforeEach(() => {
  opened = openDatabase(":memory:");
  const bus = new EventBus();
  events = [];
  bus.subscribe((e) => events.push(e));
  mcp = new McpManager({ db: opened.db, bus, tokens: new TokenStore(opened.db, bus), replayOnly: true });
});
afterEach(() => void opened.sqlite.close());

it.each([["zaitoon", "39754"], ["ccd_iitm", "19145"], ["london_waffle", "1223010"], ["dominos_iitm", "1409182"]])("fills the %s pin from recorded Swiggy data", async (venueId, merchantId) => {
  const info = await getVenueInfo(mcp, venueId);
  expect(info).toMatchObject({ venueId, merchantId, replayed: true, name: expect.any(String) });
  expect(info.rating).toBeGreaterThan(0);
  expect(info.topDish?.pricePaise).toBeGreaterThan(0);
  expect(events.map((e) => e.type === "mcp.call" && `${e.tool}:${e.status}`)).toEqual(["search_restaurants:REPLAYED", "search_menu:REPLAYED"]);
});

it("refuses anything that is not a restaurant on the map", async () => {
  await expect(getVenueInfo(mcp, "jamuna")).rejects.toThrow(/not on the map/);
});
