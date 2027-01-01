import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import {
  AttestationPending,
  Pending,
  verifyRegistry,
} from "../../tools/release/registry.mjs";
import {
  authorize,
  failedAttempt,
  checkDraft,
  reviewWindow,
  readAttestation,
} from "../../tools/release/recover-ui-010.mjs";
import { hash } from "../../tools/release/contract.mjs";

const repo = "Takazudo/zudo-webui";
const sha = "a".repeat(40);
const original = "4f942b4fd72511eb4a37265922666dc5d9d18ba5";
const path = ".github/workflows/recover-ui-010.yml";
const event = {
  sender: { login: "Takazudo", id: 128233 },
  repository: { id: 1513536111, full_name: repo, private: false, fork: false },
  inputs: {
    reviewed_main: sha,
    confirmation: "FINALIZE 505657089 FOR 53009073685",
  },
};
const env = {
  GITHUB_ACTIONS: "true",
  RUNNER_ENVIRONMENT: "github-hosted",
  GITHUB_JOB: "finalize",
  GITHUB_REPOSITORY: repo,
  GITHUB_REPOSITORY_ID: "1513536111",
  GITHUB_REPOSITORY_OWNER_ID: "128233",
  GITHUB_ACTOR: "Takazudo",
  GITHUB_TRIGGERING_ACTOR: "Takazudo",
  GITHUB_ACTOR_ID: "128233",
  GITHUB_REF: "refs/heads/main",
  GITHUB_SHA: sha,
  GITHUB_WORKFLOW_SHA: sha,
  GITHUB_WORKFLOW_REF: repo + "/" + path + "@refs/heads/main",
  GITHUB_RUN_ID: "1001",
  GITHUB_RUN_NUMBER: "1",
  GITHUB_RUN_ATTEMPT: "1",
  GITHUB_EVENT_NAME: "workflow_dispatch",
};
test("single owner dispatch binds reviewed recovery main, never the original publish or rerun", () => {
  authorize(env, event, sha);
  for (const change of [
    { GITHUB_EVENT_NAME: "push" },
    { GITHUB_EVENT_NAME: "pull_request" },
    { GITHUB_REF: "refs/heads/develop" },
    { GITHUB_SHA: original },
    { GITHUB_WORKFLOW_SHA: original },
    { GITHUB_ACTOR: "someone" },
    { GITHUB_TRIGGERING_ACTOR: "someone" },
    { GITHUB_RUN_NUMBER: "2" },
    { GITHUB_JOB: "submit" },
    { GITHUB_RUN_ATTEMPT: "2" },
    { ACTIONS_ID_TOKEN_REQUEST_URL: "unexpected" },
  ])
    assert.throws(() => authorize({ ...env, ...change }, event, sha));
  for (const change of [
    { inputs: { ...event.inputs, reviewed_main: original } },
    { inputs: { ...event.inputs, confirmation: "FINALIZE" } },
    { repository: { ...event.repository, fork: true } },
    { sender: { ...event.sender, id: 1 } },
  ])
    assert.throws(() => authorize(env, { ...event, ...change }, sha));
  assert.throws(() =>
    authorize(
      { ...env, GITHUB_SHA: original, GITHUB_WORKFLOW_SHA: original },
      { ...event, inputs: { ...event.inputs, reviewed_main: original } },
      original,
    ),
  );
});

test("only the exact failed finalize after successful submit and verification qualifies", () => {
  const run = {
    id: 53009073685,
    workflow_id: 474731928,
    path: ".github/workflows/publish-webui.yml",
    event: "push",
    head_sha: original,
    head_branch: "main",
    status: "completed",
    conclusion: "failure",
    run_attempt: 1,
    head_commit: {
      id: original,
      tree_id: "eadc38d4e7fe7e80a06b50a686ce1a5c2a6acd37",
    },
  };
  const jobs = Object.entries({
    gate: 164134050563,
    evidence: 164134196789,
    prepare: 164135361680,
    claim: 164135613871,
    submit: 164135816108,
    "Verify npm release": 164136010151,
    finalize: 164137184046,
  }).map(([name, id]) => ({
    id,
    name,
    run_id: run.id,
    run_attempt: 1,
    head_sha: original,
    status: "completed",
    conclusion: name === "finalize" ? "failure" : "success",
    steps:
      name === "finalize"
        ? [
            {
              name: "Run node tools/release/pipeline.mjs finalize",
              conclusion: "failure",
            },
          ]
        : [],
  }));
  failedAttempt(run, jobs);
  for (const change of [
    { id: 1 },
    { head_sha: sha },
    { run_attempt: 2 },
    { conclusion: "success" },
    { status: "in_progress" },
  ])
    assert.throws(() => failedAttempt({ ...run, ...change }, jobs));
  for (const change of [
    { id: 7 },
    { run_attempt: 2 },
    { steps: [] },
    { conclusion: "success" },
    { steps: [{ name: "checkout", conclusion: "failure" }] },
  ])
    assert.throws(() =>
      failedAttempt(run, [...jobs.slice(0, -1), { ...jobs[6], ...change }]),
    );
  for (const job of ["submit", "Verify npm release"])
    assert.throws(() =>
      failedAttempt(
        run,
        jobs.map((j) => (j.name === job ? { ...j, conclusion: "failure" } : j)),
      ),
    );
  assert.throws(() => failedAttempt(run, [...jobs.slice(1), jobs[1]]));
});
const expectedDraft = {
  name: "@takazudo/zudo-webui@0.1.0",
  draft: true,
  prerelease: false,
  target_commitish: original,
  tag_name: "zudo-webui-v0.1.0",
  body: "fixture",
};
const draft = {
  ...expectedDraft,
  id: 505657089,
  node_id: "fixture-node",
  assets: [],
  published_at: null,
  created_at: "2026-12-31T00:00:00Z",
  updated_at: "2026-12-31T00:01:00Z",
  author: { login: "github-actions[bot]", id: 41898282 },
};
const fixtureRevision = {
  id: 505657089,
  node: "fixture-node",
  created: "2026-12-31T00:00:00Z",
  updated: "2026-12-31T00:01:00Z",
};
const fixturePin = hash(JSON.stringify(fixtureRevision));

test("the synthetic draft matches its independently pinned revision before each single-field change", () => {
  assert.deepEqual(
    checkDraft(draft, expectedDraft, fixturePin),
    fixtureRevision,
  );
  for (const change of [
    { id: 2 },
    { node_id: "replacement" },
    { created_at: "2026-12-31T00:00:01Z" },
    { updated_at: "2026-12-31T00:01:01Z" },
    { published_at: "2026-12-31T00:01:02Z" },
    { draft: false },
    { prerelease: true },
    { body: "edited" },
    { name: "other" },
    { tag_name: "other" },
    { assets: [{}] },
    { author: { ...draft.author, id: 1 } },
    { author: { ...draft.author, login: "other" } },
    { target_commitish: sha },
  ])
    assert.throws(
      () => checkDraft({ ...draft, ...change }, expectedDraft, fixturePin),
      Object.keys(change)[0],
    );
  assert.throws(
    () => checkDraft(draft, expectedDraft, "0".repeat(64)),
    /consumed draft revision/,
  );
});

test("weak or ignored conditions, races and ambiguous responses never send a write", async (t) => {
  const root = "https://api.github.com/repos/" + repo + "/releases";
  const prior = process.env.GH_TOKEN;
  process.env.GH_TOKEN = "fixture";
  t.after(() => {
    if (prior === undefined) delete process.env.GH_TOKEN;
    else process.env.GH_TOKEN = prior;
  });
  let state = { ...draft };
  let ignoreCondition = false;
  let reads = 0,
    writes = 0;
  /** @type {(read:number) => Response} */
  let reply;
  // A simulated server might silently accept an unconditional write. Even a
  // lost response to such a request must never be possible on this route.
  t.mock.method(
    globalThis,
    "fetch",
    async (/** @type {string} */ url, /** @type {RequestInit} */ init) => {
      if (init.method !== "GET" || init.body !== undefined) {
        writes++;
        if (ignoreCondition) return Response.json({ ...state, draft: false });
        throw Error("lost write response");
      }
      if (url === root + "?per_page=100") return Response.json([state]);
      if (url === root + "/505657089/assets") return Response.json([]);
      assert.equal(url, root + "/505657089");
      return reply(++reads);
    },
  );
  /** @param {string} etag */
  const response = (etag) => Response.json(state, { headers: { etag } });
  const strong = '"fixture-v1"';
  const review = () => reviewWindow(expectedDraft, fixturePin, async () => {});
  for (const etag of [
    null,
    'W/"a"',
    'w/"a"',
    '"a", "b"',
    '""',
    "a",
    "*",
    '"a b"',
  ]) {
    reads = 0;
    reply = () => (etag === null ? Response.json(state) : response(etag));
    await assert.rejects(review(), /invalid draft validator/);
    assert.equal(reads, 1);
    assert.equal(writes, 0);
  }
  for (const [mode, reason] of /** @type {const} */ ([
    ["conditions ignored", /atomic release update is not guaranteed/],
    ["edit after last read", /atomic release update is not guaranteed/],
    ["changed validator", /draft changed/],
    ["weak second validator", /invalid draft validator/],
    ["changed revision", /consumed draft revision/],
    ["lost response", /ambiguous response/],
    ["truncated response", /JSON/],
  ])) {
    reads = 0;
    state = { ...draft };
    ignoreCondition = mode === "conditions ignored";
    reply = (n) => {
      if (n === 2) {
        if (mode === "lost response") throw Error("ambiguous response");
        if (mode === "truncated response") return new Response("{");
        if (mode === "weak second validator") return response("W/" + strong);
        if (mode === "changed validator") return response('"fixture-v2"');
        if (mode === "changed revision")
          state.updated_at = "2026-12-31T00:01:01Z";
      }
      const result = response(strong);
      if (n === 2 && mode === "edit after last read")
        state.body = "concurrent edit";
      return result;
    };
    await assert.rejects(review(), reason);
    assert.equal(reads, 2, mode);
    assert.equal(writes, 0, mode);
  }
  // Prior uncertain outcome: neither visible state permits a second send.
  for (const published of [true, false]) {
    state = { ...draft, draft: !published };
    reads = 0;
    reply = () => response(strong);
    await assert.rejects(
      review(),
      published ? /draft/ : /atomic release update is not guaranteed/,
    );
    assert.equal(reads, published ? 0 : 2);
    assert.equal(writes, 0);
  }
});

test("only an attestations GET 404 can wait, with four reads at most", async () => {
  let count = 0,
    pauses = 0;
  const pause = async () => {
    pauses++;
  };
  const ok = { proof: "fixture", raw: Buffer.from("fixture") };
  assert.equal(
    await readAttestation(async () => {
      if (++count < 3) throw new AttestationPending();
      return ok;
    }, pause),
    ok,
  );
  assert.deepEqual([count, pauses], [3, 2]);
  count = pauses = 0;
  await assert.rejects(
    readAttestation(async () => {
      count++;
      throw new AttestationPending();
    }, pause),
    AttestationPending,
  );
  assert.deepEqual([count, pauses], [4, 3]);
  for (const error of [
    new Pending("registry 404"),
    new Pending("latest"),
    new Error("signature"),
  ]) {
    count = pauses = 0;
    await assert.rejects(
      readAttestation(async () => {
        count++;
        throw error;
      }, pause),
      error,
    );
    assert.deepEqual([count, pauses], [1, 0]);
  }
});
test("synthetic registry distinguishes tar, attestations and non-404 failures", async (t) => {
  const raw = Buffer.from("fixture");
  const row = {
    name: "@takazudo/zudo-webui",
    slug: "zudo-webui",
    version: "0.1.0",
    repository: {},
    sha256: hash(raw),
    integrity: "sha512-" + hash(raw, "sha512", "base64"),
    size: raw.length,
    files: 1,
    unpacked: raw.length,
  };
  const registry = "https://registry.npmjs.org/";
  const tarball = registry + "@takazudo/zudo-webui/-/zudo-webui-0.1.0.tgz";
  const url = registry + "-/npm/v1/attestations/@takazudo%2fzudo-webui@0.1.0";
  const meta = {
    ...row,
    dist: {
      tarball,
      integrity: row.integrity,
      fileCount: 1,
      unpackedSize: raw.length,
      attestations: {
        url,
        provenance: { predicateType: "https://slsa.dev/provenance/v1" },
      },
    },
  };
  let tarStatus = 200,
    attestStatus = 404;
  t.mock.method(globalThis, "fetch", async (/** @type {string} */ path) => {
    assert(path === tarball || path === url);
    return new Response(raw, {
      status: path === tarball ? tarStatus : attestStatus,
    });
  });
  const read = () => verifyRegistry(row, meta, original, 53009073685);
  await assert.rejects(read, AttestationPending);
  tarStatus = 404;
  await assert.rejects(
    read,
    (e) => e instanceof Pending && !(e instanceof AttestationPending),
  );
  tarStatus = 200;
  attestStatus = 403;
  await assert.rejects(read, /registry read/);
});
test("recovery template has no automatic trigger or publishing capability", () => {
  const template = readFileSync("tools/release/recover-ui-010.yml", "utf8");
  assert.equal(existsSync(path), false, "activation requires separate review");
  const source = readFileSync("tools/release/recover-ui-010.mjs", "utf8");
  assert.doesNotMatch(source, /\b(PATCH|PUT|POST|DELETE)\b|If-Match/);
  assert.match(source, /if \(import\.meta\.main\)\s+throw new Error\("HOLD:/);
  assert.match(template, /on:\n  workflow_dispatch:/);
  assert.doesNotMatch(
    template,
    /id-token|secrets\.|push:|pull_request:|submit|claim|publish-webui/,
  );
  assert.equal(template.match(/contents: write/g)?.length, 1);
  assert.match(
    template,
    /group: zudo-webui-release\n  cancel-in-progress: false/,
  );
  assert.deepEqual(template.match(/run: .+/g), [
    "run: node tools/release/recover-ui-010.mjs",
  ]);
  for (const line of template.split("\n").filter((l) => l.includes("uses:")))
    assert.match(line, /uses: actions\/[a-z-]+@[a-f0-9]{40} /);
});
