import { candidate, main, readFile } from "./contract.mjs";
import { rehearse } from "./rehearse.mjs";

const env = process.env;
const event = JSON.parse(readFile(env.GITHUB_EVENT_PATH));
const base =
  env.GITHUB_EVENT_NAME === "pull_request" && env.GITHUB_BASE_REF === "main"
    ? event.pull_request.base.sha
    : env.GITHUB_EVENT_NAME === "push" &&
        env.GITHUB_REF === main &&
        !event.created
      ? event.before
      : null;
if (base) {
  const row = candidate(base);
  if (row) rehearse(row.slug, row.version);
  else console.log("HOLD — no release changes");
} else console.log("HOLD — outside main review or push");
