import host from "../playwright.config";
export default {
  ...host,
  testDir: ".",
  testMatch: "examples.spec.ts",
  webServer: { ...host.webServer, cwd: process.cwd() },
};
