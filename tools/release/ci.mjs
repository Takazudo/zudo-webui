import assert from "node:assert/strict";
import { candidate, main, object, readFile, requiredEnv } from "./contract.mjs";
import { rehearse } from "./rehearse.mjs";

const env = process.env;
const event = object(JSON.parse(readFile(requiredEnv("GITHUB_EVENT_PATH"))));
const review =
  env.GITHUB_EVENT_NAME === "pull_request" && env.GITHUB_BASE_REF === "main";
const push =
  env.GITHUB_EVENT_NAME === "push" && env.GITHUB_REF === main && !event.created;
if (review || push) {
  const base = review
    ? object(object(event.pull_request).base).sha
    : event.before;
  assert(typeof base === "string", "missing main base SHA");
  const row = candidate(base);
  if (row) rehearse(row.slug, row.version);
  else console.log("HOLD — no release changes");
} else console.log("HOLD — outside main review or push");
