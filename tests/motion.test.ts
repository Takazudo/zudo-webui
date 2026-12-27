import { expect, test } from "vitest";
import { compatibleShell } from "../ui/motion";
function page() {
  const doc = document.implementation.createHTMLDocument("記事");
  doc.documentElement.lang = "ja";
  doc.body.dataset.motionShell = "v1";
  doc.body.innerHTML = "<main></main>";
  return doc;
}
test("only the title may differ in matching static shells", () => {
  const a = page(),
    b = page();
  b.title = "別の記事";
  expect(compatibleShell(a, b)).toBe(true);
  b.head.append(b.createElement("style"));
  expect(compatibleShell(a, b)).toBe(false);
});
for (const [reason, change] of Object.entries({
  locale: (doc: Document) => {
    doc.documentElement.lang = "en";
  },
  shell: (doc: Document) => {
    doc.body.dataset.motionShell = "v2";
  },
  executable: (doc: Document) =>
    doc.querySelector("main")!.append(doc.createElement("script")),
  ambiguous: (doc: Document) => doc.body.append(doc.createElement("main")),
}))
  test("reject " + reason, () => {
    const b = page();
    change(b);
    expect(compatibleShell(page(), b)).toBe(false);
  });
