import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../../tools/release/contract.mjs";
import {
  mainProtection as verifyMain,
  readMainRules,
} from "../../tools/release/guards.mjs";

const sha = "a".repeat(40);
const pin = { id: 1, checks: ["verify"] };
const branch = {
  name: "main",
  protected: true,
  commit: { sha },
  protection: {
    enabled: false,
    required_status_checks: { contexts: [], checks: [] },
  },
};
/** @param {string} context */
function classic(context) {
  return {
    ...branch,
    protection: {
      enabled: true,
      required_status_checks: {
        contexts: [context],
        checks: [{ context, app_id: 15368 }],
      },
    },
  };
}
const source = {
  ruleset_source: repo,
  ruleset_source_type: "Repository",
  ruleset_id: 30967796,
};
const status = {
  ...source,
  type: "required_status_checks",
  parameters: {
    strict_required_status_checks_policy: false,
    required_status_checks: [{ context: "verify", integration_id: 15368 }],
  },
};
const pr = {
  ...source,
  type: "pull_request",
  parameters: {
    allowed_merge_methods: ["merge"],
    required_approving_review_count: 0,
    dismiss_stale_reviews_on_push: false,
    require_code_owner_review: false,
    require_last_push_approval: false,
    required_review_thread_resolution: false,
  },
};
const rules = [
  status,
  pr,
  { ...source, type: "deletion" },
  { ...source, type: "non_fast_forward" },
];

const revision = {
  id: source.ruleset_id,
  updated_at: "2026-12-31T10:06:22.373Z",
  target: "branch",
  enforcement: "active",
  source: repo,
  source_type: "Repository",
  conditions: {
    ref_name: {
      include: ["refs/heads/main", "refs/heads/develop"],
      exclude: [],
    },
  },
  rules,
};
/** @param {object} snapshot @param {string} head @param {unknown} effective @param {object} policy */
function mainProtection(snapshot, head, effective, policy) {
  verifyMain(snapshot, head, effective, policy, revision);
}
test("main ruleset timestamps must match the exact reviewed millisecond", () => {
  const updated_at = "2026-12-31T19:06:22.373+09:00";
  verifyMain(branch, sha, rules, pin, { ...revision, updated_at });
  for (const change of [
    { updated_at: "2026-12-31T19:06:22.372+09:00" },
    { updated_at: "2026-12-31T19:06:22.374+09:00" },
    { updated_at: "2026-12-31T10:06:22.373-00:00" },
    { updated_at: "2026-12-31T10:06:22.373" },
    { updated_at: "2026-12-31T19:06:22.3739+09:00" },
    { source_type: "Organization" },
    { source: "other/repo" },
  ])
    assert.throws(() =>
      verifyMain(branch, sha, rules, pin, {
        ...revision,
        updated_at,
        ...change,
      }),
    );
});
test("branch rule revision, target, bypass and PR settings remain independent of the tag pin", () => {
  for (const change of [
    { id: pin.id },
    { target: "tag" },
    { enforcement: "disabled" },
    { updated_at: "2026-12-31T10:06:22.374Z" },
    { conditions: { ref_name: { include: ["refs/heads/main"], exclude: [] } } },
    { bypass_actors: [{}] },
    { rules: rules.slice(1) },
  ])
    assert.throws(() =>
      verifyMain(branch, sha, rules, pin, { ...revision, ...change }),
    );
  const changed = [
    status,
    {
      ...pr,
      parameters: { ...pr.parameters, required_approving_review_count: 1 },
    },
    ...rules.slice(2),
  ];
  assert.throws(() =>
    verifyMain(branch, sha, changed, pin, { ...revision, rules: changed }),
  );
});
test("effective verify works with empty classic protection or the same classic check", () => {
  mainProtection(branch, sha, rules, pin);
  mainProtection(classic("verify"), sha, rules, pin);
  assert.throws(() => mainProtection(classic("verify"), sha, [], pin));
  assert.throws(() =>
    mainProtection(
      {
        ...branch,
        protection: { required_status_checks: { contexts: ["verify"] } },
      },
      sha,
      rules,
      pin,
    ),
  );
});
test("compare the full union, including additional applicable rulesets", () => {
  const extra = {
    ...status,
    ruleset_id: 2,
    parameters: {
      ...status.parameters,
      required_status_checks: [{ context: "lint", integration_id: 15368 }],
    },
  };
  const all = [extra, ...rules];
  mainProtection(classic("build"), sha, all, {
    ...pin,
    checks: ["lint", "verify", "build"],
  });
  assert.throws(() => mainProtection(branch, sha, all, pin));
  assert.throws(() => mainProtection(classic("build"), sha, rules, pin));
  assert.throws(() =>
    mainProtection(
      branch,
      sha,
      [
        ...rules,
        {
          ...extra,
          parameters: {
            ...extra.parameters,
            required_status_checks: [{ context: "verify", integration_id: 42 }],
          },
        },
      ],
      pin,
    ),
  );
});
test("a wrong issuer, missing or ambiguous rule, scope drift or partial PR policy blocks release", () => {
  for (const r of rules)
    assert.throws(() =>
      mainProtection(
        classic("verify"),
        sha,
        rules.filter((x) => x !== r),
        pin,
      ),
    );
  for (const change of [
    { ruleset_id: pin.id },
    { ruleset_id: 2 },
    { ruleset_source: "other" },
    { ruleset_source_type: "Organization" },
    { type: "creation" },
    { parameters: {} },
    ...[
      [],
      [{ context: "verify" }],
      [{ context: "verify", integration_id: 42 }],
      [
        ...status.parameters.required_status_checks,
        ...status.parameters.required_status_checks,
      ],
    ].map((required_status_checks) => ({
      parameters: { ...status.parameters, required_status_checks },
    })),
  ])
    assert.throws(() =>
      mainProtection(
        branch,
        sha,
        [{ ...status, ...change }, ...rules.slice(1)],
        pin,
      ),
    );
  for (const parameters of [
    {},
    { ...pr.parameters, allowed_merge_methods: ["squash"] },
  ])
    assert.throws(() =>
      mainProtection(
        branch,
        sha,
        [status, { ...pr, parameters }, ...rules.slice(2)],
        pin,
      ),
    );
  assert.throws(() => mainProtection(branch, sha, [...rules, status], pin));
  assert.throws(() =>
    mainProtection(branch, sha, rules, {
      ...pin,
      checks: ["verify", "verify"],
    }),
  );
  assert.throws(() =>
    mainProtection(branch, sha, rules, { ...pin, id: source.ruleset_id }),
  );
  assert.throws(() => mainProtection(branch, sha, undefined, pin));
});
test("fresh main snapshot and matching classic issuer evidence are mandatory", () => {
  const legacy = classic("verify");
  const checks = legacy.protection.required_status_checks;
  for (const change of [
    { name: "develop" },
    { commit: { sha: "b".repeat(40) } },
    { protected: false },
    { protection: { ...legacy.protection, enabled: false } },
    ...[
      { contexts: [] },
      { checks: [] },
      { checks: [{ context: "verify", app_id: 99 }] },
      { checks: [...checks.checks, ...checks.checks] },
    ].map((change) => ({
      protection: {
        enabled: true,
        required_status_checks: { ...checks, ...change },
      },
    })),
  ])
    assert.throws(() =>
      mainProtection({ ...legacy, ...change }, sha, rules, pin),
    );
});
test("effective main rules use a bounded complete GET with no permission or clock fallback", async () => {
  const date = new Date().toUTCString();
  const data = JSON.stringify(rules);
  const result = await readMainRules("fixture", async (url, init) => {
    assert.equal(
      url,
      "https://api.github.com/repos/" +
        repo +
        "/rules/branches/main?per_page=100",
    );
    assert.equal(init?.redirect, "error");
    assert.equal(init?.method ?? "GET", "GET");
    return new Response(data, { headers: { date } });
  });
  mainProtection(branch, sha, result, pin);
  await assert.rejects(
    readMainRules(undefined, async () => assert.fail("unexpected request")),
    /missing GitHub token/,
  );
  for (const status of [206, 401, 403, 404, 429, 500])
    await assert.rejects(
      readMainRules(
        "fixture",
        async () => new Response(data, { status, headers: { date } }),
      ),
    );
  /** @type {HeadersInit[]} */
  const invalidHeaders = [
    {},
    { date, link: "next" },
    { date: new Date(Date.now() - 120000).toUTCString() },
    { date: new Date(Date.now() + 120000).toUTCString() },
  ];
  for (const headers of invalidHeaders)
    await assert.rejects(
      readMainRules("fixture", async () => new Response(data, { headers })),
    );
  for (const body of [
    "{",
    "null",
    "{}",
    JSON.stringify(Array(100).fill(status)),
  ])
    await assert.rejects(
      readMainRules(
        "fixture",
        async () => new Response(body, { headers: { date } }),
      ),
    );
});
