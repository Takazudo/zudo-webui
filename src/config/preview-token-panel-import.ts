import type { TabConfig } from "@takazudo/zdtp";
import {
  UI_COLOR_TOKENS,
  UI_PALETTE_COLORS,
  UI_TOKEN_VARIANTS,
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

const writable = new Map(
  UI_TOKEN_VARIANTS.filter((row) => !row.readonly).map((row) => [
    row.cssVar,
    row.category,
  ]),
);

// The previous host grouped generic tabs by their original tier. ZDTP's
// exporter also flattens those same tiers under raw. Keep unsupported
// entries in the original tab so Analyze can still report them.
function takeLegacy(
  tabs: Record<string, unknown>,
  id: string,
  tier: string,
  accepts: (name: string) => boolean,
) {
  const old = tabs[id];
  const values = new Map<string, string>();
  if (!record(old)) return values;
  for (const group of [tier, "raw"]) {
    const entries = old[group];
    if (!record(entries)) continue;
    for (const [name, value] of Object.entries(entries)) {
      if (!accepts(name) || typeof value !== "string" || !value.trim())
        continue;
      values.set(name, value);
      delete entries[name];
    }
    if (!Object.keys(entries).length) delete old[group];
  }
  if (!Object.keys(old).length) delete tabs[id];
  return values;
}

// Only a whole var() can be represented as a single ramp reference. The
// fallback is irrelevant for a defined swatch, but may contain nested commas
// and functions. Keep unknown names, invalid syntax and compound values intact.
function referenceName(value: string) {
  const css = value
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, "");
  const head = /^var\([\t\n\f\r ]*(--[\w-]+)[\t\n\f\r ]*([,)])/i.exec(css);
  if (!head || !css.endsWith(")")) return;
  if (head[2] === ")") return head[0] === css ? head[1] : undefined;
  if (globalThis.CSS?.supports && !CSS.supports("color", value)) return;

  // CSS.supports accepts expressions containing more than one component.
  // Require the final ')' to close this var(), including for empty fallbacks.
  const stack: string[] = [];
  let quote = "";
  for (let i = head[0].length; i < css.length - 1; i++) {
    const c = css[i];
    if (c === "\\") {
      if (++i === css.length - 1) return;
    } else if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "/" && css[i + 1] === "*") return;
    else if (c === "(") stack.push(")");
    else if (c === "[") stack.push("]");
    else if (c === "{") stack.push("}");
    else if (")]}".includes(c)) {
      if (stack.pop() !== c) return;
    } else if (!stack.length && (c === ";" || c === "!")) return;
  }
  if (!quote && !stack.length) return head[1];
}

function mapping(value: string) {
  const name = referenceName(value);
  const step = UI_PALETTE_COLORS.find((item) => item.cssVar === name);
  return step
    ? { ref: { tab: "palette", tier: step.group, item: step.id } }
    : { literal: value };
}

// ZDTP matches generic tabs by id before looking at the CSS names. Translate
// before Analyze, leaving tab selection, Load, merge and Undo to the panel.
export function migratePaletteJSON(text: string): string {
  if (!text.includes('"ui-')) return text;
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
  let changed = false;
  const roles: Record<string, unknown> = {};
  const aliasValues = new Map<string, string>();
  for (const [id, group] of [
    ["palette", "swatches"],
    ["spacing", "rhythm"],
    ["font", "type"],
    ["size", "metrics"],
  ] as const) {
    const source = "ui-" + id;
    if (!record(tabs[source]) && !(id === "font" && record(tabs["ui-text"])))
      continue;
    const current = tabs[id] === undefined ? {} : tabs[id];
    if (!record(current)) return text;
    const raw = current.raw === undefined ? {} : current.raw;
    if (!record(raw)) return text;
    const old = takeLegacy(tabs, source, group, (name) =>
      id === "palette"
        ? legacyPalette.tiers[0].items.some((item) => item.cssVar === name)
        : writable.get(name) === id,
    );
    // The shipped host used ui-font. Only accept text tokens under ui-text.
    if (id === "font") {
      const textEntries = takeLegacy(
        tabs,
        "ui-text",
        "text",
        (name) => name.startsWith("--text-") && writable.get(name) === "font",
      );
      for (const [name, value] of textEntries)
        if (!old.has(name)) old.set(name, value);
    }
    if (!old.size) continue;
    changed = true;
    const restored: Record<string, string> = {};
    for (const [name, value] of old) {
      if (id === "palette" && aliases.some((item) => item.cssVar === name)) {
        aliasValues.set(name, value);
        // A former swatch alias can affect several independent mode slots.
        for (const role of UI_COLOR_TOKENS) {
          if (role.group === "semantic" && referenceName(role.default) === name)
            roles[role.cssVar] = mapping(value);
        }
      } else if (
        !Object.values(current).some(
          (tier) => record(tier) && Object.hasOwn(tier, name),
        )
      ) {
        restored[name] = value;
      }
    }
    if (Object.keys(restored).length)
      tabs[id] = { ...current, raw: { ...restored, ...raw } };
  }

  // Resolve in cascade order regardless of JSON key order: swatch fallback,
  // explicit legacy role, then an explicit current-format semantic mapping.
  const explicit = takeLegacy(
    tabs,
    "ui-color",
    "roles",
    (name) => writable.get(name) === "color",
  );
  for (const [name, value] of explicit) {
    const target = referenceName(value);
    const alias = aliases.find((item) => item.cssVar === target);
    roles[name] = mapping(
      alias ? (aliasValues.get(alias.cssVar) ?? alias.default) : value,
    );
  }
  if (Object.keys(roles).length) {
    const color = tabs.color === undefined ? {} : tabs.color;
    if (!record(color)) return text;
    const semantic = color.semantic === undefined ? {} : color.semantic;
    if (!record(semantic)) return text;
    data.$schema = "zudo-design-tokens/v3";
    tabs.color = { ...color, semantic: { ...roles, ...semantic } };
    changed = true;
  }
  return changed ? JSON.stringify(data, null, 2) : text;
}
