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

// Reviewed pins stay canonical UTC. GitHub may serialize the same instant
// with a numeric offset. Never round fractions or infer an unknown offset.
/** @param {unknown} actual @param {unknown} pin */
function checkRulesetRevision(actual, pin) {
  assert(
    typeof actual === "string" && typeof pin === "string" && pin.length === 24,
    "ruleset timestamps",
  );
  const match =
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3})(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(
      actual,
    );
  assert(match && match[2] !== "-00:00", "ruleset timestamp or offset");
  // Date.parse normalizes e.g. February 30 and 24:00. Reject those before
  // applying the offset, even when they would resolve to the pinned instant.
  const wall = match[1] + "Z";
  const local = Date.parse(wall);
  assert(
    Number.isFinite(local) && new Date(local).toISOString() === wall,
    "ruleset calendar",
  );
  const instant = Date.parse(actual);
  assert(
    Number.isFinite(instant) && instant <= Date.now(),
    "ruleset revision time",
  );
  assert.equal(new Date(instant).toISOString(), pin, "ruleset revision");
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
  assert(Array.isArray(pin.checks) && pin.checks.includes("verify"));
  assert(Number.isSafeInteger(pin.id) && pin.id > 0);
  checkRulesetRevision(rule.updated_at, pin.updated_at);
  same(rule, {
    id: pin.id,
    source: repo,
    source_type: "Repository",
    target: "tag",
    enforcement: "active",
  });
  // A read-only token can omit bypass_actors. The reviewed admin revision is mandatory.
  if (Object.hasOwn(rule, "bypass_actors"))
    assert.deepEqual(rule.bypass_actors, []);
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
// The effective endpoint only returns active rules applying to the queried
// branch. The reviewed repository ruleset must itself still enforce verify.
export const mainRuleset = 30967796;
const actionsApp = 15368;

/**
 * @param {ApiRecord} branch
 * @param {string} sha
 * @param {unknown} rules
 * @param {ApiRecord} pin
 * @param {ApiRecord} revision
 */
export function mainProtection(branch, sha, rules, pin, revision) {
  same(revision, {
    id: mainRuleset,
    target: "branch",
    enforcement: "active",
    source: repo,
    source_type: "Repository",
  });
  checkRulesetRevision(revision.updated_at, "2026-12-31T10:06:22.373Z");
  if (Object.hasOwn(revision, "bypass_actors"))
    assert.deepEqual(revision.bypass_actors, []);
  assert.deepEqual(revision.conditions.ref_name.exclude, []);
  assert.deepEqual([...revision.conditions.ref_name.include].sort(), [
    "refs/heads/develop",
    main,
  ]);
  assert(
    Array.isArray(revision.rules) && revision.rules.length === 4,
    "branch rule count",
  );
  same(branch, { name: "main", protected: true });
  assert.equal(branch.commit.sha, sha, "stale main");
  const classic = branch.protection;
  const { contexts, checks } = classic.required_status_checks;
  assert.equal(typeof classic.enabled, "boolean");
  assert(Array.isArray(contexts) && Array.isArray(checks));
  assert(
    classic.enabled || (!contexts.length && !checks.length),
    "disabled classic checks",
  );
  assert(Array.isArray(pin.checks) && pin.checks.includes("verify"));
  const required = new Set();
  /** @param {unknown} rows @param {"app_id" | "integration_id"} field */
  function add(rows, field) {
    assert(Array.isArray(rows));
    const local = new Set();
    for (const row of rows) {
      assert(
        typeof row.context === "string" &&
          row.context.trim() === row.context &&
          row.context.length,
      );
      assert(!local.has(row.context), "duplicate check");
      assert(
        !Object.hasOwn(row, field === "app_id" ? "integration_id" : "app_id"),
        "ambiguous publisher",
      );
      assert.equal(row[field], actionsApp, "check publisher");
      local.add(row.context);
      required.add(row.context);
    }
    return [...local].sort();
  }
  assert.deepEqual(
    add(checks, "app_id"),
    [...contexts].sort(),
    "classic check identities",
  );
  assert(Array.isArray(rules), "effective main rules");
  const seen = new Set();
  for (const rule of rules) {
    const { ruleset_id: id, type, parameters: params } = rule;
    same(rule, { ruleset_source: repo, ruleset_source_type: "Repository" });
    assert(Number.isSafeInteger(id) && id > 0 && id !== pin.id);
    const key = id + ":" + type;
    assert(!seen.has(key), "duplicate rule");
    seen.add(key);
    if (id === mainRuleset) {
      /** @type {ApiRecord[]} */
      const matching = revision.rules.filter((entry) => entry.type === type);
      assert.equal(matching.length, 1, "missing branch rule");
      assert.deepEqual(params, matching[0].parameters, "branch parameters");
    }
    switch (type) {
      case "required_status_checks": {
        assert.equal(
          typeof params.strict_required_status_checks_policy,
          "boolean",
        );
        const names = add(params.required_status_checks, "integration_id");
        assert(
          names.length && (id !== mainRuleset || names.includes("verify")),
          "required verify",
        );
        break;
      }
      case "pull_request":
        if (id === mainRuleset)
          assert.equal(
            params.required_approving_review_count,
            0,
            "main PR approval policy",
          );
        assert(
          Number.isSafeInteger(params.required_approving_review_count) &&
            params.required_approving_review_count >= 0 &&
            params.required_approving_review_count <= 6,
        );
        assert(
          Array.isArray(params.allowed_merge_methods) &&
            params.allowed_merge_methods.includes("merge"),
          "normal PR merge",
        );
        for (const field of [
          "dismiss_stale_reviews_on_push",
          "require_code_owner_review",
          "require_last_push_approval",
          "required_review_thread_resolution",
        ])
          assert.equal(typeof params[field], "boolean", field);
        break;
      case "deletion":
      case "non_fast_forward":
        break;
      default:
        throw Error("unreviewed main rule");
    }
  }
  for (const type of [
    "required_status_checks",
    "pull_request",
    "deletion",
    "non_fast_forward",
  ])
    assert(seen.has(mainRuleset + ":" + type), "missing main rule " + type);
  assert.deepEqual(
    [...required].sort(),
    [...pin.checks].sort(),
    "effective required checks",
  );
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
export function sameRelease(result, expected) {
  // The GitHub editor can return CRLF. Never rewrite the approved notes,
  // their digest, the claim receipt or any other response field.
  assert(typeof result.body === "string" && typeof expected.body === "string");
  const body = result.body.replaceAll("\r\n", "\n");
  assert(!body.includes("\r"), "lone CR in release body");
  same({ ...result, body }, expected);
}
/**
 * @param {ApiRecord} result
 * @param {ApiRecord} expected
 */
export function revision(result, expected) {
  sameRelease(result, { ...expected, assets: [], published_at: null });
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

// Reject partial or stale rule snapshots. Never follow a pagination URL
// with the workflow token or fall back to classic protection alone.
/** @param {string | undefined} token @param {typeof fetch} get */
export async function readMainRules(token, get = fetch) {
  const path =
    "https://api.github.com/repos/" +
    repo +
    "/rules/branches/main?per_page=100";
  assert(token, "missing GitHub token");
  const response = await get(path, {
    redirect: "error",
    signal: AbortSignal.timeout(25000),
    headers: { Authorization: "Bearer " + token, "Cache-Control": "no-cache" },
  });
  assert.equal(response.status, 200, "effective main rules");
  assert(!response.headers.has("link"), "paginated main rules");
  const date = Date.parse(response.headers.get("date") ?? "");
  assert(Math.abs(Date.now() - date) <= 60000, "main rules clock");
  const rules = await response.json();
  assert(Array.isArray(rules) && rules.length < 100, "incomplete main rules");
  return rules;
}
