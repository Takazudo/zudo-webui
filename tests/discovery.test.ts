// @vitest-environment node
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { test, expect } from "vitest";

test("one independently owned story and sheet per directory, stable on regeneration", () => {
  const fixture = mkdtempSync(join(process.cwd(), "node_modules/.zui-test-"));
  try {
    const paths = [
      "tree",
      "tree-item",
      "button",
      "button-menu",
      "notice",
      "dialog",
      "icons",
      "motion",
    ];
    for (const dir of ["scripts", "src/styles", ...paths.map((p) => "ui/" + p)])
      mkdirSync(join(fixture, dir), { recursive: true });
    for (const file of [
      "scripts/inputs.mjs",
      "scripts/styles.mjs",
      "src/styles/ui-tokens.css",
      "zudo-sg.config.mjs",
    ])
      copyFileSync(file, join(fixture, file));
    for (const path of paths) {
      const base = join(fixture, "ui", path, path);
      writeFileSync(
        base + ".stories.tsx",
        'export default {title:"' +
          path +
          '"};export const Demo={name:"Example",render:()=> <div/>};',
      );
      writeFileSync(base + ".css", "." + path + "{display:block}");
    }
    function build() {
      execFileSync(process.execPath, ["scripts/styles.mjs"], { cwd: fixture });
      execFileSync(
        join(process.cwd(), "node_modules/.bin/zudo-sg"),
        ["gen-registry"],
        { cwd: fixture },
      );
      return ["src/styleguide/sg-registry.ts", "src/styles/components.css"].map(
        (p) => readFileSync(join(fixture, p), "utf8"),
      );
    }
    const result = build();
    expect(build()).toEqual(result);
    for (const path of paths) {
      expect(result[0]).toContain("ui/" + path + "/" + path + ".stories.tsx");
      expect(result[1]).toContain("ui/" + path + "/" + path + ".css");
    }
  } finally {
    rmSync(fixture, { recursive: true });
  }
}, 20000);
