import { expect, test, type Page } from "@playwright/test";

/** Collects anything a viewer would see as broken in the console. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`page: ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`));
  return problems;
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });

/** Every honesty badge is at least 13px, not cut off, and has strong contrast (WCAG AA, 4.5 to 1). */
async function checkBadges(page: Page): Promise<void> {
  const badges = await page.locator("[data-badge]").evaluateAll((all) =>
    all.map((el) => {
      const style = getComputedStyle(el);
      const light = (color: string) => {
        const [r, g, b] = (color.match(/[\d.]+/g) ?? []).map((v) => {
          const c = Number(v) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const [hi, lo] = [light(style.color), light(style.backgroundColor)].sort((a, b) => b - a);
      return { text: el.textContent, size: parseFloat(style.fontSize), cut: el.scrollWidth > el.clientWidth, contrast: (hi! + 0.05) / (lo! + 0.05) };
    }),
  );
  expect(badges.length).toBeGreaterThan(0);
  expect(badges.filter((b) => !(b.size >= 13 && !b.cut && b.contrast >= 4.5))).toEqual([]);
}

test("full journey: concierge, pool, lock, invites, dispatch, locker PIN", async ({ page }) => {
  const problems = watch(page);
  const outside: string[] = [];
  let streams = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/events")) streams++;
    if (/^https?:/.test(r.url()) && !r.url().startsWith("http://localhost:3000")) outside.push(r.url());
  });
  const started = Date.now();
  await page.goto("/");

  const concierge = page.getByRole("region", { name: "Concierge" });
  const cart = page.getByRole("region", { name: "WingCart" });
  const wire = page.getByRole("region", { name: "MCP wire inspector" });
  const map = page.getByRole("region", { name: "Campus map" });

  await expect(page.getByText("CONCEPT PROTOTYPE")).toBeVisible();
  await expect(page.getByLabel("Swiggy MCP tools")).toContainText(/Food 20.*Instamart 17.*Dineout 11/);
  await expect(page.getByTestId("stream-state")).toHaveText("Streaming");
  await expect(map.getByText("SCHEMATIC MAP • REPLAYED MCP DATA")).toBeVisible();
  await expect(map.locator("canvas")).toBeVisible();
  await expect(page.getByTestId("hostel-jamuna")).toHaveText("Jamuna 1 in, ₹49 each");
  await shot(page, "1-start");

  // Scenario change arrives through the event stream.
  await page.getByRole("button", { name: "Post-lab lunch" }).click();
  await expect(page.getByRole("button", { name: "Post-lab lunch" })).toHaveAttribute("aria-pressed", "true");
  await expect(concierge.getByText(/Mess radar/)).toBeVisible();

  // Map pin, hydrated through Food MCP.
  await map.getByRole("button", { name: "Zaitoon" }).click();
  await expect(page.getByTestId("venue-card")).toContainText("Zaitoon");
  await expect(page.getByTestId("venue-card").getByText("REPLAYED", { exact: true })).toBeVisible();

  // Concierge.
  await concierge.getByLabel("Ask the concierge").fill("Shawarma under ₹200");
  await concierge.getByRole("button", { name: "Send" }).click();
  await expect(concierge.getByRole("region", { name: "Food pool" }).getByText("REPLAYED")).toBeVisible();
  await expect(wire.getByRole("listitem").first()).toContainText("[food]");
  await expect(wire.getByText("REPLAYED").first()).toBeVisible();
  await shot(page, "2-concierge");
  await concierge.getByRole("button", { name: "Join pool" }).first().click();

  // Pay to lock.
  await expect(cart.getByText("SIMULATED ESCROW")).toBeVisible();
  await cart.getByRole("button", { name: /^Pay ₹\d+ to lock$/ }).click();
  await expect(page.getByTestId("hostel-jamuna")).toHaveText("Jamuna 2 in, ₹25 each");
  await expect(page.getByTestId("subsidy")).toHaveCount(0); // ₹25 already covers the real fee at two people.

  // Past order-mates join over the event stream.
  await expect(cart.getByText(/Lives in Ganga/)).toBeVisible();
  await cart.getByRole("button", { name: "Invite Devansh" }).click();
  await cart.getByRole("button", { name: "Invite Rahul" }).click();
  await expect(page.getByTestId("hostel-jamuna")).toHaveText("Jamuna 4 in, ₹5 each", { timeout: 15_000 });
  await expect(cart.getByText("SIMULATED JOIN")).toHaveCount(3);

  // Two numbers side by side, with the gap labelled as a modeled subsidy.
  await expect(page.getByTestId("campus-price")).toHaveText("₹5");
  await expect(page.getByTestId("fee-comparison").getByText("RECORDED")).toBeVisible();
  await expect(page.getByTestId("subsidy")).toContainText("subsidized by batch commission + student ad/sampling revenue");
  await expect(page.getByTestId("subsidy")).toContainText("modeled, not a batching saving");
  await shot(page, "3-pooled");

  // Dispatch needs a second, explicit click.
  await cart.getByRole("button", { name: "Dispatch for 4" }).click();
  await expect(page.getByTestId("pool-status")).toContainText("Closes in");
  await cart.getByRole("button", { name: "Confirm dispatch" }).click();
  await expect(page.getByTestId("order-id")).toHaveText(/^SIM-/);
  await expect(page.getByTestId("refund")).toHaveText("₹44");
  await expect(cart.getByText("SIMULATED ORDER")).toBeVisible();
  await shot(page, "4-dispatched");

  // Locker.
  await cart.getByRole("button", { name: "Simulate arrival" }).click();
  await expect(page.getByTestId("locker-pin")).toHaveText(/^\d{4}$/);
  await expect(cart.getByText("SIMULATED LOCKER")).toBeVisible();
  await expect(map.getByText("Ready to collect")).toBeVisible();
  await page.waitForTimeout(1_500); // Let the camera settle for the screenshot.
  await shot(page, "5-locker");

  await checkBadges(page);
  expect(streams, "one shared event stream").toBe(1);
  expect(outside, "no outside requests").toEqual([]);
  expect(problems).toEqual([]);
  console.log(`Journey took ${((Date.now() - started) / 1000).toFixed(1)}s`);
});

test("a mixed request shows two pools, and the wire inspector opens", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByLabel("Ask the concierge").fill("energy drink and lunch under ₹200");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("region", { name: "Food pool" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Instamart pool" })).toBeVisible();
  await page.locator("summary").first().click();
  await expect(page.locator("pre").first()).toContainText('"args"');
  await shot(page, "6-mixed");

  // A pick without an open pool starts a new one.
  await page.getByRole("region", { name: "Instamart pool" }).getByRole("button", { name: "Start pool" }).first().click();
  await page.getByRole("button", { name: /^Pay ₹\d+ to lock$/ }).click();
  await expect(page.getByRole("region", { name: "WingCart" }).getByRole("button", { name: "Needs 1 more to dispatch" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("Dineout planner: compare, seat six, split the bill, book nothing", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Dineout plan" }).click();
  await page.getByRole("button", { name: "Plan a table for six" }).click();
  const planner = page.getByRole("dialog", { name: "Table for six" });
  const shares = planner.getByTestId("dineout-share");

  // Pizza Dough is best: ₹800 for two, 25% off.
  await expect(planner.getByTestId("dineout-pizza_dough")).toHaveAttribute("aria-pressed", "true");
  await expect(planner.getByTestId("dineout-living_room")).toContainText("over budget");
  await expect(planner.getByText("REPLAYED", { exact: true })).toHaveCount(3);
  await expect(planner.getByTestId("dineout-slots")).toContainText("8:00 pm is not confirmed");
  await expect(planner.getByLabel("Bill total in rupees")).toHaveValue("1800");
  await expect(shares).toHaveText(Array(6).fill("₹300"));
  await checkBadges(page);
  await shot(page, "7-dineout");

  // Appetite, an empty seat and a real bill all change the split.
  await planner.getByRole("group", { name: "Rahul's appetite" }).getByRole("button", { name: "Big" }).click();
  await planner.getByRole("button", { name: "Seat 6: Guest" }).click();
  await planner.getByLabel("Bill total in rupees").fill("1100");
  await expect(shares).toHaveText(["₹200", "₹200", "₹300", "₹200", "₹200"]);

  // Another restaurant gets its own estimate and slot check.
  await planner.getByTestId("dineout-living_room").click();
  await expect(planner.getByTestId("dineout-slots")).toContainText("269 slots");
  await expect(planner.getByLabel("Bill total in rupees")).toHaveValue("3187.5");
  await planner.getByLabel("Budget per person").selectOption("30000");
  await expect(planner.getByTestId("dineout-anandha_vilas")).toContainText("over budget");
  await shot(page, "8-dineout-five");

  await expect(planner.getByRole("button", { name: /book|reserve|pay/i })).toHaveCount(0);
  await planner.getByRole("button", { name: "Done" }).click();
  await expect(planner).toBeHidden();
  const wire = page.getByRole("region", { name: "MCP wire inspector" });
  await expect(wire.getByRole("listitem").first()).toContainText("[dineout]");
  await expect(wire.getByText(/book_table|create_cart/)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("a login that ended shows the log-in banner", async ({ page }) => {
  await page.route("**/api/events", (route) =>
    route.fulfill({ contentType: "text/event-stream", body: `event: auth.required\ndata: ${JSON.stringify({ type: "auth.required", reason: "SESSION_REVOKED" })}\n\n` }),
  );
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Log in to Swiggy" })).toBeVisible();
});
