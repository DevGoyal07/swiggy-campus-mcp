import { expect, test } from "@playwright/test";

const CAMERAS = ["Campus overview", "Jamuna hostel", "Main gate locker", "Dineout strip"];

test("four figures move on the map, cheaply, and are marked as simulated", async ({ page }) => {
  await page.goto("/");
  const map = page.getByRole("region", { name: "Campus map" });
  const canvas = map.locator("canvas");
  await expect(canvas).toHaveAttribute("data-figures", /^\S+ \S+ \S+ \S+$/);
  await expect(map.getByText("SIMULATED PEOPLE", { exact: true })).toBeVisible();
  const spots = async () => (await canvas.getAttribute("data-figures"))!.split(" ");
  const before = await spots();
  await expect.poll(async () => (await spots()).filter((s, i) => s !== before[i]).length).toBe(4);
  for (const camera of CAMERAS) {
    await page.getByRole("button", { name: camera, exact: true }).click();
    await page.waitForTimeout(1_800); // The camera glides into place.
    await page.screenshot({ path: `test-results/shots/30-map-${CAMERAS.indexOf(camera)}.png` });
    const cost = await canvas.evaluate((el) => ({ calls: Number((el as HTMLElement).dataset.drawCalls), triangles: Number((el as HTMLElement).dataset.triangles) }));
    console.log(camera, JSON.stringify(cost));
    expect(cost.calls).toBeLessThan(100);
    expect(cost.triangles).toBeLessThan(150_000);
  }
});

test("people stand still for viewers who prefer less motion", async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("/");
  const canvas = page.getByRole("region", { name: "Campus map" }).locator("canvas");
  await expect(canvas).toHaveAttribute("data-figures", /\S/);
  const before = await canvas.getAttribute("data-figures");
  await page.getByRole("button", { name: "Jamuna hostel" }).click();
  await page.waitForTimeout(700);
  expect(await canvas.getAttribute("data-figures")).toBe(before);
  await page.close();
});

test("at 1920 the map is larger, the side panels are not smaller, and no map label is cropped", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  const map = page.getByRole("region", { name: "Campus map" });
  const wire = page.getByRole("region", { name: "MCP wire inspector" });
  const size = async (name: string) => (await page.getByRole("region", { name, exact: true }).boundingBox())!;
  await expect(map.locator("canvas")).toBeVisible();
  expect((await size("Concierge")).width).toBe(400);
  expect((await size("WingCart")).width).toBe(430);
  const large = await size("Campus map");
  console.log("Map at 1920:", JSON.stringify(large));
  expect(large.width).toBeGreaterThan(1_026); // Its size before was 1026 by 713.
  expect(large.height).toBeGreaterThan(790);

  for (const camera of CAMERAS) {
    await page.getByRole("button", { name: camera, exact: true }).click();
    await page.waitForTimeout(1_800);
    const cropped = await map.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll<HTMLElement>("[data-map-label]")].filter((l) => l.style.visibility === "visible").map((l) => ({ text: l.textContent, at: l.getBoundingClientRect() }))
        .filter(({ at }) => at.left < box.left || at.right > box.right || at.top < box.top || at.bottom > box.bottom).map((l) => l.text);
    });
    expect(cropped, camera).toEqual([]);
  }

  // Opening a call gives the inspector room to read it, and closing it gives the map back its space.
  await map.getByRole("button", { name: "Cafe Coffee Day" }).or(map.getByRole("button", { name: "Pizza Dough" })).first().click();
  await expect(wire.locator("summary").first()).toBeVisible();
  await wire.locator("summary").first().click();
  await expect.poll(async () => (await size("MCP wire inspector")).height).toBeGreaterThan(300);
  await page.screenshot({ path: "test-results/shots/31-wire-open.png" });
  await wire.locator("summary").first().click();
  await expect.poll(async () => (await size("Campus map")).height).toBe(large.height);
});
