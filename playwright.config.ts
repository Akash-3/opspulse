import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 120000,
  workers: 1,
  use: {
    actionTimeout: 10000,
    baseURL: "http://127.0.0.1:5173",
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 1440, height: 960 },
    video: process.env.CAPTURE
      ? { mode: "on", size: { width: 1440, height: 960 } }
      : "off",
  },
  expect: { timeout: 10000 },
});
