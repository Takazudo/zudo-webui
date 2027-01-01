import assert from "node:assert/strict";
import test from "node:test";
import { hash, notesDigest } from "../../tools/release/contract.mjs";
import {
  draftBody,
  revision,
  sameRelease,
} from "../../tools/release/guards.mjs";

const row = { name: "@fixture/ui", slug: "ui", version: "0.1.0" };
const notes = "## English\nCafé  \n## 日本語\n導入\n";
const draft = draftBody(row, notes, "a".repeat(40));
const stored = {
  ...draft,
  id: 1,
  node_id: "fixture",
  assets: [],
  published_at: null,
  author: { login: "github-actions[bot]", id: 41898282 },
  created_at: "2026-12-31T01:00:00Z",
  updated_at: "2026-12-31T01:00:00Z",
};
const published = {
  ...draft,
  draft: false,
  id: 1,
  node_id: "fixture",
  assets: [],
};

test("GitHub editor round trip: 23 CRLF pairs in a 1959-byte response preserve 1936 approved bytes", () => {
  const prefix = "## English\n" + "An example\n".repeat(20) + "## 日本語\n導入";
  const approved = prefix + "x".repeat(1935 - Buffer.byteLength(prefix)) + "\n";
  const returned = approved.replaceAll("\n", "\r\n");
  assert.equal(Buffer.byteLength(approved), 1936);
  assert.equal(Buffer.byteLength(returned), 1959);
  assert.equal(returned.match(/\r\n/g)?.length, 23);
  const expected = Object.freeze({ ...published, body: approved });
  const result = Object.freeze({ ...published, body: returned });
  sameRelease(result, expected);
  assert.equal(notesDigest(expected.body), hash(approved));
  assert.notEqual(hash(result.body), hash(approved));
  assert.throws(() => notesDigest(returned));
  assert.throws(() => sameRelease(expected, result));
});

test("draft revision and published readbacks accept LF, CRLF and mixed line endings only", () => {
  const initial = revision(stored, draft);
  for (const body of [
    notes,
    notes.replaceAll("\n", "\r\n"),
    notes.replace("\n", "\r\n"),
  ]) {
    assert.deepEqual(revision({ ...stored, body }, draft), initial);
    sameRelease({ ...published, body }, published);
  }
  for (const body of [
    undefined,
    null,
    42,
    notes.replace("\n", "\r"),
    notes + "\r",
    notes.replace("\n", "\r\r\n"),
    notes.slice(0, -1),
    notes + "\n",
    " " + notes,
    notes.replace("  ", " "),
    notes.replace("  ", "\t"),
    notes.replace("Café", "Cafe\u0301"),
    notes.replace("導入", "変更"),
    notes.replace("\n", "\u2028"),
    "\uFEFF" + notes,
  ]) {
    assert.throws(() => revision({ ...stored, body }, draft));
    assert.throws(() => sameRelease({ ...published, body }, published));
  }
  assert.throws(
    () => sameRelease({ body: "a\rb" }, { body: "a\rb" }),
    /lone CR/,
  );
});

test("CRLF tolerance cannot change other release fields", () => {
  const body = notes.replaceAll("\n", "\r\n");
  for (const change of [
    { draft: true },
    { prerelease: true },
    { id: 2 },
    { node_id: "other" },
    { assets: [{}] },
    { target_commitish: "b".repeat(40) },
    { name: published.name + "\r\n" },
    { tag_name: "other" },
  ])
    assert.throws(() =>
      sameRelease({ ...published, body, ...change }, published),
    );
});
