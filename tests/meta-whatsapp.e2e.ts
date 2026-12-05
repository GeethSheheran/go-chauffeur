import { test, expect, type Page, type Locator } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

async function calls(page: Page, command: string) {
  return page.evaluate((command) => {
    const browser = window as Window & { metaTestCalls?: unknown[][] };
    return (browser.metaTestCalls ?? []).filter((entry) => entry[0] === command);
  }, command);
}

async function handoff(page: Page, button: Locator) {
  const opened = page.waitForEvent("popup");
  await button.click();
  const popup = await opened;
  await popup.waitForLoadState();
  expect(popup.url()).toMatch(/^https:\/\/wa.me\//);
  await popup.close();
}

test.beforeEach(async ({ context, baseURL }) => {
  // Exercise the real production hostname guard using local HTML/assets only.
  await context.route("https://gochauffeur.lk/**", async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `${baseURL}${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
  await context.route("https://connect.facebook.net/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.metaTestCalls = [...window.fbq.queue];
      window.fbq.callMethod = (...args) => window.metaTestCalls.push(args);`,
  }));
  await context.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp handoff" }));
});

test("header WhatsApp tracks once on Home and Destinations, including mobile", async ({ page }, info) => {
  await page.goto("https://gochauffeur.lk/");
  await page.getByRole("button", { name: "Cookie settings", exact: true }).click();
  await page.getByRole("button", { name: "Accept cookies", exact: true }).click();
  await expect.poll(() => calls(page, "trackSingle")).toHaveLength(1);
  for (const [index, path] of ["/", "/destinations"].entries()) {
    const mobile = info.project.name === "mobile";
    if (path !== "/") {
      if (mobile) await page.getByRole("button", { name: "Open navigation" }).click();
      const nav = page.getByRole("navigation", { name: mobile ? "Mobile navigation" : "Main navigation", exact: true });
      await nav.getByRole("link", { name: "Destinations", exact: true }).click();
      await expect(page).toHaveURL(`https://gochauffeur.lk${path}`);
      await expect.poll(() => calls(page, "trackSingle")).toHaveLength(2);
    }
    if (mobile) await page.getByRole("button", { name: "Open navigation" }).click();
    const container = mobile ? page.locator("#mobile-menu") : page.locator(".site-header");
    await handoff(page, container.getByRole("button", { name: "Chat on WhatsApp", exact: true }));
    expect(await calls(page, "trackCustom")).toEqual(
      Array.from({ length: index + 1 }, () => ["trackCustom", "WhatsAppClick", { placement: "header" }]),
    );
  }
  await page.getByRole("button", { name: "Cookie settings", exact: true }).click();
  await page.getByRole("button", { name: "Decline cookies", exact: true }).click();
  if (info.project.name === "mobile") await page.getByRole("button", { name: "Open navigation" }).click();
  const container = info.project.name === "mobile" ? page.locator("#mobile-menu") : page.locator(".site-header");
  await handoff(page, container.getByRole("button", { name: "Chat on WhatsApp", exact: true }));
  expect(await calls(page, "trackCustom")).toHaveLength(2);
});

test("ride planner tracks only the final validated WhatsApp handoff", async ({ page }) => {
  await page.goto("https://gochauffeur.lk/");
  await page.getByRole("button", { name: "Cookie settings", exact: true }).click();
  await page.getByRole("button", { name: "Accept cookies", exact: true }).click();
  await expect.poll(() => calls(page, "trackSingle")).toHaveLength(1);
  const review = page.getByRole("button", { name: "Review my ride", exact: true });
  await page.getByLabel("Travellers", { exact: true }).fill("0");
  await expect(review).toBeDisabled();
  expect(await calls(page, "trackCustom")).toEqual([]);
  await page.getByLabel("Travellers", { exact: true }).fill("2");
  await review.click();
  expect(await calls(page, "trackCustom")).toEqual([]);
  await handoff(page, page.locator(".enquiry-dialog").getByRole("link", { name: "Send to WhatsApp" }));
  expect(await calls(page, "trackCustom")).toEqual([
    ["trackCustom", "WhatsAppClick", { placement: "ride_planner" }],
  ]);
  expect(await calls(page, "trackSingle")).toHaveLength(1);
});
