import { expect, test, type Page } from "@playwright/test";

/** Laptop and recording sizes. The short ones leave room for Chrome's own bars on a 1366 or 1536 wide screen. */
const SIZES = [[1366, 625], [1366, 768], [1440, 780], [1536, 730], [1920, 1080]] as const;
/** Always in sight, without scrolling. */
const PINNED = ["CONCEPT PROTOTYPE", "MCP DATA", "OpenStreetMap contributors"];

/** Lists every label that is cut off, off screen or covered by something else. */
async function hiddenLabels(page: Page, screen: string): Promise<string[]> {
  const found: string[] = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400); // Maps and panels follow the new size.
    const bad = await page.evaluate((pinned) => {
      // Overlays ignore the mouse, so let every element be found while checking what is on top.
      const style = document.createElement("style");
      style.textContent = "*{pointer-events:auto !important}";
      document.head.append(style);
      const dialog = document.querySelector("dialog[open]");
      const all = [...(dialog ?? document.body).querySelectorAll<HTMLElement>("*")].filter((el) => getComputedStyle(el).visibility !== "hidden");
      const own = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("");
      const fixed = all.filter((el) => pinned.some((text) => own(el).includes(text)));
      const badges = all.filter((el) => el.hasAttribute("data-badge") && !fixed.includes(el));
      const problems: string[] = [];
      for (const el of [...fixed, ...badges]) {
        const name = el.textContent!.slice(0, 40);
        if (!fixed.includes(el)) el.scrollIntoView({ block: "center" }); // Panels may scroll down, but never sideways.
        const box = el.getBoundingClientRect();
        if (!box.width || !box.height) problems.push(`${name}: not shown`);
        else if (el.scrollWidth > el.clientWidth + 1) problems.push(`${name}: text cut off`);
        else if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) problems.push(`${name}: off screen`);
        else {
          const points = [0.04, 0.35, 0.65, 0.96].flatMap((x) => [0.2, 0.8].map((y) => [box.left + box.width * x, box.top + box.height * y] as const));
          const cover = points.map(([x, y]) => document.elementsFromPoint(x, y).find((hit) => getComputedStyle(hit).opacity !== "0") /* Confetti that has faded out. */).find((top) => !top || !(el === top || el.contains(top)));
          if (cover !== undefined) problems.push(`${name}: covered by ${cover?.tagName} "${cover?.textContent?.slice(0, 30)}"`);
        }
      }
      for (const text of pinned.slice(0, dialog ? 0 : 1)) if (!fixed.some((el) => own(el).includes(text))) problems.push(`${text}: missing`);
      style.remove();
      return problems;
    }, PINNED);
    found.push(...bad.map((b) => `${screen} at ${width}x${height}: ${b}`));
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  return found;
}

test("no honesty label or map credit is ever hidden, from 1366px up", async ({ page }) => {
  test.setTimeout(180_000);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const cart = page.getByRole("region", { name: "WingCart" });
  const found: string[] = [];
  const check = async (screen: string) => void found.push(...(await hiddenLabels(page, screen)));

  await page.goto("/home");
  await check("Home");
  await page.getByRole("button", { name: /^FOOD DELIVERY/ }).click();
  await button("Shawarma under ₹200").click();
  await expect(page.getByRole("region", { name: "Food pool" })).toBeVisible();
  await button("Zaitoon").click();
  await expect(page.getByTestId("venue-card").getByText("REPLAYED", { exact: true })).toBeVisible();
  await check("Tour with a restaurant card");
  await page.getByRole("button", { name: /^(Join|Start) pool$/ }).first().click(); // An earlier test may have used up the sample pool.
  await cart.getByRole("button", { name: /^Pay/ }).click();
  await button("Invite Devansh").click();
  await button("Invite Rahul").click();
  await expect(cart.getByText(/^[34] paid in/)).toBeVisible();
  await check("Tour with friends in the pool");
  await expect(page.getByTestId("charges-note")).toHaveText("₹38.93 is real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery.");
  await expect(page.getByText(/delivery fee/i)).toHaveCount(0);
  await button("Add more dishes for you").click();
  await expect(page.getByRole("dialog").getByText("REPLAYED MENU")).toBeVisible();
  await check("Dish picker");
  await button("Close dishes").click();
  await cart.getByRole("button", { name: /^Dispatch for [34]$/ }).click();
  await button("Confirm dispatch").click();
  await button("Simulate arrival").click();
  await expect(page.getByTestId("locker-pin")).toBeVisible();
  await page.waitForTimeout(3_000); // The confetti falls in front of the labels for a moment.
  await check("Tour at the locker");

  await button("Dineout plan").click();
  await button("Plan a table for six").click();
  await expect(page.getByTestId("dineout-slots")).toContainText("slots for");
  await check("Dineout planner");
  await button("Done").click();

  await button("Quiz night").click();
  await button("Upload your timetable").click();
  await expect(page.getByText("FROM YOUR TIMETABLE", { exact: true })).toBeVisible();
  await check("Tour with an uploaded timetable");

  await button("Ride").click();
  await expect(page.getByRole("region", { name: "Campus ride" })).toHaveAttribute("data-draw-calls", /^[1-9]/);
  await page.keyboard.down("KeyW");
  await expect(page.getByTestId("proximity-card")).toContainText("Cafe Coffee Day", { timeout: 40_000 });
  await page.keyboard.up("KeyW");
  await page.keyboard.press("KeyS", { delay: 450 });
  await expect(page.getByTestId("proximity-card").getByText("REPLAYED", { exact: true })).toBeVisible();
  await check("Ride with a restaurant card");

  await button("Main Gate").click();
  const city = page.getByRole("region", { name: "City ride" });
  await expect(city).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await page.keyboard.down("KeyW");
  await expect(page.getByTestId("city-card")).toContainText("Sangeetha Veg", { timeout: 45_000 });
  await page.keyboard.up("KeyW");
  await page.keyboard.press("KeyS", { delay: 500 });
  await expect(page.getByTestId("city-card").getByText("REPLAYED", { exact: true })).toBeVisible();
  await expect(page.getByText(/© OpenStreetMap contributors/)).toBeVisible();
  await check("City with a restaurant card");
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(page.getByText(/© OpenStreetMap contributors/)).toBeInViewport({ ratio: 1 }); // The licence has no smallest screen.
  await page.setViewportSize({ width: 1366, height: 625 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/shots/17-city-1366.png" });
  await button("Tour").click();
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: "test-results/shots/18-tour-1366.png" });

  expect([...new Set(found)]).toEqual([]);
});
