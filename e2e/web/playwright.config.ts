import { defineConfig, devices } from "@playwright/test";

const port = 8765;
export default defineConfig({
  testDir: ".",
  outputDir: "../../.verify/web/playwright",
  reporter: "line",
  use: { baseURL: `http://127.0.0.1:${port}`, ...devices["iPhone 15"], browserName: "chromium" },
  webServer: {
    command: `python3 -m http.server ${port} --bind 127.0.0.1 --directory ${process.env.DIST}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "ignore",
  },
});
