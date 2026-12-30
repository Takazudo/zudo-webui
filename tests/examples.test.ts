import { test, expect } from "vitest";
import { artwork, motifs, palettes } from "../src/examples/art";
import {
  pages,
  siteTree,
  chapters,
  documentsById,
  library,
  posts,
} from "../src/examples/fixtures";

test("authored palette and generation parameters alone determine SVG bytes", () => {
  const variants = new Set<string>();
  for (const i of motifs.keys())
    for (const j of palettes.keys()) {
      const output = artwork(27, 4, i, j);
      expect(output).toBe(artwork(27, 4, i, j));
      expect(output).not.toBe(artwork(28, 4, i, j));
      expect(output).not.toMatch(/currentColor|var\(|light-dark/);
      expect(output).toContain('width="1200" height="800"');
      variants.add(output);
    }
  expect(variants.size).toBe(24);
});
test("seven pages, three articles and a ten-node site with centered parents", () => {
  expect(chapters).toHaveLength(7);
  expect(
    library.flatMap((group) => group.children?.map((node) => node.label)),
  ).toEqual(chapters.map(([title]) => title));
  expect(posts).toHaveLength(3);
  expect(pages).toHaveLength(10);
  expect(siteTree("demo")[0].children).toHaveLength(3);
  for (const node of pages) {
    const children = pages.filter((child) => child.parent === Number(node.id));
    if (!children.length) continue;
    expect(node.y).toBe((children[0].y + children.at(-1)!.y) / 2);
    expect(children.every((child) => child.x - node.x === 238)).toBe(true);
  }
});

test("each selectable section and page has its own draft source", () => {
  const rows = library.flatMap((section) => [
    section,
    ...(section.children ?? []),
  ]);
  expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  for (const row of rows) {
    const [title, body] = documentsById[Number(row.id)];
    expect(title).toBe(row.label);
    expect(body.trim()).not.toBe("");
  }
});
