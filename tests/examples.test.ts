import { readFileSync } from "node:fs";
import { styles } from "../src/examples/styles";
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

test("product fields and rows stay square, comments keep prose spacing beside standard replies", () => {
  const style = document.createElement("style");
  style.textContent =
    [
      "src/styles/ui-tokens.css",
      "src/styles/scopes.css",
      "ui/button/button.css",
    ]
      .map((path) => readFileSync(path, "utf8"))
      .join("\n") + styles;
  const host = document.createElement("div");
  host.className = "ex";
  host.innerHTML = `
    <section class="ex-frame">
      <input type="search"><textarea></textarea><select></select>
      <button class="ex-row">記事</button>
      <div class="ex-tabs"><button>編集</button></div>
      <article class="zui-prose">
        <section class="ex-comments">
          <h2>コメント</h2><p>録音しました。</p><p>聴きました。</p>
          <div class="ex-reply zui-ui" data-density="standard"><button class="zui-button">追加</button></div>
        </section>
      </article>
    </section>`;
  document.head.append(style);
  document.body.append(host);
  try {
    const css = (selector: string) =>
      getComputedStyle(host.querySelector(selector)!);
    for (const density of ["compact", "standard"]) {
      host.querySelector<HTMLElement>(".ex-frame")!.dataset.density = density;
      for (const selector of ["input", "textarea", "select", ".ex-row"])
        expect(css(selector).borderRadius, selector).toBe("0px");
      for (const selector of [".ex-tabs button", ".zui-button"])
        expect(css(selector).borderRadius, selector).toBe("4px");
      expect(css("h2 + p").marginBlockStart).toBe("1em");
      expect(css("p + p").marginBlockStart).toBe("1em");
      expect(css(".ex-reply").marginBlockStart).toBe("0.75rem");
    }
  } finally {
    host.remove();
    style.remove();
  }
});
