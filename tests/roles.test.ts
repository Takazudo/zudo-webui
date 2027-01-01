import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { names } from "../src/styleguide/inputs.mjs";
import * as manifest from "../src/styleguide/token-manifest";
import { bindPortalScope } from "../src/config/portal";

const raw = readFileSync("src/styles/ui-tokens.css", "utf8");
const vars = new Map(
  Array.from(
    raw.matchAll(/(--[\w-]+):\s*([^;]+);/g),
    (m) => [m[1], m[2]] as const,
  ),
);
test("every base declaration appears once in the dashboard", () => {
  const rows = [
    ...manifest.UI_PALETTE_COLORS,
    ...manifest.UI_COLOR_TOKENS,
    ...manifest.UI_SPACING_TOKENS,
    ...manifest.UI_FONT_TOKENS,
    ...manifest.UI_SIZE_TOKENS,
  ];
  expect(rows.map((row) => row.cssVar).sort()).toEqual([...names].sort());
  expect(names.length).toBe(vars.size);
  expect(names.length).toBeGreaterThan(100);
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
for (const theme of ["light", "dark"]) {
  function resolve(name: string): string {
    const value = vars.get(name)!;
    if (value.startsWith("#")) return value;
    const refs = Array.from(value.matchAll(/var\((--[\w-]+)\)/g), (m) => m[1]);
    return resolve(refs.at(theme === "dark" ? -1 : 0)!);
  }
  function contrast(a: string, b: string) {
    const [lo, hi] = [a, b]
      .map((role) => luminance(resolve("--color-zui-" + role)))
      .sort((x, y) => x - y);
    return (hi + 0.05) / (lo + 0.05);
  }
  const pairs = [
    ...[
      "default",
      "busy",
      "neutral",
      "progress",
      "disabled",
      "info",
      "success",
      "warning",
      "danger",
      "error",
    ].map((role) => [role, role + "-bg"]),
    ...["primary", "unread", "selection", "destructive"].map((role) => [
      "on-" + role,
      role,
    ]),
    ["on-primary", "primary-hover"],
    ["on-destructive", "destructive-hover"],
    ...["bg", "panel", "document", "canvas"].flatMap((bg) =>
      ["fg", "muted", "link"].map((role) => [role, bg]),
    ),
    ...["hover", "pressed", "selection"].map((bg) => ["fg", bg]),
  ];
  test.each(pairs)(theme + " text %s / %s", (a, b) =>
    expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5),
  );
  const edges = ["bg", "panel", "selection"].flatMap((bg) =>
    ["field-border", "focus", "primary"].map((role) => [role, bg]),
  );
  test.each(edges)(theme + " control %s / %s", (a, b) =>
    expect(contrast(a, b)).toBeGreaterThanOrEqual(3),
  );
  console.log(
    theme,
    "minimum text and boundary contrast",
    ...[pairs, edges].map((list) =>
      Math.min(...list.map(([a, b]) => contrast(a, b))).toFixed(3),
    ),
  );
}
test("portal reads theme and density independently, tracks changes and restores the target", async () => {
  const parent = document.createElement("section"),
    opener = document.createElement("button"),
    target = document.createElement("dialog");
  parent.dataset.theme = "dark";
  opener.dataset.density = "compact";
  target.dataset.theme = "light";
  parent.append(opener);
  const dispose = bindPortalScope(opener, target);
  expect(target.dataset.theme).toBe("dark");
  expect(target.dataset.density).toBe("compact");
  parent.dataset.theme = "light";
  opener.dataset.density = "standard";
  await new Promise((done) => setTimeout(done, 10));
  expect(target.dataset.theme).toBe("light");
  expect(target.dataset.density).toBe("standard");
  dispose();
  expect(target.dataset.density).toBeUndefined();
  expect(target.dataset.theme).toBe("light");
});

test("every branch of the base token graph terminates at a declared value", () => {
  function visit(name: string, path: string[]) {
    if (path.includes(name))
      throw Error("cycle: " + [...path, name].join(" → "));
    const value = vars.get(name);
    if (!value) throw Error("unknown: " + name);
    for (const [, next] of value.matchAll(/var\((--[\w-]+)/g)) {
      visit(next, [...path, name]);
    }
  }
  for (const name of names) visit(name, []);
  for (const row of manifest.UI_TOKEN_VARIANTS) {
    for (const [, next] of row.value.matchAll(/var\((--[\w-]+)/g)) {
      visit(next, [row.cssVar]);
    }
  }
});

test("legacy palette aliases are separate from the stable, ordered ramps", () => {
  const aliases = Array.from(
    raw.matchAll(/(--palette-zui-[\w-]+): var\((--palette-zui-[\w-]+)\);/g),
  );
  expect(aliases.length).toBe(46);
  expect(new Set(aliases.map((m) => m[1])).size).toBe(aliases.length);
  expect(aliases.map((m) => m[2]).sort()).toEqual(
    manifest.UI_PALETTE_COLORS.map((c) => c.cssVar).sort(),
  );
  for (const [, legacy, step] of aliases) {
    expect(
      manifest.UI_COLOR_TOKENS.find((row) => row.cssVar === legacy),
    ).toMatchObject({
      group: "legacy",
      readonly: true,
      default: "var(" + step + ")",
    });
    expect(
      manifest.UI_PALETTE_COLORS.some((row) => row.cssVar === legacy),
    ).toBe(false);
  }
  const families = ["neutral", "brand", "blue", "green", "gold", "red"];
  expect(manifest.UI_TOKEN_GROUPS.palette.map((group) => group.id)).toEqual(
    families.map((family) => "zui-" + family),
  );
  for (const group of manifest.UI_TOKEN_GROUPS.palette) {
    expect(manifest.UI_PALETTE_COLORS.some((c) => c.group === group.id)).toBe(
      true,
    );
    let prior = 1;
    manifest.UI_PALETTE_COLORS.filter((c) => c.group === group.id).forEach(
      (c, i) => {
        expect(c.cssVar).toBe("--palette-" + group.id + "-" + i);
        const current = luminance(c.value);
        expect(current).toBeLessThanOrEqual(prior);
        prior = current;
      },
    );
  }
  expect(vars.get("--palette-zui-brand-4")).toBe("#895629");
  expect(vars.get("--palette-zui-brand-3")).toBe("#ae8556");
});
