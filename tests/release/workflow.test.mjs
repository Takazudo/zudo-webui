import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

/** @param {string} path */
const read = (path) => readFileSync(path, "utf8");
test("Codex, Claude and Grok follow one release manual", () => {
  assert.equal(read("AGENTS.md"), read("CLAUDE.md"));
  const manual = read("RELEASE.md");
  for (const name of [
    "l-release",
    "l-make-release",
    "l-release-audit",
    "l-release-recover",
  ]) {
    const path = "/skills/" + name + "/SKILL.md";
    const spec = read(".agents" + path);
    assert(
      spec.includes("name: " + name + "\n") &&
        spec.includes("RELEASE.md") &&
        manual.includes(name),
    );
    for (const folder of [".claude", ".grok"])
      assert.equal(read(folder + path), spec);
  }
});
test("only main push, isolated write jobs and pinned official actions", () => {
  const publisher = read(".github/workflows/publish-webui.yml");
  assert.match(
    publisher,
    /on:\n  push:\n    branches: \[main\]\n\npermissions: \{\}/,
  );
  assert.match(publisher, /cancel-in-progress: false/);
  assert.doesNotMatch(
    publisher,
    /secrets\.|workflow_run|workflow_dispatch|pull_request|persist-credentials: true/,
  );
  const jobs = [
    ...publisher.matchAll(/^  (\w+):\n([\s\S]*?)(?=^  \w+:\n|(?![\s\S]))/gm),
  ].slice(1);
  assert.deepEqual(
    jobs.map((j) => j[1]),
    ["gate", "evidence", "prepare", "claim", "submit", "verify", "finalize"],
  );
  for (const [, name, block] of jobs) {
    assert.equal(
      block.includes("contents: write"),
      ["claim", "finalize"].includes(name),
    );
    assert.equal(block.includes("id-token: write"), name === "submit");
    assert(block.includes("github.run_attempt == '1'"));
    assert(
      block.includes("run: node tools/release/pipeline.mjs " + name + "\n"),
    );
    for (const line of block.split("\n").filter((l) => l.includes("uses:")))
      assert.match(line, /uses: actions\/[a-z-]+@[a-f0-9]{40} /);
  }
  const checks = read(".github/workflows/checks.yml");
  assert.equal(checks.match(/branches: \[main, develop\]/g)?.length, 2);
  assert(checks.includes("node tools/release/ci.mjs"));
  assert(!checks.includes("needs: submit"));
});

test("prepare checks bundled npm before installing the pinned pack tool", () => {
  const workflow = read(".github/workflows/publish-webui.yml");
  const prepare = workflow.split("\n  prepare:\n")[1].split("\n  claim:\n")[0];
  const runs = [...prepare.matchAll(/^        run: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(runs, [
    "node tools/release/bootstrap.mjs",
    "node tools/release/pipeline.mjs prepare",
  ]);
  const setup = prepare.indexOf("node-version: 26.15.0");
  assert(setup >= 0 && setup < prepare.indexOf(runs[0]));
  assert.doesNotMatch(prepare, /\bnpm\s+install\b/);

  const script = read("tools/release/bootstrap.mjs");
  const guard = script.indexOf("const { path: cli, evidence } = pinnedNpm();");
  const install = script.indexOf("execFileSync(");
  const expose = script.indexOf("appendFileSync(");
  assert(guard >= 0 && guard < install && install < expose);
  assert.match(
    script,
    /execFileSync\(\s*process\.execPath,\s*\[\s*cli,\s*"install",\s*"--prefix",\s*prefix,\s*"--ignore-scripts",\s*"--no-audit",\s*"--no-fund",\s*"pnpm@12\.29\.0",?\s*\]/,
  );
});
