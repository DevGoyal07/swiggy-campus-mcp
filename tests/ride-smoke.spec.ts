import { expect, test, type Page } from "@playwright/test";

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`page: ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`));
  page.on("request", (r) => /^https?:/.test(r.url()) && !r.url().startsWith("http://localhost:3000") && problems.push(`outside: ${r.url()}`));
  return problems;
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });
const ride = (page: Page) => page.getByRole("region", { name: "Campus ride" });
const card = (page: Page) => page.getByTestId("proximity-card");

async function startRide(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Ride", exact: true }).click();
  await expect(ride(page).locator("canvas")).toBeVisible();
  await expect(ride(page)).toHaveAttribute("data-draw-calls", /^[1-9]/);
}

/** Steers along the roads with the same key events a rider's keyboard sends, and records the worst rendering cost. */
const rideRoute = (page: Page, route: [number, number][]) =>
  page.evaluate(async (stops) => {
    const region = document.querySelector<HTMLElement>('[aria-label="Campus ride"]')!;
    const worst = { drawCalls: 0, triangles: 0, labels: 0 };
    const down = new Set<string>();
    const press = (code: string, on: boolean) => {
      if (!on && !down.has(code)) return; // Held keys repeat, as on a real keyboard.
      if (on) down.add(code);
      else down.delete(code);
      window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code }));
    };
    const started = performance.now();
    for (const [x, z] of stops) {
      for (;;) {
        const at = { x: Number(region.dataset.x), z: Number(region.dataset.z), heading: Number(region.dataset.heading) };
        worst.drawCalls = Math.max(worst.drawCalls, Number(region.dataset.drawCalls));
        worst.triangles = Math.max(worst.triangles, Number(region.dataset.triangles));
        worst.labels = Math.max(worst.labels, [...document.querySelectorAll<HTMLElement>("[data-ride-label]")].filter((l) => l.style.visibility === "visible").length);
        if (Math.hypot(x - at.x, z - at.z) < 6) break;
        if (performance.now() - started > 60_000) throw new Error(`Stuck at ${at.x}, ${at.z}`);
        const off = Math.atan2(x - at.x, z - at.z) - at.heading;
        const turn = Math.atan2(Math.sin(off), Math.cos(off)); // Positive is left.
        press("ArrowLeft", turn > 0.06);
        press("ArrowRight", turn < -0.06);
        press("ArrowUp", true);
        await new Promise((done) => setTimeout(done, 30));
      }
    }
    for (const code of [...down]) press(code, false);
    return worst;
  }, route);

test("ride to Cafe Coffee Day: the approach card fills from a recording", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Tour", exact: true })).toHaveAttribute("aria-pressed", "true"); // TOUR is the default.
  await startRide(page);
  await expect(page.locator("canvas")).toHaveCount(1); // TOUR's scene is gone while riding.
  for (const label of ["SCHEMATIC MAP • REPLAYED MCP DATA", "SIMULATED POOLS AND LOCKERS", "CONCEPT PROTOTYPE"]) await expect(page.getByText(label)).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  const start = Number(await ride(page).getAttribute("data-z"));
  await shot(page, "10-ride-start");

  await page.keyboard.down("ArrowUp");
  await expect(card(page)).toContainText("SIMULATED LOCKER"); // The gate locker comes first.
  await expect(card(page)).toContainText("Cafe Coffee Day", { timeout: 40_000 });
  await page.keyboard.up("ArrowUp");
  await page.keyboard.press("ArrowDown", { delay: 450 }); // Brake, or the scooter coasts past.
  expect(Number(await ride(page).getAttribute("data-z"))).toBeLessThan(start - 50);
  await expect(card(page).getByText("REPLAYED", { exact: true })).toBeVisible();
  const calls = page.getByRole("region", { name: "Latest Swiggy MCP calls" });
  await expect(calls.getByText("search_menu")).toBeVisible();
  await expect(calls.getByText("[food]").first()).toBeVisible();
  await page.waitForTimeout(700); // Let the card and camera settle for the screenshot.
  await expect(card(page)).toContainText("Cafe Coffee Day"); // Still parked there.
  await shot(page, "11-ride-food");
  expect(problems).toEqual([]);
});

test("ride out to the Dineout strip, then plan a table without booking", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Dineout plan" }).click();
  await page.getByRole("button", { name: "Ride out" }).click();
  await expect(ride(page)).toHaveAttribute("data-draw-calls", /^[1-9]/);

  const worst = await rideRoute(page, [[0, 20], [0, -38], [50, -70], [102, -103], [116, -93]]);
  console.log("Worst rendering cost:", JSON.stringify(worst));
  expect(worst.drawCalls).toBeLessThan(150);
  expect(worst.triangles).toBeLessThan(150_000);
  expect(worst.labels).toBeGreaterThan(0);
  expect(worst.labels).toBeLessThanOrEqual(4);

  await expect(card(page)).toContainText("Flat 25% Off on Total Bill");
  await expect(card(page)).toContainText("236 slots found");
  await expect(card(page).getByText("REPLAYED", { exact: true })).toBeVisible();
  await page.waitForTimeout(700);
  await shot(page, "12-ride-dineout");

  await card(page).getByRole("button", { name: "Pick a table and split" }).click();
  const planner = page.getByRole("dialog", { name: "Table for six" });
  await expect(planner.getByTestId("dineout-pizza_dough")).toHaveAttribute("aria-pressed", "true");
  await expect(planner.getByText("SIMULATED PREVIEW")).toBeVisible();
  // Keys typed in the planner must not move the bike.
  await page.waitForTimeout(1_500);
  const parked = await ride(page).getAttribute("data-x");
  await page.keyboard.press("KeyW", { delay: 400 });
  expect(await ride(page).getAttribute("data-x")).toBe(parked);
  await planner.getByRole("button", { name: "Done" }).click();

  // Back to the stable workspace.
  await page.getByRole("button", { name: "Tour", exact: true }).click();
  await expect(page.getByRole("region", { name: "WingCart" })).toBeVisible();
  await expect(page.getByTestId("hostel-jamuna")).toBeVisible();
  expect(problems).toEqual([]);
});

test("hostels show their density ring and pool in the ride world", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await startRide(page);
  await rideRoute(page, [[0, 24], [-58, 20], [-72, 23]]);
  await expect(card(page)).toContainText("Jamuna hostel");
  await page.waitForTimeout(700);
  await shot(page, "13-ride-hostel");
  expect(problems).toEqual([]);
});

test("home: three tiles and the cuisine row open the workspace", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/home");
  await expect(page.getByText("CONCEPT PROTOTYPE")).toBeVisible();
  await expect(page.getByRole("button", { name: /DELIVERY FROM|INSTAMART|DINEOUT/ })).toHaveCount(3);
  await expect(page.getByText(/modeled campus price/)).toBeVisible();
  await shot(page, "9-home");

  await page.getByRole("button", { name: /^DINEOUT/ }).click();
  await expect(page.getByRole("button", { name: "Plan a table for six" })).toBeVisible();

  await page.getByRole("link", { name: "Swiggy Campus" }).click();
  await page.getByRole("button", { name: "Biryani" }).click();
  await expect(page.getByRole("region", { name: "Food pool" })).toBeVisible();
  await expect(page.getByRole("region", { name: "MCP wire inspector" }).getByText('"biryani"').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test("TOUR has a Dineout strip view", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Dineout strip" }).click();
  await page.getByRole("button", { name: "Pizza Dough" }).click();
  await expect(page.getByTestId("venue-card")).toContainText("25% Off");
  await page.waitForTimeout(1_500);
  await shot(page, "14-tour-strip");
  expect(problems).toEqual([]);
});
