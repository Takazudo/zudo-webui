import assert from "node:assert/strict";
import {
  flow,
  main,
  owner,
  paths,
  repo,
  repositoryId,
  same,
} from "./contract.mjs";

// REST fields are validated at runtime before being used as evidence.
/** @typedef {Record<string, any>} ApiRecord */

const identity = { full_name: repo, id: repositoryId };
const ci = ".github/workflows/checks.yml";
export const checksId = 470438244;

/**
 * @param {NodeJS.ProcessEnv} env
 * @param {ApiRecord} event
 * @param {string} sha
 */
export function push(env, event, sha) {
  assert.match(sha, /^[0-9a-f]{40}$/);
  same(env, {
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
  });
  same(event.repository, { ...identity, fork: false, private: false });
  same(event, {
    after: sha,
    ref: main,
    created: false,
    deleted: false,
    forced: false,
  });
}
/**
 * @param {NodeJS.ProcessEnv} env
 * @param {ApiRecord} event
 * @param {ApiRecord & {files:ApiRecord[]}} commit
 * @param {ApiRecord} pr
 * @param {ApiRecord} row
 */
export function merger(env, event, commit, pr, row) {
  same(event.sender, owner);
  same(env, {
    GITHUB_ACTOR: owner.login,
    GITHUB_TRIGGERING_ACTOR: owner.login,
    GITHUB_ACTOR_ID: String(owner.id),
  });
  same(commit, { sha: env.GITHUB_SHA });
  assert.equal(commit.parents.length, 2, "normal merge only");
  assert.equal(commit.parents[0].sha, event.before, "first parent");
  same(pr, {
    merged: true,
    merge_commit_sha: commit.sha,
    changed_files: 2,
    draft: false,
  });
  same(pr.merged_by, owner);
  same(pr.head.repo, identity);
  same(pr.base.repo, identity);
  assert.equal(pr.base.ref, "main");
  assert.equal(pr.head.sha, commit.parents[1].sha);
  assert.notEqual(pr.head.ref, "develop", "promotion cannot release");
  const expected = Object.values(paths(row.slug, row.version)).sort();
  assert.deepEqual(commit.files.map((f) => f.filename).sort(), expected);
  assert(commit.files.every((f) => f.status === "added"));
}
/**
 * @param {ApiRecord} branch
 * @param {string} sha
 * @param {ApiRecord & {rules:ApiRecord[]}} rule
 * @param {ApiRecord} pin
 */
export function protection(branch, sha, rule, pin) {
  same(branch, { name: "main", protected: true });
  assert.equal(branch.commit.sha, sha, "stale main");
  assert(pin.checks.includes("verify"));
  assert.deepEqual(
    [...branch.protection.required_status_checks.contexts].sort(),
    [...pin.checks].sort(),
  );
  assert(
    Number.isSafeInteger(pin.id) &&
      pin.id > 0 &&
      Number.isFinite(Date.parse(pin.updated_at)),
  );
  same(rule, {
    id: pin.id,
    updated_at: pin.updated_at,
    source: repo,
    source_type: "Repository",
    target: "tag",
    enforcement: "active",
  });
  // A read-only token can omit bypass_actors. The reviewed admin revision is mandatory.
  assert.deepEqual(rule.bypass_actors ?? [], []);
  assert.deepEqual(rule.rules.map((x) => x.type).sort(), [
    "deletion",
    "update",
  ]);
  assert.deepEqual(rule.conditions.ref_name.exclude, []);
  assert.deepEqual([...rule.conditions.ref_name.include].sort(), [
    "refs/tags/create-zudo-webui-v*",
    "refs/tags/zudo-webui-attempt/**/*",
    "refs/tags/zudo-webui-v*",
  ]);
}
/**
 * @param {ApiRecord} run
 * @param {string} sha
 * @param {string} tree
 * @param {boolean} publish
 */
export function runIdentity(run, sha, tree, publish, now = Date.now()) {
  same(run.repository, identity);
  same(run.head_repository, identity);
  same(run.head_commit, { id: sha, tree_id: tree });
  same(run, {
    head_branch: "main",
    head_sha: sha,
    event: "push",
    run_attempt: 1,
    path: publish ? flow : ci,
  });
  same(run.actor, owner);
  const elapsed = now - Date.parse(run.created_at);
  assert(elapsed >= 0 && elapsed < 90 * 60000, "stale run");
  if (publish) same(run, { status: "in_progress", conclusion: null });
  else same(run, { workflow_id: checksId, name: "Host checks" });
}
/** @param {ApiRecord} list */
export function uniqueRun(list) {
  assert.equal(list.total_count, list.workflow_runs.length);
  assert(list.total_count <= 1, "ambiguous runs");
  return list.workflow_runs[0];
}
/**
 * @param {ApiRecord} op
 * @param {ApiRecord} run
 * @param {Array<ApiRecord & {steps:ApiRecord[]}>} jobs
 * @param {ApiRecord} artifact
 */
export function evidence(op, run, jobs, artifact) {
  assert(op.id !== run.id && op.workflow_id !== run.workflow_id);
  assert(
    Math.abs(Date.parse(op.created_at) - Date.parse(run.created_at)) <= 120000,
    "CI start",
  );
  same(run, { status: "completed", conclusion: "success" });
  const [verify] = jobs.filter((j) => j.name === "verify");
  assert.equal(jobs.filter((j) => j.name === "verify").length, 1);
  same(verify, {
    status: "completed",
    conclusion: "success",
    head_sha: run.head_sha,
    run_id: run.id,
    run_attempt: 1,
  });
  assert(
    verify.steps.every(
      (s) => s.status === "completed" && s.conclusion === "success",
    ),
    "incomplete checks",
  );
  let index = -1;
  for (const name of [
    "Install locked dependencies",
    "Generate and verify",
    "Release contracts",
    "Test the built site",
    "Match uploaded artifact to verified bytes",
  ]) {
    const step = verify.steps.findIndex((s) => s.name === name);
    assert(step > index, name);
    index = step;
  }
  same(artifact, { expired: false, name: "site-1.tar" });
  assert(
    artifact.size_in_bytes > 0 && Date.parse(artifact.expires_at) > Date.now(),
  );
  assert(
    Date.parse(verify.started_at) <= Date.parse(artifact.created_at) &&
      Date.parse(artifact.created_at) <= Date.parse(verify.completed_at),
  );
  same(artifact.workflow_run, {
    id: run.id,
    repository_id: repositoryId,
    head_repository_id: repositoryId,
    head_sha: run.head_sha,
    head_branch: "main",
  });
  assert.match(artifact.digest, /^sha256:[a-f0-9]{64}$/);
  return {
    ci: run.id,
    job: verify.id,
    site: artifact.id,
    digest: artifact.digest,
  };
}
/** @param {ApiRecord} row */
export function names(row) {
  return [
    "zudo-webui-attempt/" + row.slug + "/" + row.version,
    row.slug + "-v" + row.version,
  ];
}
/**
 * @param {unknown[]} refs
 * @param {ApiRecord[]} releases
 * @param {ApiRecord} row
 */
export function noCollision(refs, releases, row) {
  assert(
    refs.every((r) => r === undefined),
    "tag already exists",
  );
  assert(
    !releases.some((r) => r.tag_name === names(row)[1]),
    "release already exists",
  );
}
/**
 * @param {ApiRecord} row
 * @param {string} body
 * @param {string} sha
 */
export function draftBody(row, body, sha) {
  return {
    name: row.name + "@" + row.version,
    tag_name: names(row)[1],
    target_commitish: sha,
    body,
    draft: true,
    prerelease: false,
  };
}
/**
 * @param {ApiRecord} result
 * @param {ApiRecord} expected
 */
export function revision(result, expected) {
  same(result, { ...expected, assets: [], published_at: null });
  same(result.author, { login: "github-actions[bot]", id: 41898282 });
  assert(
    result.node_id &&
      result.id &&
      Date.parse(result.updated_at) >= Date.parse(result.created_at),
  );
  return {
    id: result.id,
    node: result.node_id,
    created: result.created_at,
    updated: result.updated_at,
  };
}
