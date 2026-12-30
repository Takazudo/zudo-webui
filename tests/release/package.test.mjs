import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  encode,
  paths,
  target,
  version,
  checkChain,
  notesDigest,
  hash,
  intent,
} from "../../tools/release/contract.mjs";
import {
  temporary,
  assemble,
  archiveDigest,
  checkArchive,
  cleanEnv,
} from "../../tools/release/rehearse.mjs";

const ui = "zudo-webui",
  cli = "create-zudo-webui",
  v = "0.1.0";
const script = resolve("tools/release/rehearse.mjs");
/**
 * @param {string} home
 * @param {string} path
 * @param {string} body
 */
function put(home, path, body) {
  mkdirSync(dirname(join(home, path)), { recursive: true });
  writeFileSync(join(home, path), body);
}
/**
 * @param {string} home
 * @param {string} slug
 */
function fixture(home, slug, extra = {}) {
  const { name, directory } = target(slug);
  const repository = {
    type: "git",
    url: "git+https://github.com/Takazudo/zudo-webui.git",
    directory,
  };
  put(
    home,
    directory + "/package.json",
    encode({
      name,
      version: "0.0.0-dev",
      repository,
      scripts: { prepack: "exit 1", postinstall: "exit 1" },
      ...extra,
    }),
  );
  put(home, directory + "/index.js", "export const ok = true;\n");
}
test("pinned npm: two offline package rehearsals per version, dependency order, committed manifest parity", () =>
  temporary((home) => {
    const cwd = join(home, "repo");
    mkdirSync(cwd);
    /**
     * @param {string} bin
     * @param {...string} args
     */
    const run = (bin, ...args) =>
      execFileSync(bin, args, {
        cwd,
        env: cleanEnv(home),
        encoding: "utf8",
        stdio: "pipe",
      });
    /** @param {...string} args */
    const git = (...args) =>
      run(
        "git",
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.invalid",
        ...args,
      );
    const commit = () => {
      git(
        "add",
        "packages",
        "notes",
        ...(git("status", "--short").includes("contract/") ? ["contract"] : []),
      );
      git("commit", "-qm", "fixture");
    };
    /**
     * @param {string} slug
     * @param {string} mode
     */
    const command = (slug, mode) =>
      run(process.execPath, script, "--package", slug, mode, v);
    git("init", "-q");
    fixture(cwd, ui);
    fixture(cwd, cli, { dependencies: { [target(ui).name]: v } });
    git("add", "packages");
    git("commit", "-qm", "fixture");
    const notes = "## English\nFirst package\n## 日本語\n初版\n";
    const before = git("rev-parse", "HEAD").trim();
    put(cwd, paths(cli, v).notes, notes);
    commit();
    assert.throws(() => command(cli, "--prepare"), /release webui first/);
    git("switch", "-qc", "release", before);
    for (const slug of [ui, cli]) {
      const source = git("rev-parse", "HEAD").trim();
      const files = paths(slug, v);
      put(cwd, files.notes, notes);
      commit();
      command(slug, "--prepare");
      const raw = readFileSync(join(cwd, files.manifest), "utf8");
      const row = JSON.parse(raw);
      assert.equal(row.previous, null);
      assert.equal(row.source, source);
      assert.equal(row.notes, hash(notes));
      assert.equal(row.files, 2);
      assert.equal(row.webui?.version, slug === cli ? v : undefined);
      commit();
      const evidence = JSON.parse(command(slug, "--verify"));
      assert.equal(evidence.runtime.npm, "11.21.3");
      assert.equal(evidence.runtime.node, "v26.15.0");
      assert.equal(evidence.runtime.execPath, process.execPath);
      assert.equal(evidence.manifest, hash(raw));
      assert.equal(evidence.integrity, row.integrity);
      assert.equal(git("status", "--short"), "");
    }
  }));
test("reject wrong name, repository directory, publish config, foreign dependency", () => {
  for (const extra of [
    { name: "@takazudo/other" },
    { repository: { directory: "." } },
    { publishConfig: { tag: "other" } },
    { tag: "other" },
    { dependencies: { other: "file:../wrong" } },
  ]) {
    temporary((home) => {
      fixture(home, ui, extra);
      assert.throws(
        () => assemble(home, ui, v, home),
        /^(AssertionError.*: )?(name|repository|unsafe package settings|registry dependency required)\b/,
      );
    });
  }
});
test("pinned npm: archive changes and reused candidates cannot pass", () =>
  temporary((home) => {
    fixture(home, ui);
    const { raw, receipt } = assemble(home, ui, v, home);
    checkMutation(raw, receipt);
  }));

test("altered bytes and candidate reuse fail without invoking npm", () => {
  const raw = Buffer.from("fixture");
  checkMutation(raw, {
    ...target(ui),
    ...archiveDigest(raw),
    candidate: hash("old"),
  });
});
/**
 * @param {Buffer} raw
 * @param {{name:string,directory:string,candidate:string,sha256:string,integrity:string,size:number}} receipt
 */
function checkMutation(raw, receipt) {
  checkArchive(raw, receipt);
  raw[2] ^= 1;
  assert.throws(() => checkArchive(raw, receipt));
  const first = { ...receipt, slug: ui, version: v, previous: null };
  const next = {
    ...first,
    previous: v,
    version: "0.1.1",
    candidate: hash("new"),
  };
  assert.equal(checkChain([first, next], ui), next.version);
  for (const bad of [
    { version: "0.0.1" },
    { previous: null },
    { candidate: first.candidate },
    { slug: cli },
  ])
    assert.throws(() => checkChain([first, { ...next, ...bad }], ui));
}
test("stable versions, bilingual notes and two exact additions only", () => {
  for (const bad of [
    "01.0.0",
    "1.1",
    "v1.2.3",
    "1.0.0-rc",
    "2.0.0+build",
    "../0.1.0",
  ])
    assert.throws(() => version(bad));
  for (const bad of [
    "",
    "## English\nhello",
    "## English\nhello\n## 日本語\nhello",
  ])
    assert.throws(() => notesDigest(bad));
  const files = Object.values(paths(ui, v)).map((path) => ({
    path,
    status: "A",
  }));
  assert.deepEqual(intent(files), { slug: ui, version: v });
  for (const bad of [
    [files[0]],
    [...files, { path: "README.md", status: "A" }],
    [{ ...files[0], status: "D" }, files[1]],
    [{ ...files[0], path: paths(cli, v).notes }, files[1]],
  ])
    assert.throws(() => intent(bad));
  assert.equal(intent([{ path: "pages/index.tsx", status: "M" }]), null);
});
