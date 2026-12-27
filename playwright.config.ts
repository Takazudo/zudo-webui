import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  use: {
    baseURL: "http://127.0.0.1:4398",
    locale: "ja",
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  },
  webServer: {
    command: "python3 -m http.server 4398 --bind 127.0.0.1 --directory dist",
    url: "http://127.0.0.1:4398/",
    stdout: "ignore",
    stderr: "ignore",
  },
  workers: 2,
});
