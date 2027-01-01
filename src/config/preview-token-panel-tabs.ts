import { migratePaletteJSON } from "./preview-token-panel-import.ts";
import type { ColorClusterExtras, TabConfig, TierConfig } from "@takazudo/zdtp";
import { buildUiTokenTabs } from "@takazudo/zudo-sg/token-dashboard";
import * as tokens from "../styleguide/token-manifest.ts";

const generated = buildUiTokenTabs({
  paletteColors: tokens.UI_PALETTE_COLORS,
  colorTokens: tokens.UI_COLOR_TOKENS,
  spacingTokens: tokens.UI_SPACING_TOKENS,
  fontTokens: tokens.UI_FONT_TOKENS,
  sizeTokens: tokens.UI_SIZE_TOKENS,
  groups: tokens.UI_TOKEN_GROUPS,
  variants: tokens.UI_TOKEN_VARIANTS,
});

// SG generates ui-* tabs for host specs. zdtp reserves color and palette
// for its semantic selector and grouped ramp editor respectively.
function tab(id: string): TabConfig {
  const source = generated.find((t) => t.id === "ui-" + id);
  if (!source) throw Error("Missing token tab " + id);
  return { ...source, id };
}

const palette = tab("palette");
const ramps = new Map(
  palette.tiers.flatMap((tier) =>
    tier.items.map(
      (item) =>
        [
          item.cssVar,
          { tab: palette.id, tier: tier.id, item: item.id },
        ] as const,
    ),
  ),
);

// Legacy names are read-only references, never extra palette steps.
// Resolve them only for the editor, leaving the public CSS cascade intact.
function referencedName(value: string) {
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  if (!name) throw Error("Expected a palette reference: " + value);
  return name;
}
for (const alias of tokens.UI_COLOR_TOKENS.filter(
  (row) => row.group === "legacy",
)) {
  const step = ramps.get(referencedName(alias.default));
  if (!step || !alias.readonly)
    throw Error("Invalid swatch alias " + alias.cssVar);
  ramps.set(alias.cssVar, step);
}

// One semantic tier with two independent slots per role. CSS light-dark()
// chooses the slot locally, including inside nested theme boundaries.
const color = tab("color");
const semantic = color.tiers.find((tier) => tier.id === "semantic");
if (!semantic) throw Error("Missing semantic colors");
const semanticDefaults: NonNullable<ColorClusterExtras["semanticDefaults"]> =
  {};
const tier: TierConfig = {
  ...semantic,
  semantic: true,
  referencesRamps: palette.tiers.map(({ id }) => ({
    tab: palette.id,
    tier: id,
  })),
  items: semantic.items.map((item) => {
    const ref = ramps.get(referencedName(item.default));
    if (!ref) throw Error("Unknown palette reference for " + item.cssVar);
    semanticDefaults[item.id] = { ref };
    return {
      ...item,
      type: { kind: "color" },
      default: ref.tier + ":" + ref.item,
    };
  }),
};

export const tabs: TabConfig[] = [
  {
    ...color,
    tiers: [tier],
    colorExtras: {
      id: "zui",
      baseRoles: {},
      baseDefaults: {},
      defaultShikiTheme: "github-dark",
      colorSchemes: {},
      panelSettings: { colorScheme: "default", colorMode: false },
      semanticDefaults,
    },
  },
  palette,
  tab("spacing"),
  tab("font"),
  tab("size"),
];

// SG 0.16.8 has no pre-import callback. Normalize only the preview panel's
// JSON field before ZDTP reads it. The converted document remains visible
// for review, and nothing is applied until the user chooses Load.
if (typeof document !== "undefined") {
  document.addEventListener(
    "input",
    (event) => {
      const field = event.target;
      if (
        !(field instanceof HTMLTextAreaElement) ||
        !field.matches(
          'dialog.sg-preview-design-token-panel-modal[data-design-token-panel-modal-variant="import"] textarea',
        )
      )
        return;
      const next = migratePaletteJSON(field.value);
      if (next !== field.value) field.value = next;
    },
    true,
  );
}
