import { expect, test, type Page } from "@playwright/test";

/** Needs a build made with NEXT_PUBLIC_CITY_RIDE=on. Anything outside this computer is blocked and reported. */
async function watch(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`page: ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`));
  await page.context().route((url) => /^(https?|wss?):$/.test(url.protocol) && url.host !== "localhost:3000", (route) => {
    problems.push(`outside: ${route.request().url()}`);
    return route.abort();
  });
  return problems;
}
const city = (page: Page) => page.getByRole("region", { name: "City ride" });
const card = (page: Page) => page.getByTestId("city-card");
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });
const position = async (page: Page) => ({ x: Number(await city(page).getAttribute("data-x")), y: Number(await city(page).getAttribute("data-y")) });

async function rideOut(page: Page, gate: string): Promise<void> {
  await page.getByRole("group", { name: "Ride out of a gate" }).getByRole("button", { name: gate }).click();
  await expect(city(page)).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
}

test("ride out of the Main Gate to a real restaurant, offline", async ({ page }) => {
  const problems = await watch(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Tour", exact: true })).toHaveAttribute("aria-pressed", "true"); // TOUR is still the default.
  await rideOut(page, "Main Gate");
  await expect(page.locator("canvas")).toHaveCount(1); // TOUR's scene is gone.
  for (const label of ["REAL MAP • REPLAYED MCP DATA", "CONCEPT PROTOTYPE"]) await expect(page.getByText(label)).toBeVisible();
  await expect(page.getByText(/© OpenStreetMap contributors/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Nearest restaurants" })).toContainText("Sangeetha Veg");
  await expect(card(page)).toHaveCount(0);
  const start = await position(page);

  await page.keyboard.down("ArrowUp");
  await expect(card(page)).toContainText("Sangeetha Veg", { timeout: 45_000 });
  await page.keyboard.up("ArrowUp");
  await page.keyboard.press("ArrowDown", { delay: 500 });
  const end = await position(page);
  expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeGreaterThan(600); // Metres along a real road.
  await expect(card(page)).toContainText("Sangeetha Veg Restaurant");
  await expect(card(page)).toContainText("4.7");
  await expect(card(page).getByText("REPLAYED", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Latest Swiggy MCP calls" }).getByText("search_restaurants")).toBeVisible();
  await page.waitForTimeout(700); // Let the card and camera settle for the screenshot.
  await shot(page, "15-city-food");

  await card(page).getByRole("button", { name: "Open WingCart" }).click();
  await expect(page.getByRole("region", { name: "WingCart" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("only the Main Gate is offered, and walking is much slower than riding", async ({ page }) => {
  const problems = await watch(page);
  await page.goto("/");
  const gates = page.getByRole("group", { name: "Ride out of a gate" }).getByRole("button");
  await expect(gates).toHaveText(["Main Gate"]);
  await page.getByRole("button", { name: "Ride", exact: true }).click();
  await expect(gates).toHaveText(["Main Gate"]);
  await rideOut(page, "Main Gate");
  await expect(gates).toHaveText(["Main Gate"]); // The other gates lead to no restaurant nearby.

  const start = await position(page);
  await page.getByRole("button", { name: "Walk" }).click();
  await page.keyboard.press("ArrowUp", { delay: 1_500 });
  const walked = await position(page);
  const distance = Math.hypot(walked.x - start.x, walked.y - start.y);
  expect(distance).toBeGreaterThan(4);
  expect(distance).toBeLessThan(40);

  // Choosing the gate again goes back to it, for anyone who gets lost.
  await gates.click();
  await expect.poll(async () => { const at = await position(page); return Math.hypot(at.x - start.x, at.y - start.y); }, { timeout: 30_000 }).toBeLessThan(1);
  await page.getByRole("button", { name: "Tour", exact: true }).click();
  await expect(page.getByTestId("hostel-jamuna")).toBeVisible();
  expect(problems).toEqual([]);
});
