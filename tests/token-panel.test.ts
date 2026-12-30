import { expect, test } from "vitest";
import { assertValidPanelConfig } from "@takazudo/zdtp";
import { createPreviewTokenPanelConfig } from "@takazudo/zudo-sg/token-tweak";
import { tabs } from "../src/config/preview-token-panel-tabs";
import { UI_TOKEN_VARIANTS as variants } from "../src/styleguide/token-manifest";

const config = createPreviewTokenPanelConfig({ tabs, variants });
const [color, palette, spacing, font, size] = config.tabs;

test("scoped panel writes exactly the unique editable root declarations", () => {
  assertValidPanelConfig(config);
  const items = config.tabs.flatMap((t) =>
    t.tiers.flatMap((tier) => tier.items),
  );
  expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  expect(items.map((i) => i.cssVar).sort()).toEqual(
    variants
      .filter((v) => !v.readonly)
      .map((v) => v.cssVar)
      .sort(),
  );
  for (const source of items) {
    const rows = variants.filter((v) => v.cssVar === source.cssVar);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ selector: ":root", readonly: false });
  }
  for (const name of ["--spacing-zui-ui-inset", "--size-zui-ui-control"]) {
    const rows = variants.filter((v) => v.cssVar === name);
    expect(rows).toHaveLength(3);
    expect(rows.every((v) => v.readonly)).toBe(true);
    expect(rows.map((v) => v.value)).toEqual(
      ["standard", "compact", "standard"].map(
        (mode) => "var(" + name.replace("-ui-", "-ui-" + mode + "-") + ")",
      ),
    );
  }
});

test("color slots resolve independently to the exact live palette reference", () => {
  expect(palette.id).toBe("palette");
  expect(palette.colorExtras).toBeUndefined();
  expect(palette.tiers.map((t) => t.id)).toEqual([
    "zui-neutral",
    "zui-brand",
    "zui-blue",
    "zui-green",
    "zui-gold",
    "zui-red",
  ]);
  expect(color.id).toBe("color");
  const [tier] = color.tiers;
  expect(tier.semantic).toBe(true);
  expect(tier.referencesRamps).toEqual(
    palette.tiers.map((t) => ({ tab: "palette", tier: t.id })),
  );
  const defaults = color.colorExtras!.semanticDefaults!;
  expect(Object.keys(defaults).sort()).toEqual(
    tier.items.map((i) => i.id).sort(),
  );
  expect(tier.items).toHaveLength(72);
  for (const item of tier.items) {
    expect(item.type.kind).toBe("color");
    const [group, id] = item.default.split(":");
    expect(defaults[item.id]).toEqual({
      ref: { tab: "palette", tier: group, item: id },
    });
    const step = palette.tiers
      .find((t) => t.id === group)!
      .items.find((i) => i.id === id)!;
    const source = variants.find((v) => v.cssVar === item.cssVar)!;
    const alias = variants.find(
      (v) => source.value === "var(" + v.cssVar + ")",
    )!;
    expect(alias).toMatchObject({
      group: "legacy",
      readonly: true,
      value: "var(" + step.cssVar + ")",
    });
    const role = item.cssVar.replace(/-(light|dark)$/, "");
    expect(
      variants.find((v) => v.cssVar === role)!.value.replace(/\s/g, ""),
    ).toBe("light-dark(var(" + role + "-light),var(" + role + "-dark))");
  }
});

test("spacing and specimens have typed controls and matching units", () => {
  expect(spacing.tiers.map((t) => t.items.length)).toEqual([3, 3, 1]);
  for (const tier of spacing.tiers) {
    expect(tier.preview).toBe("bar");
    for (const item of tier.items)
      expect(item.type).toMatchObject({
        kind: "length",
        unit: tier.id === "paragraph" ? "em" : "rem",
      });
  }
  expect(font.tiers.map((t) => t.preview)).toEqual([
    "family",
    "size",
    "size",
    "line-height",
  ]);
  expect(
    size.tiers.every((t) => t.preview === "bar" || t.preview === "radius"),
  ).toBe(true);
});
