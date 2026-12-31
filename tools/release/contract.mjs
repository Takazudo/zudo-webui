import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, lstatSync } from "node:fs";

export const repo = "Takazudo/zudo-webui";
export const repositoryId = 1513536111;
export const owner = { login: "Takazudo", id: 128233 };
export const flow = ".github/workflows/publish-webui.yml";
export const main = "refs/heads/main";
export const targets = new Map([
  ["zudo-webui", "packages/webui"],
  ["create-zudo-webui", "packages/create-zudo-webui"],
]);

/**
 * @param {string | Buffer} value
 * @param {string} algo
 * @param {"hex" | "base64"} encoding
 */
export const hash = (value, algo = "sha256", encoding = "hex") =>
  createHash(algo).update(value).digest(encoding);
/** @param {unknown} v */
export const encode = (v) => JSON.stringify(v, null, 2) + "\n";
/** @param {...string} args */
export const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8" }).trimEnd();
/**
 * @param {Record<string, unknown>} actual
 * @param {Record<string, unknown>} expected
 */
export function same(actual, expected) {
  for (const key of Object.keys(expected))
    assert.deepEqual(actual[key], expected[key], key);
}
/** @param {string} slug */
export function target(slug) {
  const directory = targets.get(slug);
  assert(directory, "unknown package");
  return { name: "@takazudo/" + slug, directory };
}
/** @param {string} v */
export function version(v) {
  assert(
    typeof v === "string" &&
      /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v),
    "stable semver",
  );
  const parts = v.split(".").map(Number);
  assert(v.length <= 256 && parts.every(Number.isSafeInteger), "semver range");
  return parts;
}
/**
 * @param {string} a
 * @param {string} b
 */
export function compare(a, b) {
  const x = version(a),
    y = version(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
/**
 * @param {string} slug
 * @param {string} v
 */
export function paths(slug, v) {
  target(slug);
  version(v);
  return {
    notes: `notes/${slug}/${v}.md`,
    manifest: `contract/releases/${slug}/${v}.json`,
  };
}
/** @param {string} notes */
export function notesDigest(notes) {
  const sections = /^## English\n([\s\S]+)\n## 日本語\n([\s\S]+)$/.exec(notes);
  assert(
    sections &&
      notes.length < 50000 &&
      !notes.includes("\r") &&
      notes.match(/^## /gm)?.length === 2 &&
      /[a-zA-Z]/.test(sections[1]) &&
      /[ぁ-んァ-ン一-龯]/.test(sections[2]),
    "bilingual notes",
  );
  return hash(notes);
}
/** @param {Array<{path:string,status:string}>} files */
export function intent(files) {
  const releasePath = /^(notes|contract\/releases)(\/|$)/;
  if (!files.some((f) => releasePath.test(f.path))) return null;
  const match = files
    .map((f) => /^contract\/releases\/([^/]+)\/([^/]+)\.json$/.exec(f.path))
    .find(Boolean);
  assert(
    match && files.length === 2 && files.every((f) => f.status === "A"),
    "two additions only",
  );
  const [, slug, v] = match;
  assert.deepEqual(
    files.map((f) => f.path).sort(),
    Object.values(paths(slug, v)).sort(),
  );
  return { slug, version: v };
}
/** @param {string} base */
export function changes(base, head = "HEAD") {
  assert.match(base, /^[0-9a-f]{40}$/);
  const output = git(
    "diff",
    "--name-status",
    "--no-renames",
    "-z",
    base,
    head,
    "--",
  ).split("\0");
  const files = [];
  for (let i = 0; i < output.length - 1; i += 2)
    files.push({ status: output[i], path: output[i + 1] });
  return files;
}
/**
 * @param {Array<{version:string,candidate:string}>} rows
 * @param {string} slug
 */
export function checkChain(rows, slug) {
  const seen = new Set();
  let previous = null;
  for (const row of rows) {
    same(row, { slug, ...target(slug), previous });
    version(row.version);
    assert(!previous || compare(row.version, previous) > 0, "version order");
    assert.match(row.candidate, /^[0-9a-f]{64}$/);
    assert(!seen.has(row.candidate), "candidate reuse");
    seen.add(row.candidate);
    previous = row.version;
  }
  return previous;
}
/** @param {string} slug */
export function history(slug, revision = "HEAD") {
  const root = "contract/releases/" + slug;
  const names = git("ls-tree", "-rz", "--name-only", revision, "--", root)
    .split("\0")
    .filter(Boolean);
  const rows = names
    .map((name) => {
      const raw = git("show", revision + ":" + name);
      const row = JSON.parse(raw);
      assert.equal(name, paths(slug, row.version).manifest);
      assert.equal(raw, encode(row).trimEnd());
      return row;
    })
    .sort((a, b) => compare(a.version, b.version));
  checkChain(rows, slug);
  return rows;
}
/** @param {string} path */
export function readFile(path) {
  assert(existsSync(path) && lstatSync(path).isFile(), path);
  return readFileSync(path, "utf8");
}
/** @param {string} base */
export function candidate(base) {
  const release = intent(changes(base));
  if (!release) return null;
  const { slug, version: v } = release;
  const { notes, manifest } = paths(slug, v);
  for (const file of [notes, manifest]) {
    assert.match(git("ls-tree", "HEAD", "--", file), /^100644 blob /);
    assert.equal(
      hash(readFile(file)),
      hash(execFileSync("git", ["show", "HEAD:" + file])),
    );
  }
  const raw = readFile(manifest);
  const row = JSON.parse(raw);
  assert.equal(raw, encode(row));
  same(row, {
    ...release,
    ...target(slug),
    source: base,
    notes: notesDigest(readFile(notes)),
  });
  const prior = history(slug, base);
  checkChain([...prior, row], slug);
  return row;
}

/** @param {string} key */
export function requiredEnv(key) {
  const value = process.env[key];
  assert(value && value.trim() === value, "missing or malformed " + key);
  return value;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
/** @param {unknown} value */
export function object(value) {
  assert(isObject(value), "expected JSON object");
  return value;
}
