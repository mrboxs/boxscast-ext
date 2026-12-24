# Deploying Boxscast

[Check](../.github/workflows/check.yml) runs for pull requests, pushes to `main`, `dev` and the migration branch, and manual runs. Merging the monorepo never deploys a Worker. Both deployment workflows require a manual dispatch on `main`. They share a concurrency group so that a website promotion cannot overlap a routing change. Check the selected revision before approving a production job.

## Validation

[Change selection](../scripts/ci/scope.ts) includes both paths of a rename. All changes check Markdown formatting and local file links. Documentation alone skips application tests. The bundled privacy policy is website code. Source changes add type checking, lint and unit tests. Shared code, lockfiles, tooling and unknown paths run every consumer. A manual Check runs the complete suite.

| Change    | Additional checks                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website   | Build both Workers, compare 13 themes, check pairing and OBS on V1 and Start, and exercise Start navigation and editing through the binding          |
| Backend   | Check the compiled Worker, migration history and room integration without a website binding                                                          |
| Extension | Build and simulate hosted and loopback bundles separately                                                                                            |
| All three | Rebuild M0 in isolation and exercise the [upgrade and rollback matrix](compatibility.md#upgrade-and-rollback) with the published and rebuilt bundles |

To repeat the Worker checks locally, run `vp install --frozen-lockfile`, `vp run build:backend`, `vp run test:workers backend`, `vp run test:workers v1`, `vp run build:web`, `vp run test:visual` and `vp run test:workers web`. The tests start and stop Miniflare with disposable rooms and a random backend key. Set `CHROMIUM` to the Chrome for Testing executable used in Check for comparable pixels. See [compatibility checks](compatibility.md) for individual tests.

## One-time setup before deployment

Use protected GitHub environments restricted to `main`. Require review for production. Set `CLOUDFLARE_ACCOUNT_ID` to the account in the [backend lockfile](../apps/backend/void.lock.json). The [setup action](../.github/actions/setup/action.yml) installs Node 26.12.1, Bun 1.4.5 and the frozen workspace. Only the Cloudflare steps receive tokens. Use separate tokens for each environment. The current tokens have [account-wide Workers access](https://developers.cloudflare.com/workers/authorization/workers/). Each can deploy other Workers in that account. Protect the workflows and the target branch accordingly. Keep the recovery key in the existing backend Worker. Never add its value to GitHub or the website.

| Environment          | Secret                     | Variables and target                                                                                                                                |
| -------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web-staging`        | `CLOUDFLARE_WEB_API_TOKEN` | Private `boxscast-web-staging`                                                                                                                      |
| `web-production`     | `CLOUDFLARE_WEB_API_TOKEN` | Private `boxscast-web`. Set `BOXSCAST_WEBSITE` to the currently public site, initially `v1`.                                                        |
| `backend-production` | `CLOUDFLARE_API_TOKEN`     | Existing `boxscast-ext`. Set `ROOMS_NAMESPACE_ID` from the verified live `RoomsIdWs` binding and `BOXSCAST_WEBSITE` to the approved routing choice. |

Keep deployment secrets in their respective environments. The repository-level `CLOUDFLARE_API_TOKEN` was retired during [M11](#github-actions-staging-verification). When rotating the backend token, run the [read-only checks](../scripts/ci/live.ts) with the replacement and verify the environment secret was updated before disabling the previous token.

The [live checks](../scripts/ci/live.ts) expect existing Workers. Bootstrap private website targets in isolation before the first workflow run. Use each target's own clean checkout, set `BOXSCAST_WEB_STAGE` explicitly to `staging` or `production` and follow [Void's initial deployment procedure](https://void.cloud/integrations/cloudflare). Keep public routing on V1 throughout bootstrap. Disable workers.dev and preview URLs on both web targets and verify that neither has routes, custom domains, schedules or inherited secrets.

Provision two isolated native test backends with separate test resources, keys and room namespaces. Do not reuse the production backend lockfile for these backends. Configure each [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/) in its own environment. Check both [test origins](../scripts/ci/website.ts) through their native backends before rollout.

| Test origin under `isntboxs.workers.dev` | `WEBSITE` service      |
| ---------------------------------------- | ---------------------- |
| `boxscast-ext-staging`                   | `boxscast-web-staging` |
| `boxscast-ext-preview`                   | `boxscast-web`         |

### Preparing a test backend

Run the [snapshot helper](../scripts/ci/rehearsal.ts) from the repository root. It exports the current commit into a new directory outside the checkout, excludes the production backend lock, and writes a test-only Void configuration. It does not deploy anything. The [target map](../scripts/ci/rehearsal-targets.ts) reserves separate rate limits, disables preview URLs on both test backends and keeps the service names explicit.

```sh
vpx scripts/ci/rehearsal.ts staging "$HOME/boxscast-staging"
cd "$HOME/boxscast-staging"
export BOXSCAST_WEBSITE=v1
bun install --frozen-lockfile --ignore-scripts
export PATH="$PWD/node_modules/.bin:$PATH"
(cd apps/backend && void connect --platform cloudflare)
vp -C apps/web run --no-cache codegen
vp -C apps/backend run --no-cache codegen
vp -C apps/backend run --no-cache build
vpx scripts/ci/worker.ts backend staging
```

For the preview backend, use `preview`, another new directory and `BOXSCAST_WEBSITE=start`. Before the first deployment, confirm the account, Worker name, migration and rate limits. For a **new** test backend only, pipe an independently generated 32-byte hexadecimal key to `void secret put BOXSCAST_RECOVERY_KEY_V1` from its `apps/backend` directory. Never replace an existing key. Preserve each target's lockfile and version history privately. For subsequent changes use the same directory, repeat codegen, build and the matching contract check, then run `vp -C apps/backend run --no-cache deploy` from that snapshot's root. Verify the live version, room namespace and schedule after every switch.

For a private web bootstrap, inspect `void project status` even if the CLI reports it cannot determine a readiness URL. The first version may already be live. Verify routes, domains, public access settings and schedules before retrying. Keep the website private and check its revision through the intended service binding.

### Staging rehearsal

Start with the staging backend serving its own V1 assets. Run `vpx tests/staging.ts <initial-web-sha> <second-web-sha>` from the main checkout in a private terminal. Supply two distinct full commit IDs from the website release manifests. This [interactive test](../tests/staging.ts) creates a disposable staging room and uses the real editor and viewer. It never deploys, changes production or reads deployment credentials.

1. Load the temporary private source file's URL into a dedicated 480 × 120 OBS Browser Source. Keep the scene and test process open. Confirm the current playback number before pressing Enter.
2. Follow the prompts in order. Bind the initial Start build, change only the private staging website, then restore its initial version. Remove the binding to serve V1, restore the previous compatible native Worker and assets, and finally restore the initial staging binding.
3. Use `void project rollback <version>` in the corresponding isolated application directory for a recorded version. Verify that the expected Worker alone changed, with one version at 100%. Check the live room namespace, recovery binding, rate limits and cleanup schedule against the private record.
4. The test runs the [smoke check](../scripts/ci/smoke.ts) before reconnecting. If an edge still serves the previous release, verify the deployment and type `retry` to repeat the read-only checks. Every phase must reuse the bookmark and exact viewer URL, restore the last theme, accept a new save and render new playback. Refresh OBS each time. Delete the private test scene after the last phase.

#### M11 staging record, 23 December 2026

The test used direct Void deployments from isolated snapshots. Both private website Workers served `5683d63` through their respective test backends. Staging switched to `759d980` and back while the bound backend version stayed fixed. The release manifests had different revisions and identical digests for all 29 client assets. This verifies independent activation and version selection. The [visual suite](compatibility.md) covers UI differences separately.

One staging room, a single paired Chromium profile and one 480 × 120 OBS scene survived the V1 to Start switch, the independent web release and its rollback. The same test then restored V1 by removing the binding and by reactivating the previous compatible staging Worker with its assets. Each step reconnected the publisher, reopened the bookmark, checked the saved theme and exact viewer URL, saved a different theme and displayed new playback after a native OBS refresh. The seventh check re-enabled Start on staging and repeated the editor and OBS checks. Both V1 versions used the relocated backend. The [local upgrade matrix](compatibility.md#upgrade-and-rollback) separately covers the original M0 backend.

The staging and preview backends had independent recovery keys, SQLite room namespaces and rate limits. The public Worker remained on its original V1 version. Both GitHub production environments kept `BOXSCAST_WEBSITE=v1`.

#### GitHub Actions staging verification

**24 December 2026 (WIB) · M11 · `21a7a2c`**. The [full Check run on `main`](https://github.com/mrboxs/boxscast-ext/actions/runs/51400851837) passed, including both extension bundles, the V1 and Start browser suites, visual comparisons and the upgrade and rollback rehearsal.

- **Staging deployment.** [Deploy website](../.github/workflows/deploy-web.yml) ran with `promote=false`. The [first attempt](https://github.com/mrboxs/boxscast-ext/actions/runs/51401258609/attempts/1) activated the Worker, but the smoke check still saw `5683d63`. A read-only check through the staging backend then returned `21a7a2c`. The [second attempt](https://github.com/mrboxs/boxscast-ext/actions/runs/51401258609/attempts/2) passed and skipped the production job. A separate check through the same binding matched all 29 asset SHA-256 digests against the release manifest.
- **Backend access.** Cloudflare rejected the single-Worker scope. The replacement token used the existing account-wide `Workers Scripts Write` permission with a 90-day lifetime. It passed the read-only checks for the active V1 version, room namespace, recovery binding, rate limits and cleanup schedule. After verifying the secret in `backend-production`, we removed the repository secret and disabled the old token.
- **Public website.** The public smoke check passed on V1. The backend deployment workflow did not run.

## Before cutover

1. Run the full [Check workflow](../.github/workflows/check.yml) and confirm the [local upgrade rehearsal](compatibility.md#upgrade-and-rollback) passed. Keep the last good Worker versions, their matching asset sets and the routing choice in a private release record.
2. Repeat the upgrade on an isolated staging origin. Pair a test browser on V1, save a theme and keep a private OBS scene. Preserve that origin, its test namespace and key while changing versions. Confirm the Start revision through the binding. Reopen the bookmark, edit the saved theme and reload the original Browser Source.
3. Exercise both recovery paths on staging. Remove the binding to restore V1 on the relocated backend, then restore the previous compatible Worker with its assets. After each switch, verify the same cookie, copied OBS URL, playback and a new save. Confirm the SQLite namespace, migration history and cleanup trigger still match the staging record.
4. Stop on any mismatch. Record only versions, checks and results. Keep cookies, grants, room links and keys out of logs. Complete [native desktop checks](compatibility.md#desktop-checks) before production cutover.

## Website release and rollback

1. Run [Deploy website](../.github/workflows/deploy-web.yml) on `main`. The default stops after staging. A private Worker can activate without a readiness request. The job therefore checks the website through the staging backend, including HTML, JavaScript, CSS, the reserved API path, a streamed POST with its original URL, and the revision manifest.
2. For a release, enable `promote`. The same run must pass staging before the production job. Verify the staging origin and record the last working version and commit before approving. The workflow rebuilds the same commit in the production workspace. Once Start is public, it retains one generation of fingerprinted assets, validating their SHA-256 digests before copying. Void rebuilds at deploy time. The web job never deploys the backend.
3. Confirm the new revision through the preview backend and verify the current public routing at `https://boxscast-ext.isntboxs.workers.dev`. Before cutover this public check expects V1. The original Worker serves SPA HTML for unknown GETs. The website job checks that a POST to the missing API route returns a non-HTML 404 while production is still on V1. Both backend routing modes and the Start website checks require a non-HTML 404 for GET. After cutover it expects the deployed Start revision. If verification fails after activation, pause and [check the live revision](#recheck-a-deployment-without-publishing-again).
4. To roll back, revert the website change on `main` and repeat the website workflow. This preserves the departing build's assets for open tabs. For urgent recovery, follow the [rollback decisions](#rollback-decisions).

### Recheck a deployment without publishing again

The [smoke check](../scripts/ci/smoke.ts) repeats the full probe when an otherwise healthy binding returns a valid manifest with a different SHA. It logs both revisions and waits 3, 6, 9, 12, then four times 15 seconds (90 seconds of sleep plus request time). Other remote failures still have five attempts, three seconds apart. Local failures stop immediately. Only a successful check emits a revision to GitHub Actions.

If the SHA still differs, pause promotion. Verify the active Worker version, its traffic percentage and the backend's `WEBSITE` target. Rerunning the deploy job uploads another version. Instead, set `WEB_SHA` to the **full 40-character website commit** from the release record and run only the applicable probe from a clean shell at the repository root. These checks use public test endpoints and require no Cloudflare token.

```sh
# Staging binding
BOXSCAST_WEB_STAGE=staging GITHUB_SHA="$WEB_SHA" vpx scripts/ci/smoke.ts staging
# Isolated preview binding to the private production website
BOXSCAST_WEB_STAGE=production GITHUB_SHA="$WEB_SHA" vpx scripts/ci/smoke.ts preview
# Public Start after a backend switch, using the revision verified on preview
BOXSCAST_WEBSITE=start WEB_REVISION="$WEB_SHA" vpx scripts/ci/smoke.ts public
# Relocated backend serving V1
BOXSCAST_WEBSITE=v1 vpx scripts/ci/smoke.ts public
# Original V1 Worker with the legacy missing-API POST check
BOXSCAST_WEB_STAGE=production BOXSCAST_WEBSITE=v1 vpx scripts/ci/smoke.ts public
```

Keep `BOXSCAST_WEB_STAGE` unset for backend probes. A successful manual check helps diagnose propagation. The production job still requires a passing staging job.

## Backend release and routing

The backend workflow retains the last public V1 assets for open tabs. The first release verifies the original files against [M0 SHA-256 digests](../scripts/ci/m0-assets.json). Later releases read `/assets/v1.json` through the public backend. A V1 release records its own files, while a Start release carries forward the last public V1 manifest. Use a clean checkout so retained files in `brand/web/assets/` stay out of the candidate build and the private website.

Run [Deploy backend](../.github/workflows/deploy-backend.yml) on `main`. The routing input must agree with the protected backend environment. Keep `v1` until the isolated release and rollback rehearsal passes. To switch, approve `start` in the backend environment and select it at dispatch. The job checks Start through the preview binding before deploying the native Worker. After verifying the public revision, update the web environment to match. Use the same sequence with `v1` to restore the SPA.

The [build check](../scripts/ci/worker.ts) verifies the SQLite export, `void-ws-v1` migration, rate limits, recovery binding and cleanup schedule. The live check reads the [active version](https://developers.cloudflare.com/api/workers/legacy/scripts/versions/methods/get/) and [cron triggers](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/) before and after deployment. Stop on unexpected resource changes or a split deployment. Verify live migration history and ownership against the [baseline](m0-compatibility-baseline.md) before approval. Restore the recorded compatible backend version if needed. Never recreate storage, rotate the recovery key or force an atomic migration as a recovery shortcut.

## After cutover

Recheck a dedicated room through the public origin. Follow [rollout monitoring](cloudflare-cost.md#rollout-monitoring) for at least 24 hours. Keep V1 and its assets available. Record UTC times, versions, routing, symptoms and verification results privately.

### M12 production cutover

Both protected production environments now select `BOXSCAST_WEBSITE=start`. The release ran from `main` at `97fef64`. Times below are UTC on 23 December 2026 (24 December in Jakarta).

1. **Before deployment.** The active V1 backend matched the version recorded in M0 and M11. Both Workers had one version at 100%. The private rollback record includes the active version IDs, V1 routing, the backend namespace, the previous website revision and the two verified asset sets. The V1 archive matched its [M0 checksum](m0-compatibility-baseline.md).
2. **19:23:17 · [Deploy website](https://github.com/mrboxs/boxscast-ext/actions/runs/51416322658).** Staging passed before production approval. The private website activated at `97fef64`. Preview served the expected revision, HTML, JS, CSS, streamed POST and API fallback. All 29 fingerprinted assets matched the manifest. The public origin still served V1 on the unchanged backend.
3. **19:27:29 · [Deploy backend](https://github.com/mrboxs/boxscast-ext/actions/runs/51418322571).** The approved `start` dispatch bound the existing `boxscast-ext` Worker to `boxscast-web`. The public smoke check matched the preview revision before the website environment changed to `start`. The active website version stayed fixed. All 29 Start files and 19 retained V1 files passed SHA-256 checks through the public origin.

The M0 and release lockfiles have the same `void-ws-v1` migration. Cloudflare reported the same SQLite `RoomsIdWs` class and namespace before and after. The recovery secret binding, both rate limits, public origin and cleanup schedule matched the baseline. The private Worker had no public routes, domains or recovery secret. The first scheduled cleanup after activation succeeded at 19:30 UTC.

**24 December 2026 · 19:40 UTC.** Deployment history confirmed that both Workers served their original cutover versions at 100% throughout the [first 24 hours](cloudflare-cost.md#m12-production-comparison). Neither had an intervening deployment. The final check confirmed Start routing, the website binding and the public revision. All 29 Start assets and 19 V1 assets still matched their original hashes. The [original editor session and OBS source](compatibility.md#m12-production-continuity) survived the switch. V1 remains available for rollback.

## Rollback decisions

Pause concurrent releases while diagnosing a failure. Before a public switch, a failed preview, split deployment or unexpected binding, migration or namespace blocks promotion. Leave V1 serving traffic. After a switch, use the smallest recovery that restores the affected path.

| Signal                                                                                                             | Action                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Healthy site with a stale SHA only                                                                                 | [Recheck propagation](#recheck-a-deployment-without-publishing-again). Hold further changes until the binding and revision agree.                                                             |
| Isolated 4xx, disconnect or traffic spike                                                                          | Compare with V1 at similar volume. Check the existing room and investigate repeated failures, rising 5xx, Worker or Durable Object errors, or missed cleanup.                                 |
| Broken assets or hydration, failed dashboard saves, lost bookmark session, blank or opaque OBS with valid playback | On a confirmed public regression, restore the last working website immediately. If there is no verified Start predecessor, restore V1 through [Deploy backend](#backend-release-and-routing). |
| Website unreachable, or rollback build cannot retrieve the live assets                                             | Restore the recorded compatible V1 backend version directly if workflow recovery cannot run.                                                                                                  |
| API, room upgrades, playback or reconnects fail on the native backend                                              | Restore the last compatible backend and its matching assets. Stop if resource identity or migration history differs and reconcile before changing versions.                                   |

Do not wait for the 24-hour report to recover a broken session or public outage. Keep the distributed extension, room storage, recovery key and viewer URLs intact.

### Emergency recovery without GitHub Actions

1. Use independent Cloudflare operator access and the private release record. In **Workers & Pages → the affected Worker → Deployments**, verify the account, active version and the exact known-good **Worker Version ID**. Check that its assets and routing match the record. For the backend, verify the same SQLite namespace, `void-ws-v1` history, recovery binding and rate limits. Stop if [Cloudflare rollback restrictions](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) apply. Never force an atomic migration or recreate resources.
2. Choose **Rollback** on that version in Cloudflare, or use one of the [Void rollback commands](https://void.cloud/integrations/cloudflare#readiness-and-rollback) below from a trusted checkout with the frozen dependencies and the intended Cloudflare account selected. Run only the command for the affected Worker. Supply its recorded full version ID. A version rollback sends it all traffic and can drop newer asset URLs.

   For the private website (`boxscast-web`) use the verified website version.

   ```sh
   (cd apps/web && BOXSCAST_WEB_STAGE=production vpx void project rollback "${WEB_VERSION_ID:?}" --platform cloudflare)
   ```

   For native routing or room recovery (`boxscast-ext`) use the compatible backend version.

   ```sh
   (cd apps/backend && vpx void project rollback "${BACKEND_VERSION_ID:?}" --platform cloudflare)
   ```

3. Check routes, custom domains and the 15-minute backend schedule explicitly. Void can retain current triggers if a version lacks a complete trigger snapshot. Verify that the website remains private. Run the [live checks](../scripts/ci/live.ts) from the root with the matching operator credentials, `CLOUDFLARE_ACCOUNT_ID` and the verified `ROOMS_NAMESPACE_ID`. Keep tokens out of shell history and the release record.

   Set `BOXSCAST_WEBSITE` to the restored routing choice (`v1` or `start`). Use the target version ID for the restored Worker and the previously active ID for the untouched Worker. Each check requires the specified version to serve 100% of traffic.

   ```sh
   BOXSCAST_WEB_STAGE=production vpx scripts/ci/live.ts web after "${WEB_VERSION_ID:?}"
   BOXSCAST_WEBSITE="${BOXSCAST_WEBSITE:?}" vpx scripts/ci/live.ts backend after "${BACKEND_VERSION_ID:?}"
   ```

4. Run the matching [smoke checks](#recheck-a-deployment-without-publishing-again). Verify Start through preview when restoring the web Worker. Recheck the public site, already-open tabs, the original editor cookie, a new save and playback after refreshing the unchanged OBS source. Confirm cleanup runs again.
5. Once GitHub is available, reconcile `BOXSCAST_WEBSITE` in `backend-production` and `web-production` with verified live routing. Reconcile the release commit on `main` before resuming deployments. Record the recovery result. Start a fresh 24-hour observation period after the next successful switch.

## Extension distribution

Only a matching stable version tag runs [Release extension](../.github/workflows/release.yml). It rejects origin overrides, tests the hosted bundle and verifies its checksum. [Marketplace sync](../.github/workflows/marketplace.yml) still runs after publication, on selected distribution file changes on `main` or by manual dispatch. See the [release checklist](boxscast-release.md).
