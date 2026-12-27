import host from "../playwright.config";
export default {
  ...host,
  testDir: ".",
  testMatch: "docs.spec.ts",
  workers: 1, // The copy assertions share the system clipboard.
  webServer: { ...host.webServer, cwd: process.cwd() },
};
