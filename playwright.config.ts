import { defineConfig } from "@playwright/test";

// Uses a locally installed Edge or Chrome (no browser download). Run `npm run build` first.
const channel = process.env.PW_CHANNEL ?? "msedge";
const port = Number(process.env.PW_PORT ?? 3131);

export default defineConfig({
  testDir: "tests/browser",
  timeout: 60_000,
  workers: 2,
  reporter: [["list"], ["json", { outputFile: "reports/browser-results.json" }]],
  use: { baseURL: `http://localhost:${port}`, channel, trace: "off" },
  webServer: { command: `npx next start -p ${port}`, port, reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: "phone-390", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "tablet-768", use: { viewport: { width: 768, height: 1024 } } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 900 } } },
    { name: "projector-1366x768", use: { viewport: { width: 1366, height: 768 } } },
  ],
});
