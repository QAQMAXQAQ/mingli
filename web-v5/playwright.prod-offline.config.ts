import { defineConfig } from "@playwright/test";
import fs from "node:fs";

const isCI = Boolean(process.env.CI);
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function resolveLocalChannel(): "msedge" | "chrome" | undefined {
  if (isCI || process.env.PW_USE_BUNDLED_CHROMIUM === "1") return undefined;
  if (process.platform === "win32") {
    if (fs.existsSync(edgePath)) return "msedge";
    if (fs.existsSync(chromePath)) return "chrome";
  }
  return undefined;
}

const channel = resolveLocalChannel();

export default defineConfig({
  testDir: "./tests/e2e-prod",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: isCI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4176",
    headless: true,
    viewport: { width: 390, height: 844 },
    ...(channel ? { channel } : {}),
  },
  webServer: {
    command: "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4176 --strictPort",
    url: "http://127.0.0.1:4176",
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
