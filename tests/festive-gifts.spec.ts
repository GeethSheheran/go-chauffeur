import { expect, test } from "@playwright/test";

test("3D gift flies to the center, opens, and restores keyboard focus", async ({ page }, testInfo) => {
  test.setTimeout(45000);
  await page.goto("/");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Decline cookies" }).click();
  const gifts = page.getByRole("button", { name: /Open festive gift/ });
  await expect(gifts).toHaveCount(3, { timeout: 15000 });
  await expect(gifts.first().locator('[data-renderer="three"] canvas')).toBeVisible();
  await gifts.first().click();
  const offer = page.getByRole("dialog", { name: /Your festive/ });
  const flight = page.locator("[data-gift-flight]");
  await expect(flight).toHaveAttribute("data-ready", "true");
  await expect(flight.locator('[data-renderer="three"] canvas')).toBeVisible();
  await expect(flight).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  const bounds = await flight.boundingBox();
  const viewport = page.viewportSize()!;
  expect(bounds!.width).toBeGreaterThan(250);
  expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThan(2);
  expect(Math.abs(bounds!.y + bounds!.height / 2 - viewport.height / 2)).toBeLessThan(2);
  await expect(offer.locator("[data-offer-card]")).toBeVisible();
  await expect(flight).toHaveCount(0);
  await expect(offer.getByText("UNWRAP YOUR NEXT JOURNEY")).toHaveCount(0);
  await expect(offer.getByText("Our team will confirm", { exact: false })).toHaveCount(0);
  await expect(offer.locator(".whatsapp-icon")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("christmas-offer.png") });
  await expect(offer.getByRole("link", { name: "Claim Christmas offer" })).toHaveAttribute("href", /https:\/\/wa.me\/\d+\?text=.*festive/);
  await page.keyboard.press("Escape");
  await expect(offer).not.toBeVisible();
  await expect(gifts.first()).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("drops vary and sweep away before the next Santa journey", async ({ page }) => {
  test.setTimeout(45000);
  await page.goto("/");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Decline cookies" }).click();
  const santa = page.locator('img[src*="Santa"]');
  const drops = page.locator("[data-gift-drop]");
  await expect(santa).toBeVisible({ timeout: 15000 });
  const models = page.locator('[data-gift-models] [data-renderer="three"] canvas');
  await expect(models).toHaveCount(3);
  // Mark the warmed canvases so a drop cannot silently recreate the renderers.
  await models.evaluateAll((canvases) => canvases.forEach((canvas) => canvas.setAttribute("data-warmed", "true")));
  await expect(drops.first()).toBeVisible({ timeout: 15000 });
  const drive = await santa.evaluate((image) => image.parentElement!.getAnimations().map((animation) => ({ state: animation.playState, duration: animation.effect!.getTiming().duration })));
  expect(drive).toEqual([{ state: "running", duration: 10000 }]);
  const firstX = (await santa.boundingBox())!.x;
  await expect.poll(async () => (await santa.boundingBox())!.x).toBeLessThan(firstX - 20);
  expect(await drops.count()).toBeLessThan(3);
  await expect(drops).toHaveCount(3, { timeout: 10000 });
  await expect(models.locator('xpath=self::*[@data-warmed="true"]')).toHaveCount(3);
  await expect(page.getByText("Open me", { exact: true })).toHaveCount(0);
  const variations = await drops.evaluateAll((elements) => elements.map((element) => ({
    roll: (element as HTMLElement).style.getPropertyValue("--roll"),
    tilt: (element as HTMLElement).style.getPropertyValue("--tilt"),
    duration: (element as HTMLElement).style.getPropertyValue("--fall-duration"),
  })));
  expect(new Set(variations.map((value) => value.roll)).size).toBe(3);
  expect(new Set(variations.map((value) => value.tilt)).size).toBe(3);
  expect(new Set(variations.map((value) => value.duration)).size).toBe(3);
  await expect(drops.first()).toHaveAttribute("data-exiting", "true", { timeout: 15000 });
  // The rightmost drop exits fully before the next one starts.
  await expect.poll(async () => drops.first().evaluate((element) => Number(getComputedStyle(element).opacity)), { intervals: [25] }).toBeLessThan(.05);
  expect(await drops.nth(1).evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(.8);
  const positions = await drops.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().x));
  expect(positions[0]).toBeGreaterThan(positions[1]);
  expect(positions[1]).toBeGreaterThan(positions[2]);
  await expect(drops).toHaveCount(0);
  await expect(santa).not.toBeVisible();
  await expect(santa).toBeVisible({ timeout: 10000 });
  await expect(drops).toHaveCount(0);
});

test("reduced motion skips the flight and keeps gifts accessible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Decline cookies" }).click();
  const gift = page.getByRole("button", { name: "Open festive gift 1", exact: true });
  await expect(gift).toBeVisible();
  await gift.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-offer-card]")).toBeVisible();
  await expect(page.locator("[data-gift-flight]")).toHaveCount(0);
  await page.getByRole("button", { name: "Close festive offer" }).click();
  await expect(gift).toBeFocused();
});

test("the offer remains usable when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      if (String(args[0]).includes("webgl")) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto("/");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Decline cookies" }).click();
  const gift = page.getByRole("button", { name: "Open festive gift 1", exact: true });
  await expect(gift.locator('[data-renderer="fallback"]')).toBeVisible({ timeout: 15000 });
  await gift.click();
  await expect(page.locator("[data-offer-card]")).toBeVisible({ timeout: 10000 });
});
