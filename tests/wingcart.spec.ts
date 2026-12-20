import { expect, test } from "@playwright/test";

test("several dishes each, in an ordinary food pool", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`));
  const cart = page.getByRole("region", { name: "WingCart" });
  const food = page.getByRole("region", { name: "Food pool" });
  const picker = page.getByRole("dialog");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });

  await page.goto("/");
  await button("Shawarma under ₹200").click();
  await food.getByRole("button", { name: /^(Join|Start) pool$/ }).first().click();
  await expect(button("Pay ₹174 to lock")).toBeVisible();

  // A second pick from the same restaurant is added, not swapped.
  await food.getByRole("button", { name: "Add dish" }).first().click();
  await expect(cart.getByText("Your 2 dishes")).toBeVisible();
  await expect(button("Pay ₹319 to lock")).toBeVisible(); // 125 + 145 + 49

  // More of the same, and something else from the menu.
  await button("Add Veg Shawarma Roll").click();
  await expect(button("Pay ₹444 to lock")).toBeVisible();
  await button("One less Veg Shawarma Roll").click();
  await button("One less Chicken Shawarma Roll").click();
  await button("Add another dish").click();
  await expect(picker.getByText("REPLAYED MENU")).toBeVisible();
  await picker.getByRole("button", { name: "Add Egg Fried Rice" }).click();
  await page.screenshot({ path: "test-results/shots/21-dishes.png" });
  await picker.getByRole("button", { name: "Add 1 dish, ₹275" }).click();
  await expect(picker).toHaveCount(0);
  await button("Pay ₹449 to lock").click();

  // After paying, only the new dishes are held.
  await cart.getByRole("button", { name: "Invite Devansh" }).click();
  await expect(cart.getByText("Notified Devansh")).toBeVisible();
  await expect(cart.getByText("SIMULATED NOTIFICATION")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/24-notified.png" });
  await expect(cart.getByText("Devansh joined")).toBeVisible();
  await expect(cart.getByText("Notified Devansh")).toHaveCount(0);
  await page.screenshot({ path: "test-results/shots/25-joined.png" });
  await button("Add dishes as Devansh").click();
  await expect(picker.getByText("SIMULATED FRIEND")).toBeVisible();
  await expect(picker.getByText(/chicken|egg|fish|prawn/i)).toHaveCount(0); // Devansh is vegetarian.
  await picker.getByRole("button", { name: "Add Veg Pulao" }).click();
  await picker.getByRole("button", { name: "Add 1 dish, ₹230" }).click();
  await expect(cart.getByRole("list", { name: "People in this pool" }).getByRole("listitem").filter({ hasText: "Devansh" })).toContainText(/Veg Shawarma Roll.*Veg Pulao/);

  // Dishes plus the pool fee, for each person and for everyone.
  const split = cart.getByRole("region", { name: "Split the bill" });
  await expect(split.getByText("SIMULATED SPLIT")).toBeVisible();
  const paise = async (text: string | null) => Math.round(Number(text!.replace(/[₹,]/g, "")) * 100);
  const owes = await Promise.all((await split.getByTestId(/^owes-/).allTextContents()).map(paise));
  const fee = await paise(await page.getByTestId("campus-price").textContent());
  await expect(page.getByTestId("owes-stu_arjun")).toHaveText(`₹${400 + fee / 100}`);
  await expect(page.getByTestId("owes-stu_devansh")).toHaveText(`₹${355 + fee / 100}`);
  await expect(page.getByTestId("split-total")).toContainText(`₹${owes.reduce((a, b) => a + b, 0) / 100}`);

  // The ₹1000 limit is shown before anyone is charged.
  await button("Add more dishes for you").click();
  await picker.getByRole("button", { name: "Add Fish Biryani" }).click();
  await expect(picker.getByText(/^Room left under the ₹1000 limit/)).toHaveClass(/font-bold/);
  await expect(picker.getByRole("button", { name: /^Add 1 dish/ })).toBeDisabled();
  await page.screenshot({ path: "test-results/shots/22-limit.png" });
  await button("Close dishes").click();
  await page.screenshot({ path: "test-results/shots/23-pool.png" });

  // Dispatch returns to the top, where the refund is, however far the split was scrolled.
  await page.getByTestId("split-total").scrollIntoViewIfNeeded();
  await button(/^Dispatch for [2-4]$/).click();
  await button("Confirm dispatch").click();
  await expect(page.getByTestId("refund")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("owes-stu_devansh")).toHaveText(`\u20b9${355 + fee / 100}`);
  expect(problems).toEqual([]);
});
