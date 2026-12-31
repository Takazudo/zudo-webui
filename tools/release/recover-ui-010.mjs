import assert from "node:assert/strict";
import { verify } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import {
  changes,
  encode,
  flow,
  git,
  hash,
  history,
  intent,
  main,
  notesDigest,
  object,
  owner,
  paths,
  readFile,
  repo,
  repositoryId,
  requiredEnv,
  same,
} from "./contract.mjs";
import {
  checksId,
  draftBody,
  evidence,
  mainProtection,
  mainRuleset,
  names,
  protection,
  readMainRules,
  revision,
  runIdentity,
  uniqueRun,
} from "./guards.mjs";
import {
  AttestationPending,
  install,
  registryState,
  verifyRegistry,
} from "./registry.mjs";
import { pinnedNpm } from "./runtime.mjs";

// Immutable attempt 1 receipts. No release identifiers come from dispatch.
const original = "4f942b4fd72511eb4a37265922666dc5d9d18ba5";
const tree = "eadc38d4e7fe7e80a06b50a686ce1a5c2a6acd37";
const source = "b9e3c0508dda95d3e4b9decc83f2365700550d02";
const op = 53009073685;
const publisher = 474731928;
const draftId = 505657089;
const binding =
  "f090c513b139792612b1a1035542f3151f4739700e36311253088c12d2ebdf78";
const rev = "21478c44b67a0a5e29ff3f88f5931fdebb75f4a8370dd30169718e2364071a33";
const proof =
  "e46b5a7af13efaba0cf7c0b289850354dd5ba9db3b228f552d877528f675b347";
const verified =
  "cabac8bee8ef7eb9fc2bc2206319340574e66800fa032e504f7b4e2abe41673b";
const identity = { full_name: repo, id: repositoryId };
const workflow = ".github/workflows/recover-ui-010.yml";
const release = "releases/" + draftId;
/** @typedef {Record<string,unknown>} Fields */
/** @param {unknown} value */
const digest = (value) => hash(JSON.stringify(value));
/** @param {unknown} value */
function rows(value) {
  assert(Array.isArray(value));
  return value.map(object);
}

/** @param {NodeJS.ProcessEnv} env @param {Fields} event @param {string} sha */
export function authorize(env, event, sha) {
  assert.match(sha, /^[0-9a-f]{40}$/);
  assert.notEqual(sha, original);
  same(env, {
    GITHUB_ACTIONS: "true",
    RUNNER_ENVIRONMENT: "github-hosted",
    GITHUB_REPOSITORY: repo,
    GITHUB_REPOSITORY_ID: String(repositoryId),
    GITHUB_REPOSITORY_OWNER_ID: String(owner.id),
    GITHUB_ACTOR: owner.login,
    GITHUB_TRIGGERING_ACTOR: owner.login,
    GITHUB_ACTOR_ID: String(owner.id),
    GITHUB_JOB: "finalize",
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REF: main,
    GITHUB_SHA: sha,
    GITHUB_WORKFLOW_SHA: sha,
    GITHUB_WORKFLOW_REF: repo + "/" + workflow + "@" + main,
    GITHUB_RUN_NUMBER: "1",
    GITHUB_RUN_ATTEMPT: "1",
  });
  assert(
    !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN && !env.ACTIONS_ID_TOKEN_REQUEST_URL,
  );
  assert.match(env.GITHUB_RUN_ID ?? "", /^[1-9]\d*$/);
  assert(Number.isSafeInteger(Number(env.GITHUB_RUN_ID)));
  same(object(event.sender), owner);
  same(object(event.repository), { ...identity, fork: false, private: false });
  assert.deepEqual(event.inputs, {
    reviewed_main: sha,
    confirmation: "FINALIZE 505657089 FOR 53009073685",
  });
}

/** @param {string} sha */
function context(sha) {
  const parents = git("show", "-s", "--format=%P", sha).split(" ");
  assert.equal(parents.length, 2);
  assert.equal(parents[0], original, "main advanced outside recovery");
  assert.equal(git("rev-parse", original + "^1"), source);
  assert.equal(git("rev-parse", original + "^{tree}"), tree);
  assert.equal(git("status", "--porcelain"), "");
  const allowed = [
    workflow,
    "RELEASE.md",
    "tests/release/recover-ui-010.test.mjs",
    "tools/release/recover-ui-010.mjs",
    "tools/release/recover-ui-010.yml",
    "tools/release/registry.mjs",
  ];
  assert.deepEqual(
    changes(original, sha)
      .map((f) => f.path)
      .sort(),
    allowed.sort(),
  );
  assert.equal(
    readFile(workflow),
    readFile("tools/release/recover-ui-010.yml"),
  );
  assert.deepEqual(intent(changes(source, original)), {
    slug: "zudo-webui",
    version: "0.1.0",
  });
  const [row, ...extra] = history("zudo-webui", original);
  assert(row && !extra.length);
  const files = paths("zudo-webui", "0.1.0");
  const notes = readFile(files.notes);
  same(row, {
    version: "0.1.0",
    source,
    previous: null,
    notes: notesDigest(notes),
  });
  assert.equal(readFile(files.manifest), encode(row));
  const draft = draftBody(row, notes, original);
  assert.equal(digest([binding, draft, draftId, rev]), proof, "claim receipt");
  return {
    sha,
    head: parents[1],
    run: Number(requiredEnv("GITHUB_RUN_ID")),
    row,
    draft,
    policy: object(JSON.parse(readFile("tools/release/policy.json"))),
  };
}
/** @typedef {ReturnType<typeof context>} Context */

// Read-only even when the caller has write access. GitHub Releases does
// not document atomic conditional updates. Never probe that with a write.
/** @param {string} path */
async function request(path) {
  const response = await fetch(
    "https://api.github.com/repos/" + repo + "/" + path,
    {
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      method: "GET",
      headers: {
        Authorization: "Bearer " + requiredEnv("GH_TOKEN"),
        "Cache-Control": "no-cache",
      },
    },
  );
  assert.equal(response.status, 200, "GitHub " + path + " " + response.status);
  assert(!response.headers.has("link"), "incomplete GitHub evidence");
  return { data: await response.json(), etag: response.headers.get("etag") };
}
/** @param {string} path */
async function get(path) {
  return object((await request(path)).data);
}
/** @param {string} path */
async function list(path) {
  return rows((await request(path)).data);
}

/** @param {number} id @param {string} sha */
async function pushRun(id, sha) {
  const result = await get(
    "actions/workflows/" + id + "/runs?event=push&branch=main&head_sha=" + sha,
  );
  const run = object(
    uniqueRun({ ...result, workflow_runs: rows(result.workflow_runs) }),
  );
  same(run, {
    workflow_id: id,
    head_sha: sha,
    head_branch: "main",
    event: "push",
    run_attempt: 1,
    status: "completed",
  });
  same(object(run.repository), identity);
  same(object(run.head_repository), identity);
  same(object(run.actor), owner);
  same(object(run.triggering_actor), owner);
  return run;
}
/** @param {Fields} run */
async function jobs(run) {
  const data = await get(
    "actions/runs/" + run.id + "/attempts/1/jobs?per_page=100",
  );
  const all = rows(data.jobs);
  assert.equal(all.length, data.total_count);
  return all.map((j) => ({
    ...j,
    steps: j.conclusion === "skipped" ? [] : rows(j.steps),
    name: j.name,
  }));
}

/** @param {Fields} run @param {Fields[]} all */
export function failedAttempt(run, all) {
  same(run, {
    id: op,
    workflow_id: publisher,
    path: flow,
    event: "push",
    head_sha: original,
    head_branch: "main",
    status: "completed",
    conclusion: "failure",
    run_attempt: 1,
  });
  same(object(run.head_commit), { id: original, tree_id: tree });
  const expected = new Map([
    ["gate", 164134050563],
    ["evidence", 164134196789],
    ["prepare", 164135361680],
    ["claim", 164135613871],
    ["submit", 164135816108],
    ["Verify npm release", 164136010151],
    ["finalize", 164137184046],
  ]);
  assert.equal(all.length, expected.size);
  for (const job of all) {
    assert(typeof job.name === "string" && expected.has(job.name));
    const failed = job.name === "finalize";
    same(job, {
      id: expected.get(job.name),
      run_id: op,
      head_sha: original,
      run_attempt: 1,
      status: "completed",
      conclusion: failed ? "failure" : "success",
    });
    expected.delete(job.name);
    if (failed)
      assert.deepEqual(
        rows(job.steps)
          .filter((s) => s.conclusion === "failure")
          .map((s) => s.name),
        ["Run node tools/release/pipeline.mjs finalize"],
      );
  }
}

/** @param {Fields} pub @param {string} sha @param {string} expectedTree @param {number} clock */
async function host(pub, sha, expectedTree, clock) {
  const run = await pushRun(checksId, sha);
  runIdentity(run, sha, expectedTree, false, clock);
  const all = await jobs(run);
  const production = all.filter((j) => j.name === "production");
  assert.equal(production.length, 1);
  same(production[0], { status: "completed", conclusion: "skipped" });
  const checks = all.filter((j) => j.name === "verify");
  const data = await get("actions/runs/" + run.id + "/artifacts");
  const artifacts = rows(data.artifacts);
  assert.equal(data.total_count, artifacts.length);
  const site = artifacts.filter((a) => a.name === "site-1.tar");
  assert.equal(site.length, 1);
  return evidence(pub, run, checks, site[0]);
}

/** @param {Context} ctx */
async function historical(ctx) {
  const pr = await get("pulls/34");
  same(pr, {
    merged: true,
    merge_commit_sha: original,
    changed_files: 2,
    draft: false,
  });
  same(object(pr.merged_by), owner);
  same(object(pr.base), { ref: "main" });
  same(object(pr.head), { sha: git("rev-parse", original + "^2") });
  for (const side of [pr.head, pr.base])
    same(object(object(side).repo), identity);
  const files = await list("pulls/34/files");
  assert.deepEqual(
    files.map((f) => f.filename).sort(),
    Object.values(paths("zudo-webui", "0.1.0")).sort(),
  );
  assert(files.every((f) => f.status === "added"));
  const pub = await pushRun(publisher, original);
  failedAttempt(pub, await jobs(pub));
  // Historical checks must have been fresh at the original attempt's completion.
  const end = Date.parse(String(pub.updated_at));
  assert(
    end <= Date.now() &&
      end >= Date.parse(String(pub.created_at)) &&
      end - Date.parse(String(pub.created_at)) < 5400000,
  );
  const ci = await host(pub, original, tree, end);
  assert.equal(
    digest({
      sha: original,
      tree,
      op,
      pr: 34,
      policy: digest(ctx.policy),
      manifest: hash(encode(ctx.row)),
      ...ci,
    }),
    binding,
    "original CI binding",
  );
  const pack = await get("actions/artifacts/18346999708");
  same(pack, {
    id: 18346999708,
    name: "release.tgz",
    expired: false,
    digest: "sha256:" + ctx.row.sha256,
    size_in_bytes: ctx.row.size,
  });
  assert(Date.parse(String(pack.expires_at)) > Date.now());
  same(object(pack.workflow_run), {
    id: op,
    head_sha: original,
    head_branch: "main",
    repository_id: repositoryId,
    head_repository_id: repositoryId,
  });
}

/** @param {Context} ctx */
async function current(ctx) {
  const active = await get("actions/runs/" + ctx.run);
  same(active, {
    id: ctx.run,
    path: workflow,
    event: "workflow_dispatch",
    status: "in_progress",
    conclusion: null,
    head_sha: ctx.sha,
    head_branch: "main",
    run_number: 1,
    run_attempt: 1,
  });
  for (const actor of [active.actor, active.triggering_actor])
    same(object(actor), owner);
  for (const project of [active.repository, active.head_repository])
    same(object(project), identity);
  const age = Date.now() - Date.parse(String(active.created_at));
  assert(age >= 0 && age < 12 * 60000, "dispatch expired");
  const [pr, ...more] = (
    await list("commits/" + ctx.sha + "/pulls?per_page=100")
  ).filter((p) => p.merge_commit_sha === ctx.sha);
  assert(pr && !more.length);
  const promotion = await get("pulls/" + pr.number);
  same(promotion, { merged: true, draft: false, merge_commit_sha: ctx.sha });
  same(object(promotion.merged_by), owner);
  same(object(promotion.base), { ref: "main" });
  same(object(promotion.head), { ref: "develop", sha: ctx.head });
  for (const side of [promotion.head, promotion.base])
    same(object(object(side).repo), identity);
  const pub = await pushRun(publisher, ctx.sha);
  same(pub, { path: flow, conclusion: "success" });
  same(object(pub.head_commit), {
    id: ctx.sha,
    tree_id: git("rev-parse", "HEAD^{tree}"),
  });
  const gates = await jobs(pub);
  assert.deepEqual(gates.map((j) => j.name).sort(), [
    "Verify npm release",
    "claim",
    "evidence",
    "finalize",
    "gate",
    "prepare",
    "submit",
  ]);
  for (const j of gates)
    same(j, { conclusion: j.name === "gate" ? "success" : "skipped" });
  await host(pub, ctx.sha, git("rev-parse", "HEAD^{tree}"), Date.now());
  const [marker, tag] = names(ctx.row);
  for (const [name, oid] of [
    [marker, "f977d1786de8b7165ace359a8350f05a6b8e1a95"],
    [tag, "9548a7048fd50e5587db8ef97374fa6c07e62a3c"],
  ]) {
    const ref = await get("git/ref/tags/" + name);
    same(ref, { ref: "refs/tags/" + name });
    same(object(ref.object), { type: "tag", sha: oid });
    const annotated = await get("git/tags/" + oid);
    same(annotated, { sha: oid, tag: name });
    same(object(annotated.object), { type: "commit", sha: original });
    assert(
      annotated.message === binding || annotated.message === binding + "\n",
    );
  }
  const policy = ctx.policy;
  const rule = await get("rulesets/" + policy.id);
  const rules = await readMainRules(requiredEnv("GH_TOKEN"));
  const branchRule = await get("rulesets/" + mainRuleset);
  const branch = await get("branches/main");
  protection(branch, ctx.sha, { ...rule, rules: rows(rule.rules) }, policy);
  mainProtection(branch, ctx.sha, rules, policy, branchRule);
}

/** @param {() => Promise<Awaited<ReturnType<typeof verifyRegistry>>>} read @param {() => Promise<void>} pause */
export async function readAttestation(read, pause) {
  for (let i = 0; ; i++) {
    try {
      return await read();
    } catch (error) {
      if (!(error instanceof AttestationPending) || i === 3) throw error;
      await pause();
    }
  }
}

/** @param {Context} ctx */
async function published(ctx) {
  const row = ctx.row;
  const meta = await registryState(row, [], true);
  const keys = await fetch("https://registry.npmjs.org/-/npm/v1/keys", {
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  assert.equal(keys.status, 200);
  const trusted = rows(object(await keys.json()).keys);
  const signatures = rows(meta.dist.signatures);
  assert(
    signatures.some((s) =>
      trusted.some(
        (k) =>
          typeof k.key === "string" &&
          typeof s.sig === "string" &&
          typeof k.keyid === "string" &&
          k.keyid === s.keyid &&
          k.keytype === "ecdsa-sha2-nistp256" &&
          (k.expires === null || Date.parse(String(k.expires)) > Date.now()) &&
          verify(
            "sha256",
            Buffer.from(row.name + "@" + row.version + ":" + row.integrity),
            { key: Buffer.from(k.key, "base64"), type: "spki", format: "der" },
            Buffer.from(s.sig, "base64"),
          ),
      ),
    ),
    "registry signature",
  );
  const result = await readAttestation(
    () => verifyRegistry(row, meta, original, op),
    () => delay(5000),
  );
  assert.equal(
    digest([binding, proof, result.proof, hash(result.raw)]),
    verified,
    "verified bytes and provenance",
  );
  install(result.raw, row);
}

/** @param {Fields} draft @param {Fields} expected @param {string} pinnedRevision */
export function checkDraft(draft, expected, pinnedRevision) {
  same(draft, { id: draftId });
  const state = revision(draft, expected);
  assert.equal(digest(state), pinnedRevision, "consumed draft revision");
  return state;
}

/** @param {Fields} expected @param {string} pinnedRevision */
async function snapshot(expected, pinnedRevision) {
  const matches = (await list("releases?per_page=100")).filter(
    (r) => r.tag_name === expected.tag_name,
  );
  assert.equal(matches.length, 1);
  checkDraft(matches[0], expected, pinnedRevision);
  assert.deepEqual(await list(release + "/assets"), []);
  const { data, etag } = await request(release);
  const state = checkDraft(object(data), expected, pinnedRevision);
  // A weak validator cannot be used for strong comparison (RFC 9110 §13.1.1).
  assert(
    typeof etag === "string" && /^"[a-zA-Z0-9_-]+"$/.test(etag),
    "HOLD: missing, weak or invalid draft validator",
  );
  return { etag, state };
}

/**
 * Even two identical strong validators cannot rule out a later edit or a
 * server that ignores preconditions. No input, flag or header enables writes.
 * @param {Fields} expected
 * @param {string} pinnedRevision
 * @param {() => Promise<void>} recheck
 */
export async function reviewWindow(expected, pinnedRevision, recheck) {
  const initial = await snapshot(expected, pinnedRevision);
  await recheck();
  assert.deepEqual(
    await snapshot(expected, pinnedRevision),
    initial,
    "draft changed",
  );
  throw new Error("HOLD: atomic release update is not guaranteed");
}

async function recover() {
  const sha = git("rev-parse", "HEAD");
  authorize(
    process.env,
    object(JSON.parse(readFile(requiredEnv("GITHUB_EVENT_PATH")))),
    sha,
  );
  pinnedNpm();
  const ctx = context(sha);
  await current(ctx);
  await historical(ctx);
  await reviewWindow(ctx.draft, rev, async () => {
    await published(ctx);
    await historical(ctx);
    await current(ctx);
  });
}
// The dormant template must not launch a live preflight or a mutation.
if (import.meta.main) throw new Error("HOLD: UI 0.1.0 recovery is disabled");
