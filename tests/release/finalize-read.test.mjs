import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { publicRead } from "../../tools/release/pipeline.mjs";
import { AttestationPending, Pending } from "../../tools/release/registry.mjs";

const receipt = { raw: Buffer.from("fixture"), proof: "verified proof" };

/** @param {Error[]} errors */
function fixture(errors) {
  let reads = 0;
  /** @type {number[]} */
  const pauses = [];
  return {
    read: async () => {
      const error = errors[reads++];
      if (error) throw error;
      return receipt;
    },
    pause: async (/** @type {number} */ ms) => {
      pauses.push(ms);
    },
    counts: () => ({ reads, pauses }),
  };
}

test("finalize returns the verified result after at most three attestation waits", async () => {
  for (const n of [0, 1, 2, 3]) {
    const f = fixture(
      Array(n).fill(new AttestationPending("attestations 404")),
    );
    assert.equal(await publicRead("finalize", f.read, f.pause), receipt);
    assert.deepEqual(f.counts(), { reads: n + 1, pauses: Array(n).fill(5000) });
  }
  const pending = new AttestationPending("attestations 404");
  const f = fixture(Array(4).fill(pending));
  await assert.rejects(
    publicRead("finalize", f.read, f.pause),
    (e) => e === pending,
  );
  assert.deepEqual(f.counts(), { reads: 4, pauses: [5000, 5000, 5000] });
});

test("finalize never retries other failures, even after a pending attestation", async () => {
  for (const failure of [
    new Pending("registry 404"),
    new Pending("attestations"),
    new Pending("version"),
    new Pending("latest"),
    new Error("attestations 404"),
    new Error("403"),
    new Error("invalid signature"),
    new Error("tarball digest"),
    new SyntaxError("JSON"),
    new Error("timeout"),
  ]) {
    for (const prefix of [[], [new AttestationPending()]]) {
      const f = fixture([...prefix, failure]);
      await assert.rejects(
        publicRead("finalize", f.read, f.pause),
        (e) => e === failure,
      );
      assert.deepEqual(f.counts(), {
        reads: prefix.length + 1,
        pauses: prefix.length ? [5000] : [],
      });
    }
  }
});

test("verify keeps its independent registry wait policy", async () => {
  const f = fixture([new Pending("version"), new AttestationPending()]);
  assert.equal(await publicRead("verify", f.read, f.pause), receipt);
  assert.deepEqual(f.counts(), { reads: 3, pauses: [25000, 25000] });
  const stale = fixture(Array(40).fill(new Pending()));
  await assert.rejects(
    publicRead("verify", stale.read, stale.pause),
    /never retry submit/,
  );
  assert.equal(stale.counts().reads, 40);
});

test("only registry reads repeat, and all final checks precede the single write", () => {
  const source = readFileSync("tools/release/pipeline.mjs", "utf8");
  assert.match(
    source,
    /await publicRead\(mode, async \(\) => \{\s*const meta = await registryState\(ctx\.row, ctx\.prior, true\);\s*return verifyRegistry\(ctx\.row, meta, ctx\.sha, ctx\.op\);\s*\}\);/,
  );
  assert.match(
    source,
    /assert\.equal\(env\.VERIFIED, verified\);\s*await claimed\(ctx, binding\);\s*await inspect\(ctx\);\s*return finalize\(ctx\);/,
  );
  assert.equal(source.match(/\bsubmit\(raw, row, env\)/g)?.length, 1);
  assert.equal(
    source.match(/api\(path, \{ draft: false \}, true\)/g)?.length,
    1,
  );
});
