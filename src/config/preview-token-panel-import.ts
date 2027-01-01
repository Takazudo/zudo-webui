import type { TabConfig } from "@takazudo/zdtp";
import {
  UI_COLOR_TOKENS,
  UI_PALETTE_COLORS,
} from "../styleguide/token-manifest.ts";

// Schema for reading pre-grouping exports only. Never register these entries
// with the live editor or the iframe write policy.
const aliases = UI_COLOR_TOKENS.filter((item) => item.group === "legacy");
export const legacyPalette: TabConfig = {
  id: "ui-palette",
  label: "Palette",
  tiers: [
    {
      id: "swatches",
      label: "基本色",
      items: [...UI_PALETTE_COLORS, ...aliases].map((item) => ({
        id: item.id,
        cssVar: item.cssVar,
        label: item.label,
        type: { kind: "color" },
        default: "value" in item ? item.value : item.default,
      })),
    },
  ],
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ZDTP matches generic tabs by id before looking at the CSS names. Translate
// before Analyze, leaving tab selection, Load, merge and Undo to the panel.
export function migratePaletteJSON(text: string): string {
  if (!text.includes(legacyPalette.id)) return text;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return text;
  }
  if (
    !record(data) ||
    !record(data.tabs) ||
    (data.$schema !== "zudo-design-tokens/v2" &&
      data.$schema !== "zudo-design-tokens/v3")
  )
    return text;
  const tabs = data.tabs;
  const old = tabs[legacyPalette.id];
  if (!record(old)) return text;
  const palette = tabs.palette === undefined ? {} : tabs.palette;
  const color = tabs.color === undefined ? {} : tabs.color;
  if (!record(palette) || !record(color)) return text;
  const raw = palette.raw === undefined ? {} : palette.raw;
  const semantic = color.semantic === undefined ? {} : color.semantic;
  if (!record(raw) || !record(semantic)) return text;

  // A numbered color and its former alias may have independent overrides.
  // Preserve the alias's effect on every consuming mode, never the alias as
  // a writable variable. Explicit current-format edits take precedence.
  const numbers: Record<string, string> = {};
  const roles: Record<string, unknown> = {};
  let changed = false;
  for (const group of ["swatches", "raw"]) {
    const entries = old[group];
    if (!record(entries)) continue;
    for (const { cssVar } of legacyPalette.tiers[0].items) {
      const value = entries[cssVar];
      if (typeof value !== "string" || !value.trim()) continue;
      const alias = aliases.find((item) => item.cssVar === cssVar);
      if (!alias) {
        if (
          !Object.values(palette).some(
            (tier) => record(tier) && Object.hasOwn(tier, cssVar),
          )
        )
          numbers[cssVar] = value;
      } else {
        const step = UI_PALETTE_COLORS.find(
          (item) => value === "var(" + item.cssVar + ")",
        );
        const mapping = step
          ? { ref: { tab: "palette", tier: step.group, item: step.id } }
          : { literal: value };
        for (const role of UI_COLOR_TOKENS) {
          if (
            role.group === "semantic" &&
            role.default === "var(" + cssVar + ")"
          )
            roles[role.cssVar] = mapping;
        }
      }
      delete entries[cssVar];
      changed = true;
    }
    if (!Object.keys(entries).length) delete old[group];
  }
  if (!changed) return text;
  if (!Object.keys(old).length) delete tabs[legacyPalette.id];
  if (Object.keys(numbers).length)
    tabs.palette = { ...palette, raw: { ...numbers, ...raw } };
  if (Object.keys(roles).length) {
    data.$schema = "zudo-design-tokens/v3";
    tabs.color = { ...color, semantic: { ...roles, ...semantic } };
  }
  return JSON.stringify(data, null, 2);
}
