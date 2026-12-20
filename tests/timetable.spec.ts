import { expect, test } from "@playwright/test";

test("mess menu and timetable upload drive the concierge, and neither claims to be Swiggy data", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => /^https?:/.test(r.url()) && !r.url().startsWith("http://localhost:3000") && outside.push(r.url()));
  const chat = page.getByRole("region", { name: "Concierge" });
  const menu = page.getByRole("region", { name: "Mess menu" });
  const timetable = page.getByRole("region", { name: "Timetable" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  await page.goto("/");
  await button("Post-lab lunch").click();
  await expect(chat.getByText("Mess radar: Himalaya Mess is weak today")).toBeVisible();
  await expect(menu.getByText("CAMPUS DATA", { exact: true })).toBeVisible();
  await expect(menu.getByText("No main dish")).toBeVisible();
  for (const meal of ["breakfast", "lunch", "snacks", "dinner"]) await expect(menu.getByText(meal, { exact: true })).toBeVisible();
  await menu.getByRole("button", { name: "Sarayu" }).click();
  await expect(menu.getByRole("definition").nth(1)).toHaveText("Veg pulao, Kadai paneer, Raita, Salad"); // Lunch, without "No main dish".
  await page.screenshot({ path: "test-results/shots/19-mess-menu.png" });

  await button("Quiz night").click();
  await expect(chat.getByText(/CS6015 Quiz 2/).first()).toBeVisible();
  await button("Upload your timetable").click();
  await expect(timetable.getByRole("status")).toHaveText("Ingested 3 quiz dates, 1 exam date and this week's mess menu.");
  await expect(timetable.getByText("SIMULATED", { exact: true })).toBeVisible();
  await expect(timetable.getByRole("listitem")).toHaveCount(6);
  await expect(chat.getByText("FROM YOUR TIMETABLE", { exact: true })).toBeVisible();
  await expect(chat.getByText(/Next: MA2040 Quiz 1/)).toBeVisible();
  for (const panel of [menu, timetable]) await expect(panel.getByText(/^(LIVE|REPLAYED)$/)).toHaveCount(0);
  await page.screenshot({ path: "test-results/shots/20-timetable.png" });

  await chat.getByRole("button", { name: "Cold coffee under ₹100" }).click();
  await expect(page.getByRole("region", { name: "Instamart pool" })).toBeVisible();

  await page.reload();
  await expect(chat.getByText("FROM YOUR TIMETABLE", { exact: true })).toBeVisible();
  expect(outside).toEqual([]);
});
