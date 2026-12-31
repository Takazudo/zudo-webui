import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  flow,
  git,
  main,
  owner,
  repo,
  repositoryId,
} from "../../tools/release/contract.mjs";
import {
  checkNpmVersion,
  npmCliPath,
  npmEntry,
  temporary,
} from "../../tools/release/runtime.mjs";

test("package name and declared version precede the independent CLI probe", () => {
  const unexpected = () => assert.fail("unapproved CLI executed");
  assert.throws(
    () => checkNpmVersion("other", "11.21.3", unexpected),
    /expected npm package/,
  );
  assert.throws(
    () => checkNpmVersion("npm", "11.19.1", unexpected),
    /npm package version/,
  );
  assert.throws(
    () => checkNpmVersion("npm", "11.21.3", () => "11.19.1"),
    /npm executable version/,
  );
  assert.equal(
    checkNpmVersion("npm", "11.21.3", () => "11.21.3"),
    "11.21.3",
  );
});

test("runtime preflight uses only the npm bundled with the running Node", () => {
  const sibling = join(dirname(process.execPath), "npm");
  const result = spawnSync(process.execPath, ["tools/release/runtime.mjs"], {
    encoding: "utf8",
    env: { PATH: "" },
  });
  if (!existsSync(sibling)) {
    assert.equal(result.status, 1);
    assert.match(result.stderr, /expected Node v26\.15\.0 with npm 11\.21\.3/);
    assert(result.stderr.includes(sibling));
    assert.match(result.stderr, /PATH fallback disabled/);
    return;
  }
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    node: "v26.15.0",
    execPath: process.execPath,
    npm: "11.21.3",
    cli: join(
      dirname(process.execPath),
      "../lib/node_modules/npm/bin/npm-cli.js",
    ),
  });
});

test("missing CI and publisher event paths stop before any release work", () => {
  for (const script of ["ci", "pipeline"]) {
    const result = spawnSync(
      process.execPath,
      ["tools/release/" + script + ".mjs", "gate"],
      { encoding: "utf8", env: { GITHUB_JOB: "gate" } },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /missing or malformed GITHUB_EVENT_PATH/);
  }
});

test("non-release gate exits before npm, policy and remote access", () =>
  temporary((home) => {
    const sha = git("rev-parse", "HEAD");
    const eventPath = join(home, "event.json");
    writeFileSync(
      eventPath,
      JSON.stringify({
        repository: {
          id: repositoryId,
          full_name: repo,
          private: false,
          fork: false,
        },
        before: sha,
        after: sha,
        ref: main,
        created: false,
        deleted: false,
        forced: false,
      }),
    );
    const result = spawnSync(
      process.execPath,
      ["tools/release/pipeline.mjs", "gate"],
      {
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          HOME: home,
          GITHUB_JOB: "gate",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_ACTIONS: "true",
          RUNNER_ENVIRONMENT: "github-hosted",
          GITHUB_REPOSITORY: repo,
          GITHUB_REPOSITORY_ID: String(repositoryId),
          GITHUB_REPOSITORY_OWNER_ID: String(owner.id),
          GITHUB_EVENT_NAME: "push",
          GITHUB_REF: main,
          GITHUB_SHA: sha,
          GITHUB_WORKFLOW_SHA: sha,
          GITHUB_WORKFLOW_REF: repo + "/" + flow + "@" + main,
          GITHUB_RUN_ATTEMPT: "1",
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /HOLD — no release changes/);
  }));

test("missing main base SHA cannot be treated as a non-release", () =>
  temporary((home) => {
    const path = join(home, "event.json");
    writeFileSync(path, JSON.stringify({ pull_request: { base: {} } }));
    for (const event of ["push", "pull_request"]) {
      const result = spawnSync(process.execPath, ["tools/release/ci.mjs"], {
        encoding: "utf8",
        env: {
          GITHUB_EVENT_NAME: event,
          GITHUB_BASE_REF: "main",
          GITHUB_REF: main,
          GITHUB_EVENT_PATH: path,
        },
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /missing main base SHA/);
    }
  }));

test("bootstrap rejects a different job before touching the runtime", () => {
  const result = spawnSync(process.execPath, ["tools/release/bootstrap.mjs"], {
    encoding: "utf8",
    env: { GITHUB_JOB: "gate", PATH: "" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /prepare job only/);
});

test("an unrelated npm executable or redirected npm link is never probed", () => {
  for (const target of [
    "wrapper",
    "../other/bin/npm-cli.js",
    "../lib/node_modules/npm/bin/npm-cli.js",
  ]) {
    temporary((home) => {
      const bin = join(home, "bin");
      mkdirSync(bin);
      const node = join(bin, "node");
      writeFileSync(node, "fixture");
      const npm = join(bin, "npm");
      if (target === "wrapper") {
        writeFileSync(npm, "#!/bin/sh\necho 11.21.3\n");
        assert.throws(() => npmEntry(node), /unrecognized mise npm shim/);
      } else {
        const entry = join(bin, target);
        mkdirSync(dirname(entry), { recursive: true });
        writeFileSync(entry, 'console.log("11.21.3")');
        symlinkSync(target, npm);
        assert.throws(
          () => npmEntry(node),
          target.includes("other") ? /unexpected npm link/ : /npm CLI entry/,
        );
      }
    });
  }
});

test("the standard Node link resolves only to the bundled JavaScript entry", () =>
  temporary((home) => {
    const bin = join(home, "bin");
    const node = join(bin, "node");
    const cli = join(home, "lib/node_modules/npm/bin/npm-cli.js");
    mkdirSync(bin);
    mkdirSync(dirname(cli), { recursive: true });
    writeFileSync(node, "fixture");
    writeFileSync(cli, "layout fixture");
    symlinkSync("../lib/node_modules/npm/bin/npm-cli.js", join(bin, "npm"));
    assert.equal(npmCliPath(node), cli);
  }));

test("a standard npm link cannot redirect the package root", () =>
  temporary((home) => {
    const bin = join(home, "bin");
    const modules = join(home, "lib/node_modules");
    mkdirSync(bin);
    mkdirSync(modules, { recursive: true });
    mkdirSync(join(home, "other/bin"), { recursive: true });
    writeFileSync(join(bin, "node"), "fixture");
    writeFileSync(join(home, "other/bin/npm-cli.js"), "fixture");
    symlinkSync(join(home, "other"), join(modules, "npm"));
    symlinkSync("../lib/node_modules/npm/bin/npm-cli.js", join(bin, "npm"));
    assert.throws(() => npmEntry(join(bin, "node")), /npm CLI target/);
  }));
