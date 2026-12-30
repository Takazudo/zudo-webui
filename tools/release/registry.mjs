import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { realpathSync, writeFileSync, readFileSync } from "node:fs";
import {
  flow,
  main,
  owner,
  repo,
  repositoryId,
  same,
  hash,
  target,
} from "./contract.mjs";
import { checkArchive, temporary, cleanEnv } from "./rehearse.mjs";

// REST fields are validated at runtime before being used as evidence.
/** @typedef {Record<string, any>} ApiRecord */

const registry = "https://registry.npmjs.org/";
const stage = "0.0.0-stage";
const slsa = "https://slsa.dev/provenance/v1";
const npmVersion = "11.21.3"; // bundled with official Node 26.15.0
/** @param {string} name */
const encoded = (name) => name.replace("/", "%2f");

export class Pending extends Error {}
/** @param {string} path */
async function get(path, binary = false) {
  const response = await fetch(registry + path, {
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (response.status === 404) throw new Pending("registry 404");
  assert.equal(response.status, 200, "registry read");
  return binary
    ? Buffer.from(await response.arrayBuffer())
    : JSON.parse(await response.text());
}

/**
 * @param {ApiRecord & {maintainers:{name:string}[]}} doc
 * @param {ApiRecord} row
 * @param {ApiRecord[]} prior
 */
export function registered(doc, row, prior, after = false) {
  assert.equal(doc.name, row.name);
  assert(
    doc.maintainers.some((m) => m.name === "takazudo"),
    "maintainer",
  );
  const versions = doc.versions,
    tags = doc["dist-tags"];
  const used = new Set([
    ...Object.keys(versions),
    ...Object.values(tags),
    ...Object.keys(doc.time).filter(
      (x) => !["created", "modified"].includes(x),
    ),
  ]);
  const expected = new Map(prior.map((x) => [x.version, x.integrity]));
  if (after) expected.set(row.version, row.integrity);
  else assert(!used.has(row.version), "already reserved or published");
  for (const v of used)
    assert(v === stage || expected.has(v), "unrecognized version");
  for (const [v, integrity] of expected) {
    if (after && v === row.version && !versions[v])
      throw new Pending("version");
    assert(
      versions[v] &&
        !versions[v].stub &&
        versions[v].dist.integrity === integrity,
      "registry chain",
    );
  }
  const previous =
    row.previous ??
    (versions[stage] && tags.latest === stage ? stage : undefined);
  if (after && tags.latest === previous) throw new Pending("latest");
  assert.equal(tags.latest, after ? row.version : previous, "latest");
}
/**
 * @param {ApiRecord} row
 * @param {ApiRecord[]} prior
 * @param {boolean} after
 */
export async function registryState(row, prior, after) {
  if (row.slug === "create-zudo-webui") {
    const ui = await get(encoded(target("zudo-webui").name));
    assert.equal(ui.name, target("zudo-webui").name);
    assert.equal(ui["dist-tags"].latest, row.webui.version);
    assert.equal(
      ui.versions[row.webui.version].dist.integrity,
      row.webui.integrity,
      "publish webui first",
    );
  }
  const doc = await get(encoded(row.name));
  registered(doc, row, prior, after);
  return doc.versions[row.version];
}
/**
 * @param {ApiRecord} row
 * @param {string} sha
 * @param {number} run
 * @param {Buffer} raw
 */
export function provenance(row, sha, run, raw) {
  const repository = "https://github.com/" + repo;
  const workflow = repository + "/" + flow + "@" + main;
  const invocationId = repository + "/actions/runs/" + run + "/attempts/1";
  const github = {
    event_name: "push",
    repository_id: String(repositoryId),
    repository_owner_id: String(owner.id),
  };
  const statement = {
    _type: "https://in-toto.io/Statement/v1",
    predicateType: slsa,
    subject: [
      {
        name: "pkg:npm/%40takazudo/" + row.slug + "@" + row.version,
        digest: { sha512: hash(raw, "sha512") },
      },
    ],
    predicate: {
      buildDefinition: {
        buildType:
          "https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1",
        externalParameters: { workflow: { ref: main, repository, path: flow } },
        internalParameters: { github },
        resolvedDependencies: [
          { uri: "git+" + repository + "@" + main, digest: { gitCommit: sha } },
        ],
      },
      runDetails: {
        builder: { id: "https://github.com/actions/runner/github-hosted" },
        metadata: { invocationId },
      },
    },
  };
  const values = {
    9: workflow,
    10: sha,
    11: "github-hosted",
    12: repository,
    13: sha,
    14: main,
    15: String(repositoryId),
    17: String(owner.id),
    18: workflow,
    19: sha,
    20: "push",
    21: invocationId,
    22: "public",
  };
  /** @type {Record<string,Buffer>} */
  const certificateOIDs = {};
  for (const [key, value] of Object.entries(values)) {
    const bytes = Buffer.from(value);
    assert(bytes.length < 128);
    certificateOIDs["1.3.6.1.4.1.57264.1." + key] = Buffer.concat([
      Buffer.from([12, bytes.length]),
      bytes,
    ]);
  }
  return {
    statement,
    policy: {
      certificateOIDs,
      certificateIdentityURI: "^" + workflow.replaceAll(".", "\\.") + "$",
      certificateIssuer: "https://token.actions.githubusercontent.com",
      ctLogThreshold: 1,
      tlogThreshold: 1,
    },
  };
}
export function pinnedNpm() {
  assert.equal(process.version, "v26.15.0");
  const path = realpathSync(join(dirname(process.execPath), "npm"));
  const npm = createRequire(path);
  assert.equal(npm("../package.json").version, npmVersion);
  return { path, npm };
}
/**
 * @param {ApiRecord & {sha256:string,integrity:string,size:number}} row
 * @param {ApiRecord} meta
 * @param {string} sha
 * @param {number} run
 */
export async function verifyRegistry(row, meta, sha, run) {
  same(meta, {
    name: row.name,
    version: row.version,
    repository: row.repository,
  });
  const tarball = row.name + "/-/" + row.slug + "-" + row.version + ".tgz";
  const attest =
    "-/npm/v1/attestations/" + encoded(row.name) + "@" + row.version;
  same(meta.dist, {
    tarball: registry + tarball,
    integrity: row.integrity,
    fileCount: row.files,
    unpackedSize: row.unpacked,
  });
  if (!meta.dist.attestations) throw new Pending("attestations");
  assert.equal(meta.dist.attestations.url, registry + attest);
  assert.equal(meta.dist.attestations.provenance.predicateType, slsa);
  const raw = await get(tarball, true);
  checkArchive(raw, row);
  /** @type {ApiRecord[]} */
  const attestations = (await get(attest)).attestations;
  const proofs = attestations.filter((a) => a.predicateType === slsa);
  assert.equal(proofs.length, 1);
  const { bundle } = proofs[0];
  const { statement, policy } = provenance(row, sha, run, raw);
  assert.equal(bundle.dsseEnvelope.payloadType, "application/vnd.in-toto+json");
  assert.deepEqual(
    JSON.parse(
      Buffer.from(bundle.dsseEnvelope.payload, "base64").toString("utf8"),
    ),
    statement,
  );
  const { npm } = pinnedNpm();
  await npm("sigstore").verify(bundle, policy);
  return { raw, proof: hash(JSON.stringify(bundle)) };
}
/**
 * @param {Buffer} raw
 * @param {ApiRecord} row
 */
export function install(raw, row) {
  temporary((home) => {
    writeFileSync(join(home, "package.json"), "{}");
    writeFileSync(join(home, "public.tgz"), raw);
    execFileSync(
      process.execPath,
      [
        pinnedNpm().path,
        "install",
        "./public.tgz",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--registry=" + registry,
      ],
      { cwd: home, env: cleanEnv(home), timeout: 180000 },
    );
    const installed = JSON.parse(
      readFileSync(
        join(home, "node_modules", row.name, "package.json"),
        "utf8",
      ),
    );
    same(installed, {
      name: row.name,
      version: row.version,
      repository: row.repository,
    });
    assert.equal(
      JSON.parse(readFileSync(join(home, "package-lock.json"), "utf8"))
        .packages["node_modules/" + row.name].integrity,
      row.integrity,
    );
  });
}
// Only the submit job calls this. npm receives no GH_TOKEN, npmrc or inherited npm settings.
/**
 * @param {Buffer} raw
 * @param {ApiRecord & {sha256:string,integrity:string,size:number}} row
 * @param {NodeJS.ProcessEnv} env
 */
export function submit(raw, row, env) {
  checkArchive(raw, row);
  assert(
    env.ACTIONS_ID_TOKEN_REQUEST_TOKEN && env.ACTIONS_ID_TOKEN_REQUEST_URL,
    "OIDC required",
  );
  temporary((home) => {
    const path = join(home, "release.tgz");
    writeFileSync(path, raw, { flag: "wx" });
    const isolated = cleanEnv(home);
    for (const key of [
      "ACTIONS_ID_TOKEN_REQUEST_URL",
      "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
      "RUNNER_ENVIRONMENT",
      "GITHUB_ACTIONS",
      "GITHUB_REPOSITORY",
      "GITHUB_REPOSITORY_ID",
      "GITHUB_REPOSITORY_OWNER_ID",
      "GITHUB_REF",
      "GITHUB_SHA",
      "GITHUB_SERVER_URL",
      "GITHUB_EVENT_NAME",
      "GITHUB_WORKFLOW_REF",
      "GITHUB_WORKFLOW_SHA",
      "GITHUB_RUN_ID",
      "GITHUB_RUN_ATTEMPT",
      "GITHUB_WORKFLOW",
      "GITHUB_JOB",
    ])
      isolated[key] = env[key];
    execFileSync(
      process.execPath,
      [
        pinnedNpm().path,
        "publish",
        path,
        "--access",
        "public",
        "--provenance",
        "--ignore-scripts",
        "--tag",
        "latest",
        "--registry=" + registry,
        "--fetch-retries=0",
      ],
      { cwd: home, env: isolated, stdio: "inherit", timeout: 180000 },
    );
  });
}
