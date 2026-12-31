import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  flow,
  main,
  owner,
  paths,
  repo,
  repositoryId,
  target,
} from "../../tools/release/contract.mjs";
import {
  push,
  merger,
  protection,
  checksId,
  runIdentity,
  uniqueRun,
  evidence,
  names,
  noCollision,
  draftBody,
  revision,
} from "../../tools/release/guards.mjs";
import {
  Pending,
  registered,
  provenance,
  verifyRegistry,
} from "../../tools/release/registry.mjs";
import { archiveDigest, cleanEnv } from "../../tools/release/rehearse.mjs";

const identity = { full_name: repo, id: repositoryId };
const sha = "a".repeat(40),
  before = "b".repeat(40),
  tree = "c".repeat(40),
  head = "d".repeat(40);
const env = {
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
  GITHUB_ACTOR: owner.login,
  GITHUB_TRIGGERING_ACTOR: owner.login,
  GITHUB_ACTOR_ID: String(owner.id),
};
const event = {
  repository: { ...identity, fork: false, private: false },
  ref: main,
  after: sha,
  before,
  created: false,
  deleted: false,
  forced: false,
  sender: owner,
};
const slug = "zudo-webui",
  v = "0.1.0",
  raw = Buffer.from("fixture");
const row = {
  slug,
  version: v,
  previous: null,
  ...target(slug),
  ...archiveDigest(raw),
};
const commit = {
  sha,
  parents: [{ sha: before }, { sha: head }],
  files: Object.values(paths(slug, v)).map((filename) => ({
    filename,
    status: "added",
  })),
};
const pr = {
  merged: true,
  draft: false,
  merge_commit_sha: sha,
  changed_files: 2,
  merged_by: owner,
  head: { repo: identity, sha: head, ref: "release" },
  base: { repo: identity, ref: "main" },
};
test("push requires exact repository, first attempt and workflow revision", () => {
  push(env, event, sha);
  for (const change of [
    { GITHUB_REF: "refs/tags/v1" },
    { GITHUB_REF: "refs/heads/develop" },
    { GITHUB_EVENT_NAME: "workflow_dispatch" },
    { GITHUB_EVENT_NAME: "pull_request" },
    { GITHUB_EVENT_NAME: "workflow_run" },
    { GITHUB_RUN_ATTEMPT: "2" },
    { GITHUB_WORKFLOW_SHA: head },
    { RUNNER_ENVIRONMENT: "self-hosted" },
  ])
    assert.throws(() => push({ ...env, ...change }, event, sha));
  for (const change of [
    { forced: true },
    { created: true },
    { deleted: true },
    { after: head },
    { repository: { ...event.repository, fork: true } },
  ])
    assert.throws(() => push(env, { ...event, ...change }, sha));
});
test("develop sync remains read-only even with release history", () => {
  const stdout = execFileSync(process.execPath, ["tools/release/ci.mjs"], {
    env: {
      GITHUB_EVENT_PATH: "package.json",
      GITHUB_EVENT_NAME: "push",
      GITHUB_REF: "refs/heads/develop",
    },
    encoding: "utf8",
  });
  assert.match(stdout, /HOLD/);
});
test("normal owner merge, never squash, rebase, promotion or different head", () => {
  merger(env, event, commit, pr, row);
  for (const change of [
    { merged_by: { login: "bot", id: owner.id } },
    { head: { ...pr.head, sha } },
    { head: { ...pr.head, ref: "develop" } },
    { head: { ...pr.head, repo: { ...identity, id: 1 } } },
    { changed_files: 3 },
  ])
    assert.throws(() => merger(env, event, commit, { ...pr, ...change }, row));
  for (const parents of [[{ sha: before }], [{ sha: head }, { sha: before }]])
    assert.throws(() => merger(env, event, { ...commit, parents }, pr, row));
  assert.throws(() =>
    merger({ ...env, GITHUB_ACTOR: "other" }, event, commit, pr, row),
  );
});
const now = Date.now();
const iso = (offset = 0) => new Date(now + offset).toISOString();
function tagFixture() {
  const pin = { id: 1, updated_at: iso(), checks: ["verify"] };
  const rule = {
    id: 1,
    source: repo,
    source_type: "Repository",
    updated_at: iso(),
    target: "tag",
    enforcement: "active",
    rules: [{ type: "deletion" }, { type: "update" }],
    conditions: {
      ref_name: {
        exclude: [],
        include: [
          "refs/tags/zudo-webui-v*",
          "refs/tags/create-zudo-webui-v*",
          "refs/tags/zudo-webui-attempt/**/*",
        ],
      },
    },
  };
  const branch = {
    name: "main",
    commit: { sha },
    protected: true,
    protection: { required_status_checks: { contexts: ["verify"] } },
  };
  return { branch, rule, pin };
}
test("tag revisions require an unambiguous millisecond and a canonical UTC pin", () => {
  const { branch, rule, pin } = tagFixture();
  const utc = "2026-12-31T10:46:38.338Z";
  const reviewed = { ...pin, updated_at: utc };
  for (const updated_at of [
    utc,
    "2026-12-31T19:46:38.338+09:00",
    "2026-12-31T10:46:38.338+00:00",
    "2026-12-31T07:16:38.338-03:30",
    "2027-01-01T00:46:38.338+14:00",
  ])
    protection(branch, sha, { ...rule, updated_at }, reviewed);
  for (const updated_at of [
    "2026-12-31T19:46:38.337+09:00",
    "2026-12-31T19:46:38.339+09:00",
    "2026-12-31T19:46:38.338+08:00",
    "2026-12-31T10:46:38.338-00:00",
    "2026-12-31T10:46:38.338",
    "2026-12-31T10:46:38.3380Z",
    "2026-12-31T19:46:38.338+0900",
    "2026-12-31T19:46:38.338+08:60",
    "2026-12-31T10:46:38.338+24:00",
    "2026-12-31 10:46:38.338Z",
    "2026-12-31t10:46:38.338z",
    utc + " ",
    [utc],
    Date.parse(utc),
    null,
    undefined,
  ])
    assert.throws(() =>
      protection(branch, sha, { ...rule, updated_at }, reviewed),
    );
  for (const [expected, supplied] of [
    ["-000001-12-31T23:00:00.000Z", "0000-01-01T00:00:00.000+01:00"],
    ["2024-03-01T00:00:00.000Z", "2024-02-30T09:00:00.000+09:00"],
    ["2025-03-01T00:00:00.000Z", "2025-02-29T00:00:00.000Z"],
    ["2025-03-01T00:00:00.000Z", "2025-02-28T24:00:00.000Z"],
    ["2025-03-01T00:00:00.000Z", "2025-03-01T00:00:00Z"],
    ["2025-03-01T00:00:00.100Z", "2025-03-01T00:00:00.1Z"],
    ["2026-12-31T19:46:38.338+09:00", utc],
    ["2025-03-01T00:00:00Z", "2025-03-01T00:00:00Z"],
  ])
    assert.throws(() =>
      protection(
        branch,
        sha,
        { ...rule, updated_at: supplied },
        { ...pin, updated_at: expected },
      ),
    );
});
test("protection pin, required checks, tag scope and main must not drift", () => {
  const { branch, rule, pin } = tagFixture();
  protection(branch, sha, rule, pin);
  for (const updated_at of [iso(120000), "2025-02-30T00:00:00Z", "invalid"])
    assert.throws(() =>
      protection(branch, sha, { ...rule, updated_at }, { ...pin, updated_at }),
    );
  for (const change of [
    { enforcement: "disabled" },
    { updated_at: iso(1) },
    { id: 2 },
    { rules: [] },
    { bypass_actors: [{}] },
  ])
    assert.throws(() => protection(branch, sha, { ...rule, ...change }, pin));
  assert.throws(() => protection(branch, before, rule, pin));
  assert.throws(() =>
    protection(branch, sha, rule, { ...pin, checks: ["other"] }),
  );
});
test("stale or competing runs, wrong SHA, incomplete steps and stale artifacts fail closed", () => {
  const base = {
    repository: identity,
    head_repository: identity,
    head_commit: { id: sha, tree_id: tree },
    head_branch: "main",
    head_sha: sha,
    event: "push",
    run_attempt: 1,
    actor: owner,
    created_at: iso(-1000),
  };
  const op = {
    ...base,
    id: 2,
    workflow_id: 9,
    path: flow,
    status: "in_progress",
    conclusion: null,
  };
  const ci = {
    ...base,
    id: 3,
    workflow_id: checksId,
    path: ".github/workflows/checks.yml",
    name: "Host checks",
    status: "completed",
    conclusion: "success",
  };
  runIdentity(op, sha, tree, true);
  runIdentity(ci, sha, tree, false);
  for (const change of [
    { created_at: iso(-6000000) },
    { head_sha: head },
    { run_attempt: 2 },
    { event: "pull_request" },
  ])
    assert.throws(() => runIdentity({ ...ci, ...change }, sha, tree, false));
  assert.throws(() => uniqueRun({ total_count: 2, workflow_runs: [op, op] }));
  const job = {
    id: 44,
    name: "verify",
    run_id: 3,
    run_attempt: 1,
    head_sha: sha,
    started_at: iso(-800),
    completed_at: iso(),
    status: "completed",
    conclusion: "success",
    steps: [
      "Install locked dependencies",
      "Generate and verify",
      "Release contracts",
      "Test the built site",
      "Match uploaded artifact to verified bytes",
    ].map((name) => ({ name, status: "completed", conclusion: "success" })),
  };
  const site = {
    id: 55,
    name: "site-1.tar",
    size_in_bytes: 12,
    digest: "sha256:" + row.sha256,
    expired: false,
    created_at: iso(-200),
    expires_at: iso(600000),
    workflow_run: {
      id: 3,
      repository_id: repositoryId,
      head_repository_id: repositoryId,
      head_sha: sha,
      head_branch: "main",
    },
  };
  assert.deepEqual(evidence(op, ci, [job], site), {
    ci: 3,
    job: 44,
    site: 55,
    digest: site.digest,
  });
  assert.throws(() =>
    evidence(op, ci, [{ ...job, steps: job.steps.slice(1) }], site),
  );
  assert.throws(() => evidence(op, ci, [job], { ...site, expired: true }));
  assert.throws(() =>
    evidence(op, { ...ci, conclusion: "failure" }, [job], site),
  );
});
test("existing marker, tag, draft and altered draft fail", () => {
  const empty = [undefined, undefined];
  const draft = draftBody(row, "notes", sha);
  assert.deepEqual(names(row), [
    "zudo-webui-attempt/zudo-webui/0.1.0",
    "zudo-webui-v0.1.0",
  ]);
  noCollision(empty, [], row);
  for (const refs of [
    [{}, undefined],
    [undefined, {}],
  ])
    assert.throws(() => noCollision(refs, [], row));
  assert.throws(() => noCollision(empty, [draft], row));
  const stored = {
    ...draft,
    id: 4,
    node_id: "draft",
    assets: [],
    published_at: null,
    updated_at: iso(),
    created_at: iso(),
    author: { login: "github-actions[bot]", id: 41898282 },
  };
  assert.equal(revision(stored, draft).id, 4);
  for (const change of [{ draft: false }, { body: "edited" }, { assets: [{}] }])
    assert.throws(() => revision({ ...stored, ...change }, draft));
});
test("acceptance reserves version even if verification fails, never submit again", async () => {
  const doc = {
    name: row.name,
    maintainers: [{ name: "takazudo" }],
    versions: /** @type {Record<string,object>} */ ({ "0.0.0-stage": {} }),
    time: {},
    "dist-tags": { latest: "0.0.0-stage" },
  };
  registered(doc, row, []);
  assert.throws(() => registered({ ...doc, time: { [v]: iso() } }, row, []));
  assert.throws(() => registered(doc, row, [], true), Pending);
  const meta = {
    name: row.name,
    version: v,
    dist: { integrity: row.integrity, tarball: "wrong URL" },
  };
  doc.versions[v] = meta;
  doc["dist-tags"].latest = v;
  registered(doc, row, [], true);
  await assert.rejects(verifyRegistry(row, meta, sha, 2), /tarball/);
  assert.throws(() => registered(doc, row, []), /reserved/);
  meta.dist.integrity = "wrong";
  assert.throws(() => registered(doc, row, [], true), /registry chain/);
});
test("signed statement and certificate requirements bind exact push, workflow, bytes and run", () => {
  const { statement, policy } = provenance(row, sha, 2, raw);
  assert.equal(
    statement.predicate.buildDefinition.internalParameters.github.event_name,
    "push",
  );
  assert.equal(
    statement.predicate.buildDefinition.resolvedDependencies[0].digest
      .gitCommit,
    sha,
  );
  assert.match(
    statement.predicate.runDetails.metadata.invocationId,
    /runs\/2\/attempts\/1$/,
  );
  assert.equal(
    policy.certificateIssuer,
    "https://token.actions.githubusercontent.com",
  );
  assert.equal(
    policy.certificateOIDs["1.3.6.1.4.1.57264.1.20"].subarray(2).toString(),
    "push",
  );
  assert(!("GH_TOKEN" in cleanEnv("/fixture")));
});
