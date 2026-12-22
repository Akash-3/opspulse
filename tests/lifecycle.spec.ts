import { test, expect } from "@playwright/test";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import mongoose from "mongoose";
import { once } from "node:events";
import { createDemo } from "../demo-services/index.js";
import { preview, type PreviewServer } from "vite";
const key = randomBytes(32).toString("hex"),
  sim = createDemo(key);
let db: MongoMemoryReplSet,
  app: ReturnType<typeof import("../server/dist/app.js").createApp>,
  web: PreviewServer;
test.beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = key;
  process.env.DEMO_ENABLED = "true";
  process.env.DEMO_KEY = key;
  db = await MongoMemoryReplSet.create({
    binary: { version: "8.0.16", downloadDir: resolve(".cache/mongodb") },
    replSet: { count: 1 },
  });
  process.env.MONGODB_URI = db.getUri("browser");
  await (await import("../server/dist/models.js")).connect();
  sim.listen(4311, "127.0.0.1");
  await once(sim, "listening");
  app = (await import("../server/dist/app.js")).createApp();
  app.server.listen(4000, "127.0.0.1");
  await once(app.server, "listening");
  app.worker.start();
  web = await preview({
    root: resolve("client"),
    preview: { port: 5173, host: "127.0.0.1", strictPort: true },
  });
});
test.afterAll(async () => {
  await web?.close();
  await app?.worker.stop();
  await app?.io.close();
  sim.close();
  await mongoose.disconnect();
  await db?.stop();
});
test("monitoring lifecycle across live tabs", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cap = !!process.env.CAPTURE;
  const shot = async (name: string) => {
    if (cap) {
      await page
        .locator(".notice")
        .click({ timeout: 300 })
        .catch(() => {});
      await page.waitForTimeout(1100);
      await page.screenshot({
        path: "screenshots/" + name + ".png",
        fullPage: true,
      });
    }
  };
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const nav = async (name: string) =>
    page.locator("aside").getByText(name, { exact: true }).click();
  const wait = async (text: string) =>
    expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  await page.goto("/register");
  const email = "demo@example.org",
    password = randomBytes(16).toString("hex");
  await field("Name").fill("Demo workspace");
  await field("Email").fill(email);
  await field("Password").fill(password);
  await click("Create account");
  await wait("Monitoring overview");
  await click("Sign out");
  await field("Email").fill(email);
  await field("Password").fill(password);
  await click("Sign in");
  await wait("Monitoring overview");
  await page
    .getByRole("link", { name: "Add service", exact: true })
    .first()
    .click();
  await page.getByLabel("Use controlled demo endpoint").check();
  await field("Service name").fill("Checkout API");
  await field("Frequency (seconds)").fill("60");
  await click("Save service");
  await wait("Demo controls");
  await click("Edit");
  await field("Slow threshold (ms)").fill("750");
  await click("Save service");
  await wait("Demo controls");
  await expect(page.getByText(/Slow over 750 ms/)).toBeVisible();
  const scenario = async (mode: string) => {
    await field("Scenario").selectOption(mode);
    await click("Apply scenario");
    await wait("Scenario applied · " + mode);
    await click("Check now");
    await wait("Check completed");
  };
  await scenario("healthy");
  await wait("Operational");
  const url = page.url();
  for (const [name, mode] of [
    ["Identity gateway", "healthy"],
    ["Catalog API", "slow"],
    ["Search index", "healthy"],
    ["Billing worker", "healthy"],
  ]) {
    const r = await page.request.post("/api/v1/services", {
      data: { name, demo: true, url: "", interval: 120 },
    });
    expect(r.ok()).toBeTruthy();
    const path = "/api/v1/services/" + (await r.json()).data._id;
    await page.request.post(path + "/demo", { data: { mode } });
    await page.request.post(path + "/checks");
  }
  await scenario("slow");
  await wait("Degraded");
  await scenario("healthy");
  await wait("Operational");
  await shot("service");
  const observer = await context.newPage();
  await observer.goto("/incidents");
  await expect(observer.getByText("Live", { exact: true })).toBeVisible();
  await scenario("outage");
  await wait("Down");
  await expect(observer.locator("main .Open")).toBeVisible();
  await page.locator("main a.item").first().click();
  await wait("Acknowledge");
  await shot("incident");
  await click("Acknowledge");
  await field("Investigation note").fill(
    "Confirmed HTTP 503 from the controlled endpoint.",
  );
  await click("Investigate");
  await wait("Investigating");
  await nav("Dashboard");
  await wait("Service health");
  await shot("dashboard");
  await nav("Services");
  await wait("Catalog API");
  await shot("services");
  await page.goto(url);
  await scenario("recovery");
  await wait("Operational");
  await expect(observer.locator("main .Resolved")).toBeVisible();
  await observer.close();
  await shot("recovered");
  await nav("Notifications");
  await expect(page.getByText(/Service down/)).toBeVisible();
  await expect(page.getByText(/Service recovered/)).toBeVisible();
  await shot("notifications");
  await nav("Analytics");
  await wait("Export CSV");
  await shot("analytics");
  const download = page.waitForEvent("download");
  await click("checks");
  expect((await download).suggestedFilename()).toContain("checks.csv");
  await click("Toggle theme");
  await expect(page.locator(".shell")).toHaveAttribute("data-theme", "dark");
  await nav("Dashboard");
  await wait("Service health");
  await shot("dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/api/v1/docs/");
  await expect(
    page.getByText("OpsPulse API", { exact: false }).first(),
  ).toBeVisible();
  await shot("swagger");
  expect(errors).toEqual([]);
});
