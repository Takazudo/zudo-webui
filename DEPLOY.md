# zudo-webui delivery

The single static Worker `zudo-webui` serves https://zudo-webui.zudolab.dev/ with compatibility date 2026-12-17. The only target is the custom domain in `cloudflare.config.ts`. There is no Worker script, workers.dev route, preview URL, API or service binding. Direct directory links use auto-trailing-slash. Unknown paths use the root 404 document and must return HTTP 404.

## Local verification

Use the Node 26.15.0 and pnpm 12.29.0 pins in mise.toml. Run the full [host checks](README.md) first. The separate deployment workspace pins cf 1.4.0. No credentials are needed for the dry run.

```sh
pnpm --dir tools/deploy install --frozen-lockfile
node tools/deploy/cf-site.mjs deploy ./dist --dry-run --no-provision
cat .cloudflare/output/v1/workers/default/worker.config.json
```

Check the emitted configuration against the identity above and verify that no bindings are present. The CLI runs from the repository root. The wrapper never downloads another CLI. Keep the generated output outside dist.

## Release gate

[Host checks](.github/workflows/checks.yml) only builds this site. Pull requests run the verification job without production credentials or artifact publication. On main the same job verifies the checked-out SHA, runs the frozen installs and tests and uploads a single immutable tar file. Its SHA-256 must match the uploaded digest. The job summary records the commit and digest. Each new workflow run builds and verifies its own artifact. A PR build cannot be deployed.

1. Keep the repository variable `WEBUI_PRODUCTION` unset until the independent review is accepted and the merged main verification is green. The release owner verifies the Worker and domain assignment, records the currently serving version ID, protects the production environment for main and configures `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` there. Grant only the permissions required for this Worker and domain. Never put credentials in repository variables or the build.
2. For the first rollout, the release owner sets `WEBUI_PRODUCTION` to `manual` and dispatches Host checks on main with the full reviewed main SHA as `accepted_sha`. The new run must pass verification on that SHA. Confirm its artifact ID and digest before approving production. A different branch, unaccepted SHA or missing switch cannot run the deploy job.
3. The serialized job checks out that exact commit, downloads the artifact by ID from the same run, checks the SHA-256 before extracting, repeats the dry run and rejects a superseded main. Only the final deploy step receives the environment secrets. It runs `node tools/deploy/cf-site.mjs deploy ./dist --no-provision`. A running deployment is never cancelled by a later one.
4. Record the deployed version, commit, run and digest. Check HTTPS, the home page, a chapter fragment, a hydrated component, the icon collection, tokens and each of the four examples. Verify a missing URL returns 404 with the site error document. Confirm workers.dev and preview URLs remain disabled. Leave the switch unset when no further releases are planned. Only after a successful first dispatch and explicit approval may the release owner select `automatic` for future main pushes. The same job and verification gates apply.

## Rollback

Disable new production runs by unsetting the switch. Check queued runs and wait for any running deployment to finish. In the Cloudflare dashboard select the exact Worker above, open Deployments, locate the recorded **previous verified version ID** and roll back to that version at 100%. Confirm the active version, domain, HTTPS, deep loads, asset delivery and 404 response again. Record the recovery and failed run. Keep automatic delivery disabled until a reviewed fix passes on main. If there is no previously verified version, hold the release and escalate to the release owner. Never guess a rollback ID or deploy an unverified rebuild.
