import assert from "node:assert/strict";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import {
  candidate,
  encode,
  git,
  hash,
  history,
  object,
  paths,
  readFile,
  repo,
  repositoryId,
  requiredEnv,
  same,
} from "./contract.mjs";
import {
  push,
  merger,
  protection,
  mainProtection,
  mainRuleset,
  readMainRules,
  checksId,
  runIdentity,
  uniqueRun,
  evidence,
  names,
  noCollision,
  draftBody,
  sameRelease,
  revision,
} from "./guards.mjs";
import { rehearse, checkArchive } from "./rehearse.mjs";
import {
  registryState,
  verifyRegistry,
  Pending,
  AttestationPending,
  submit,
  install,
} from "./registry.mjs";
import { pinnedNpm } from "./runtime.mjs";

/** @typedef {Record<string, unknown>} Fields */
/** @typedef {Fields & {slug:string,version:string,sha256:string,integrity:string,size:number}} Release */
/**
 * @typedef {object} Context
 * @property {string} sha
 * @property {string} tree
 * @property {number} op
 * @property {Fields} event
 * @property {Release} row
 * @property {Fields[]} prior
 * @property {ReturnType<typeof draftBody>} draft
 */

/** @param {unknown} value */
function records(value) {
  assert(Array.isArray(value), "expected JSON array");
  return value.map(object);
}
const env = process.env;
/** @param {unknown} data */
const digest = (data) => hash(JSON.stringify(data));
/**
 * @param {string} key
 * @param {number | string} value
 */
function output(key, value) {
  assert.match(String(value), /^[a-f0-9]+$/);
  appendFileSync(requiredEnv("GITHUB_OUTPUT"), key + "=" + value + "\n");
}
/** @param {unknown} value */
function id(value) {
  assert(
    (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) ||
      typeof value === "number",
    "positive ID",
  );
  const n = Number(value);
  assert(Number.isSafeInteger(n) && n > 0, "positive ID");
  return n;
}
/**
 * @param {string} path
 * @param {Fields} [body]
 * @returns {Promise<unknown>}
 */
async function request(path, body, patch = false) {
  const response = await fetch(
    "https://api.github.com/repos/" + repo + "/" + path,
    {
      method: patch ? "PATCH" : body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      headers: {
        Authorization: "Bearer " + requiredEnv("GH_TOKEN"),
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    },
  );
  assert.equal(
    response.status,
    body && !patch ? 201 : 200,
    "GitHub " + path + " " + response.status,
  );
  return response.json();
}
/**
 * @param {string} path
 * @param {Fields} [body]
 */
async function api(path, body, patch = false) {
  return object(await request(path, body, patch));
}
/** @param {string} path */
async function list(path) {
  return records(await request(path));
}
/** @param {Context} ctx */
async function inspect(ctx) {
  const { row, sha, event, op } = ctx;
  const policy = object(JSON.parse(readFile("tools/release/policy.json")));
  const rule = await api("rulesets/" + id(policy.id));
  protection(
    await api("branches/main"),
    sha,
    { ...rule, rules: records(rule.rules) },
    policy,
  );
  const commit = await api("commits/" + sha);
  const prs = await list("commits/" + sha + "/pulls?per_page=100");
  const matching = prs.filter(
    (p) =>
      p.merge_commit_sha === sha &&
      object(p.base).ref === "main" &&
      p.merged_at,
  );
  assert.equal(matching.length, 1, "merged PR");
  const pr = await api("pulls/" + id(matching[0].number));
  const mergedFiles = records(commit.files);
  merger(env, event, { ...commit, files: mergedFiles }, pr, row);
  const files = await list("pulls/" + id(pr.number) + "/files");
  assert.deepEqual(
    files.map((f) => [f.filename, f.status]).sort(),
    mergedFiles.map((f) => [f.filename, f.status]).sort(),
  );
  const run = await api("actions/runs/" + op);
  // Recheck the head after the PR reads, together with all effective rules.
  const rules = await readMainRules(env.GH_TOKEN);
  const revision = await api("rulesets/" + mainRuleset);
  mainProtection(await api("branches/main"), sha, rules, policy, revision);
  runIdentity(run, sha, ctx.tree, true);
  assert.equal(run.id, op);
  return { run, pr: id(pr.number), policy: digest(policy) };
}
/**
 * @param {string} sha
 * @param {number} workflow
 */
async function runs(sha, workflow) {
  const list = await api(
    "actions/workflows/" +
      workflow +
      "/runs?event=push&branch=main&head_sha=" +
      sha,
  );
  const run = uniqueRun({
    ...list,
    workflow_runs: records(list.workflow_runs),
  });
  return run === undefined ? undefined : object(run);
}
/**
 * @param {Context} ctx
 * @param {Awaited<ReturnType<typeof inspect>>} info
 * @param {boolean} wait
 */
async function readEvidence(ctx, info, wait) {
  const publisher = await runs(ctx.sha, id(info.run.workflow_id));
  assert.equal(publisher?.id, ctx.op, "concurrent publication");
  let first;
  for (let i = 0; i < (wait ? 70 : 1); i++) {
    const run = await runs(ctx.sha, checksId);
    if (run) {
      runIdentity(run, ctx.sha, ctx.tree, false);
      first ??= run.id;
      assert.equal(run.id, first);
      if (run.status === "completed") {
        const path = "actions/runs/" + id(run.id);
        const jobs = await api(path + "/attempts/1/jobs?per_page=100");
        const allJobs = records(jobs.jobs);
        assert.equal(jobs.total_count, allJobs.length);
        const checks = allJobs
          .filter((j) => j.name === "verify")
          .map((j) => ({ ...j, steps: records(j.steps) }));
        const artifacts = await api(path + "/artifacts");
        const allArtifacts = records(artifacts.artifacts);
        assert.equal(artifacts.total_count, allArtifacts.length);
        const site = allArtifacts.filter((a) => a.name === "site-1.tar");
        assert.equal(site.length, 1);
        return evidence(info.run, run, checks, site[0]);
      }
    } else assert(!first, "lost CI");
    if (wait) await delay(25000);
  }
  throw Error("independent CI incomplete");
}
/** @param {string} name */
async function ref(name) {
  const rows = await list("git/matching-refs/tags/" + name);
  return rows.find((r) => r.ref === "refs/tags/" + name);
}
/** @param {Release} row */
async function vacant(row) {
  const refs = await Promise.all(names(row).map(ref));
  for (let page = 1; page <= 100; page++) {
    const batch = await list("releases?per_page=100&page=" + page);
    noCollision(refs, batch, row);
    if (batch.length < 100) return;
  }
  throw Error("incomplete releases");
}
/**
 * @param {string} name
 * @param {string} oid
 * @param {Context} ctx
 * @param {string} binding
 */
async function tagCheck(name, oid, ctx, binding) {
  assert.match(oid, /^[0-9a-f]{40}$/);
  same(object((await ref(name))?.object), { type: "tag", sha: oid });
  const tag = await api("git/tags/" + oid);
  same(tag, { sha: oid, tag: name });
  assert(tag.message === binding || tag.message === binding + "\n");
  same(object(tag.object), { type: "commit", sha: ctx.sha });
}
/**
 * @param {Context} ctx
 * @param {string} binding
 */
async function claim(ctx, binding) {
  const oids = [];
  // POST only. The first successful marker creation permanently consumes this version.
  for (const name of names(ctx.row)) {
    const tag = await api("git/tags", {
      tag: name,
      message: binding,
      object: ctx.sha,
      type: "commit",
    });
    assert(
      typeof tag.sha === "string" && /^[0-9a-f]{40}$/.test(tag.sha),
      "tag object SHA",
    );
    const created = await api("git/refs", {
      ref: "refs/tags/" + name,
      sha: tag.sha,
    });
    same(object(created.object), { type: "tag", sha: tag.sha });
    await tagCheck(name, tag.sha, ctx, binding);
    oids.push(tag.sha);
  }
  const draft = await api("releases", ctx.draft);
  const rev = revision(await api("releases/" + id(draft.id)), ctx.draft);
  assert.deepEqual(rev, revision(draft, ctx.draft));
  output("marker", oids[0]);
  output("tag", oids[1]);
  output("draft", rev.id);
  output("revision", digest(rev));
  output("proof", digest([binding, ctx.draft, rev.id, digest(rev)]));
}
/**
 * @param {Context} ctx
 * @param {string} binding
 */
async function claimed(ctx, binding) {
  const [marker, tag] = names(ctx.row);
  await tagCheck(marker, requiredEnv("MARKER"), ctx, binding);
  await tagCheck(tag, requiredEnv("TAG"), ctx, binding);
  // GitHub hides drafts from read tokens. Bind the claim job's readback until finalize.
  assert.equal(
    env.PROOF,
    digest([binding, ctx.draft, id(env.DRAFT), env.REVISION]),
  );
}
/** @param {Context} ctx */
async function finalize(ctx) {
  const path = "releases/" + id(env.DRAFT);
  assert.deepEqual(await list(path + "/assets"), []);
  const rev = revision(await api(path), ctx.draft);
  assert.equal(digest(rev), env.REVISION, "draft changed");
  const result = await api(path, { draft: false }, true);
  for (const r of [
    result,
    await api(path),
    await api("releases/tags/" + ctx.draft.tag_name),
  ]) {
    sameRelease(r, {
      ...ctx.draft,
      draft: false,
      id: rev.id,
      node_id: rev.node,
      assets: [],
    });
    assert(r.published_at);
  }
}
/** @param {Context} ctx */
async function packageArtifact(ctx) {
  const a = await api("actions/artifacts/" + id(env.PACK_ID));
  same(a, {
    name: "release.tgz",
    expired: false,
    digest: "sha256:" + ctx.row.sha256,
    size_in_bytes: ctx.row.size,
  });
  same(object(a.workflow_run), {
    id: ctx.op,
    head_sha: ctx.sha,
    head_branch: "main",
    repository_id: repositoryId,
    head_repository_id: repositoryId,
  });
  assert.equal(env.PACK_DIGEST, ctx.row.sha256);
}
/**
 * Only repeat the registry reads. Finalize has already verified this version
 * and may wait solely for the attestations endpoint to propagate.
 * @param {"verify" | "finalize"} mode
 * @param {() => ReturnType<typeof verifyRegistry>} read
 * @param {(ms: number) => Promise<void>} [pause]
 */
export async function publicRead(mode, read, pause = delay) {
  const verify = mode === "verify";
  for (let i = 0; i < (verify ? 40 : 4); i++) {
    try {
      return await read();
    } catch (error) {
      if (verify) {
        if (!(error instanceof Pending)) throw error;
        await pause(25000);
      } else {
        if (!(error instanceof AttestationPending) || i === 3) throw error;
        await pause(5000);
      }
    }
  }
  throw Error("registry pending — never retry submit");
}
/** @param {string} mode */
async function publisher(mode) {
  assert.equal(mode, env.GITHUB_JOB);
  const event = object(JSON.parse(readFile(requiredEnv("GITHUB_EVENT_PATH"))));
  assert(typeof event.before === "string", "push base");
  const sha = git("rev-parse", "HEAD");
  push(env, event, sha);
  const row = candidate(event.before);
  if (!row && mode === "gate") return console.log("HOLD — no release changes");
  assert(row);
  const ctx = {
    sha,
    row,
    event,
    op: id(env.GITHUB_RUN_ID),
    tree: git("rev-parse", "HEAD^{tree}"),
    prior: history(row.slug, event.before),
    draft: draftBody(row, readFile(paths(row.slug, row.version).notes), sha),
  };
  // Detect incompatible publisher tooling before reserving a version.
  const { npm, evidence: runtime } = pinnedNpm();
  console.log({ runtime });
  for (const group of Object.values(object(row.dependencies))) {
    for (const [name, range] of Object.entries(object(group))) {
      assert(typeof range === "string", "dependency range");
      const spec = npm("npm-package-arg").resolve(name, range);
      assert(
        ["range", "version"].includes(spec.type) && spec.registry,
        "invalid dependency",
      );
    }
  }
  const info = await inspect(ctx);
  if (mode === "gate") {
    await vacant(row);
    await registryState(row, ctx.prior, false);
    return output("candidate", "1");
  }
  const ci = await readEvidence(ctx, info, mode === "evidence");
  const receipt = {
    sha,
    tree: ctx.tree,
    op: ctx.op,
    pr: info.pr,
    policy: info.policy,
    manifest: hash(encode(row)),
    ...ci,
  };
  const binding = digest(receipt);
  console.log({ receipt, binding });
  if (mode === "evidence") {
    await inspect(ctx);
    await vacant(row);
    await registryState(row, ctx.prior, false);
    return output("binding", binding);
  }
  assert.equal(env.BINDING, binding);
  if (mode === "prepare" || mode === "claim") {
    await vacant(row);
    await registryState(row, ctx.prior, false);
    if (mode === "prepare") {
      const raw = rehearse(row.slug, row.version);
      checkArchive(raw, row);
      writeFileSync(requiredEnv("RUNNER_TEMP") + "/release.tgz", raw, {
        flag: "wx",
      });
      return;
    }
    await packageArtifact(ctx);
    await inspect(ctx);
    return claim(ctx, binding);
  }
  await packageArtifact(ctx);
  await claimed(ctx, binding);
  if (mode === "submit") {
    const raw = readFileSync(
      requiredEnv("RUNNER_TEMP") + "/approved/release.tgz",
    );
    checkArchive(raw, row);
    await registryState(row, ctx.prior, false);
    await inspect(ctx);
    return submit(raw, row, env);
  }
  assert(mode === "verify" || mode === "finalize");
  const { raw, proof } = await publicRead(mode, async () => {
    const meta = await registryState(ctx.row, ctx.prior, true);
    return verifyRegistry(ctx.row, meta, ctx.sha, ctx.op);
  });
  const verified = digest([binding, env.PROOF, proof, hash(raw)]);
  if (mode === "verify") {
    install(raw, row);
    return output("verified", verified);
  }
  assert.equal(env.VERIFIED, verified);
  await claimed(ctx, binding);
  await inspect(ctx);
  return finalize(ctx);
}
if (import.meta.main) await publisher(process.argv[2]);
