import { test, expect } from "@playwright/test";

test("GoChat collects details, replies despite storage failure, and offers WhatsApp on the first follow-up", async ({ page }) => {
  const requests: Record<string, string>[] = [];
  await page.route("**/api/chat", async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 503, body: "Unavailable" });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Decline cookies" }).click();
  const launcher = page.getByRole("button", { name: "Chat with GoChauffeur" });
  await launcher.click();
  const dialog = page.locator("#floating-chat");
  if (!test.info().project.use.isMobile) {
    await page.getByRole("button", { name: "Start chat", exact: true }).hover();
    await expect(page.getByRole("button", { name: "Start chat", exact: true })).toHaveCSS("background-color", "rgb(66, 184, 90)");
  }
  await page.getByLabel("Your name").fill("Test Traveller");
  await page.getByLabel("Phone number").fill("123");
  await page.getByRole("button", { name: "Start chat", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("valid phone number");
  await page.getByLabel("Phone number").fill("+94 77 123 4567");
  await page.getByRole("button", { name: "Start chat", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("I’m GoChat!");
  await expect(page.locator(".chat-bubble-visitor")).toHaveCount(0);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  const input = page.getByRole("textbox", { name: "Your message", exact: true });
  await input.fill("We arrive at 6pm.");
  await input.press("Enter");
  await expect(dialog.getByRole("heading", { name: "GoChat", exact: true })).toBeVisible();
  await expect(dialog.locator(".chat-online")).toContainText("Online");
  await expect(page.getByRole("log")).toContainText("For a quicker response");
  await expect(page.getByRole("log")).not.toContainText("We appreciate your patience!");
  await expect(page.getByRole("link", { name: "Chat with our team" })).toBeVisible();
  await input.fill("Can we speak to someone now?");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  const whatsapp = page.getByRole("link", { name: "Chat with our team" }).last();
  await expect(whatsapp).toBeVisible();
  const url = new URL((await whatsapp.getAttribute("href"))!);
  expect(url.hostname).toBe("wa.me");
  expect(url.searchParams.get("text")).toContain("We arrive at 6pm.");
  expect(url.searchParams.get("text")).toContain("Name: Test Traveller");
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[0]).toMatchObject({ from_name: "Test Traveller", phone: "+94 77 123 4567", message: "", message_type: "New enquiry" });
  expect(requests[2]).toMatchObject({ message: "Can we speak to someone now?", message_type: "Follow-up", conversation_id: requests[0].conversation_id });
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry message" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send message", exact: true })).toBeDisabled();
  expect(page.context().pages()).toHaveLength(1);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(launcher).toBeFocused();
  await launcher.click();
  await expect(page.getByRole("log")).toContainText("We arrive at 6pm.");
});
