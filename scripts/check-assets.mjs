// Use the same local Workers runtime as the pinned deployment CLI. Never
// contact a Cloudflare account or run a user Worker to test static assets.
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import config from "../cloudflare.config.ts";
import { moves } from "./routes.mjs";

const cf = createRequire(
  realpathSync("tools/deploy/node_modules/cf/package.json"),
);
const { Miniflare } = cf("miniflare");
const { name, compatibilityDate, assets } = config.worker;
const runtime = new Miniflare({
  telemetry: { enabled: false },
  enableDevRegistry: false,
  workers: [
    {
      // Miniflare requires a script. Fail if a path ever reaches it.
      legacy: {
        serviceWorkerScript:
          "addEventListener('fetch', e => e.respondWith(Response.error()))",
      },
      config: {
        name,
        compatibilityDate,
        assets: { ...assets, directory: "dist", hasUserWorker: false },
      },
    },
  ],
});
const get = (path) =>
  runtime.dispatchFetch("http://localhost" + path, { redirect: "manual" });
try {
  for (const [from, to] of moves) {
    for (const path of [from, from.slice(0, -1)]) {
      const response = await get(path + "?ref=bookmark");
      assert.equal(response.status, 301, path);
      const location = new URL(
        response.headers.get("location"),
        "http://localhost",
      );
      assert.equal(
        location.href,
        "http://localhost" + to + "?ref=bookmark",
        path,
      );
    }
    const target = await get(to);
    assert.equal(target.status, 200, to);
    assert.equal(
      await target.text(),
      readFileSync("dist" + to + "index.html", "utf8"),
      to,
    );
  }
  for (const path of ["/recipes/", "/recipes/release/", "/unknown/"]) {
    const missing = await get(path);
    assert.equal(missing.status, 404, path);
    assert.equal(
      await missing.text(),
      readFileSync("dist/404.html", "utf8"),
      path,
    );
  }
  console.log(
    moves.size * 2,
    "Worker redirects, destinations and 404s verified",
  );
} finally {
  await runtime.dispose();
}
