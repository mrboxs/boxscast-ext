# Deploying Boxscast

[Check](../.github/workflows/check.yml) runs for pull requests, pushes to `main` and `dev`, and manual runs. Merging the monorepo never deploys a Worker. Both deployment workflows require a manual dispatch on `main`. They share a concurrency group so that a website promotion cannot overlap a routing change. Check the selected revision before approving a production job.

## Validation

[Change selection](../scripts/ci/scope.ts) includes both paths of a rename. All changes check Markdown formatting and local file links. Documentation alone skips application tests. The bundled privacy policy is website code. Source changes add type checking, lint and unit tests. Shared code, lockfiles, tooling and unknown paths run every consumer. A manual Check runs the complete suite.

| Change    | Additional checks                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website   | Build both Workers, compare 13 themes, check pairing and OBS, and exercise Start navigation and editing through the binding                          |
| Backend   | Build both Workers, check the required website binding, migration history and native room integration                                                |
| Extension | Build and simulate hosted and loopback bundles separately                                                                                            |
| All three | Rebuild M0 in isolation and exercise the [upgrade and rollback matrix](compatibility.md#upgrade-and-rollback) with the published and rebuilt bundles |

To repeat the Worker checks locally, run `vp install --frozen-lockfile`, `vp run build:backend`, `vp run build:web`, `vp run test:workers backend`, `vp run test:visual` and `vp run test:workers web`. The tests start and stop Miniflare with disposable rooms and a random backend key. Set `CHROMIUM` to the Chrome for Testing executable used in Check for comparable pixels. See [compatibility checks](compatibility.md) for individual tests.

## One-time setup before deployment

Use protected GitHub environments restricted to `main`. Require review for production. Set `CLOUDFLARE_ACCOUNT_ID` to the account in the [backend lockfile](../apps/backend/void.lock.json). The [setup action](../.github/actions/setup/action.yml) installs Node 26.12.1, Bun 1.4.5 and the frozen workspace. Only the Cloudflare steps receive tokens. Use separate tokens for each environment. The current tokens have [account-wide Workers access](https://developers.cloudflare.com/workers/authorization/workers/). Each can deploy other Workers in that account. Protect the workflows and the target branch accordingly. Keep the recovery key in the existing backend Worker. Never add its value to GitHub or the website.

| Environment          | Secret                     | Variables and target                                                                          |
| -------------------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| `web-staging`        | `CLOUDFLARE_WEB_API_TOKEN` | Private `boxscast-web-staging`                                                                |
| `web-production`     | `CLOUDFLARE_WEB_API_TOKEN` | Private `boxscast-web`.                                                                       |
| `backend-production` | `CLOUDFLARE_API_TOKEN`     | Existing `boxscast-ext`. Set `ROOMS_NAMESPACE_ID` from the verified live `RoomsIdWs` binding. |

Keep deployment secrets in their respective environments. The repository-level `CLOUDFLARE_API_TOKEN` was retired during [M11](#github-actions-staging-verification). When rotating the backend token, run the [read-only checks](../scripts/ci/live.ts) with the replacement and verify the environment secret was updated before disabling the previous token.

The [live checks](../scripts/ci/live.ts) expect existing Workers. Bootstrap private website targets in isolation before the first workflow run. Use each target's own clean checkout, set `BOXSCAST_WEB_STAGE` explicitly to `staging` or `production` and follow [Void's initial deployment procedure](https://void.cloud/integrations/cloudflare). Keep the public Worker unchanged during bootstrap. Disable workers.dev and preview URLs on both web targets and verify that neither has routes, custom domains, schedules or inherited secrets.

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
bun install --frozen-lockfile --ignore-scripts
export PATH="$PWD/node_modules/.bin:$PATH"
(cd apps/backend && void connect --platform cloudflare)
vp -C apps/web run --no-cache codegen
vp -C apps/backend run --no-cache codegen
vp -C apps/backend run --no-cache build
vpx scripts/ci/worker.ts backend staging
```

For the preview backend, use `preview` and another new directory. Before the first deployment, confirm the account, Worker name, migration and rate limits. For a **new** test backend only, pipe an independently generated 32-byte hexadecimal key to `void secret put BOXSCAST_RECOVERY_KEY_V1` from its `apps/backend` directory. Never replace an existing key. Preserve each target's lockfile and version history privately. For subsequent changes export the candidate again into a fresh directory, restore only that target’s saved lockfile, repeat codegen, build and the matching contract check, then run `vp -C apps/backend run --no-cache deploy` from that snapshot's root. Verify the live version, room namespace and schedule after every switch.

For a fresh backend snapshot, set `CLOUDFLARE_WORKERS_SUBDOMAIN=isntboxs` for the deployment. Void uses the account subdomain to verify readiness before activation. If an upload stops at this step, inspect `void project status` and confirm which version is live before retrying.

For a private web bootstrap, inspect `void project status` even if the CLI reports it cannot determine a readiness URL. The first version may already be live. Verify routes, domains, public access settings and schedules before retrying. Keep the website private and check its revision through the intended service binding.

### Staging rehearsal

Start with the candidate staging backend bound to the initial private Start website. Run `vpx tests/staging.ts <initial-web-sha> <second-web-sha>` from the main checkout in a private terminal. Supply two distinct full commit IDs from the website release manifests. This [interactive test](../tests/staging.ts) creates a disposable staging room and uses the real editor and viewer. It never deploys, changes production or reads deployment credentials.

1. Load the temporary private source file's URL into a dedicated 480 × 120 OBS Browser Source. Keep the scene and test process open. Confirm the current playback number before pressing Enter.
2. Deploy the second private staging website and verify its revision. Restore the initial website version, then restore the previous compatible staging backend and finally the candidate backend. Both native versions must bind the staging website and use the same room namespace.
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

#### M13 staging rehearsal

On 25 December 2026, the staging backend deployed from an isolated snapshot of [`a39d1b4`](https://github.com/mrboxs/boxscast-ext/commit/a39d1b4a8f1653635a39755c69b814f157d5eaf8) with the existing staging lock. The first upload stopped before activation. After confirming the previous version was still live, we supplied the account subdomain and verified the new backend at 100%. The [staging website workflow](https://github.com/mrboxs/boxscast-ext/actions/runs/51769368060) ran with `promote=false`.

| Phase                           | Website   | Backend                  |
| ------------------------------- | --------- | ------------------------ |
| 1. Pair on the original website | `97fef64` | M13                      |
| 2. Deploy the website           | `a39d1b4` | M13                      |
| 3. Roll back the website        | `97fef64` | M13                      |
| 4. Roll back the backend        | `97fef64` | Previous staging version |
| 5. Restore the backend          | `97fef64` | M13                      |
| 6. Restore the website          | `a39d1b4` | M13                      |

The rehearsal added the final website restoration to the five phases in [the interactive test](../tests/staging.ts). One room, one paired browser and one 480 × 120 OBS Browser Source passed all six phases. Each phase verified the revision, saved theme, a new edit and playback after refreshing the same viewer URL. The restored manifest and all 29 asset digests matched the clean build. Production stayed on M12 throughout the rehearsal.

## Before cutover

1. Run the full [Check workflow](../.github/workflows/check.yml) and confirm the [local upgrade rehearsal](compatibility.md#upgrade-and-rollback) passed. Keep the last good Worker versions, their matching asset sets and the routing choice in a private release record.
2. Run the [staging rehearsal](#staging-rehearsal) using the same browser, OBS scene, staging namespace and key. Check the expected revision, saved theme and playback after each change.
3. Rehearse the [archived V1 recovery](#archived-v1-recovery) on loopback. Confirm the SQLite namespace, migration history and cleanup trigger still match the release record before deploying.
4. Stop on any mismatch. Record only versions, checks and results. Keep cookies, grants, room links and keys out of logs. Complete [native desktop checks](compatibility.md#desktop-checks) before production cutover.

## Website release and rollback

1. Run [Deploy website](../.github/workflows/deploy-web.yml) on `main`. The default stops after staging. A private Worker can activate without a readiness request. The job therefore checks the website through the staging backend, including HTML, JavaScript, CSS, the reserved API path, a streamed POST with its original URL, and the revision manifest.
2. For a release, enable `promote`. The same run must pass staging before the production job. Verify the staging origin and record the last working version and commit before approving. The workflow rebuilds the same commit in the production workspace. It retains one generation of fingerprinted assets, validating their SHA-256 digests before copying. Void rebuilds at deploy time. The web job never deploys the backend.
3. Confirm the same Start revision through the preview backend and `https://boxscast-ext.isntboxs.workers.dev`. Both must return a non-HTML 404 for GET on a missing API path. If verification fails after activation, pause and [check the live revision](#recheck-a-deployment-without-publishing-again).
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
WEB_REVISION="$WEB_SHA" vpx scripts/ci/smoke.ts public
```

Keep `BOXSCAST_WEB_STAGE` unset for backend probes. A successful manual check helps diagnose propagation. The production job still requires a passing staging job.

## Backend release and routing

Run [Deploy backend](../.github/workflows/deploy-backend.yml) on `main` after validating staging. The backend always binds `WEBSITE` to `boxscast-web`. The workflow checks this locally and verifies the live binding before and after deployment. It reads the independently deployed website revision through preview and requires the public origin to serve that revision. Neither deployment workflow reads the historical `BOXSCAST_WEBSITE` variables.

Open tabs from before M12 may still load lazy chunks. The [asset step](../scripts/ci/assets.ts) fetches the 19 pinned files from the public `/assets/` path, validates each [M0 SHA-256 digest](../scripts/ci/m0-assets.json) and places them in the clean runner's ignored `apps/backend/public/assets/` before building. The production check (`vpx scripts/ci/worker.ts backend production`) checks the packaged files against the same digests. A missing file or mismatch stops the release. The current backend has no SPA entry or fallback. Keep the verified archive for recovery. Retire the files separately once old tabs no longer need them.

The [build check](../scripts/ci/worker.ts) verifies the SQLite export, `void-ws-v1` migration, rate limits, recovery binding and cleanup schedule. The live check reads the [active version](https://developers.cloudflare.com/api/workers/legacy/scripts/versions/methods/get/) and [cron triggers](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/) before and after deployment. Stop on unexpected resource changes or a split deployment. Verify live migration history and ownership against the [baseline](m0-compatibility-baseline.md) before approval. Restore the recorded compatible backend version if needed. Never recreate storage, rotate the recovery key or force an atomic migration as a recovery shortcut.

## After cutover

Recheck a dedicated room through the public origin. Follow [rollout monitoring](cloudflare-cost.md#rollout-monitoring) for at least 24 hours. Keep both previous Worker versions and their assets available. Record UTC times, versions, routing, symptoms and verification results privately.

### M12 production cutover

At cutover both protected production environments selected `BOXSCAST_WEBSITE=start`. The release ran from `main` at `97fef64`. Times below are UTC on 23 December 2026 (24 December in Jakarta).

1. **Before deployment.** The active V1 backend matched the version recorded in M0 and M11. Both Workers had one version at 100%. The private rollback record includes the active version IDs, V1 routing, the backend namespace, the previous website revision and the two verified asset sets. The V1 archive matched its [M0 checksum](m0-compatibility-baseline.md).
2. **19:23:17 · [Deploy website](https://github.com/mrboxs/boxscast-ext/actions/runs/51416322658).** Staging passed before production approval. The private website activated at `97fef64`. Preview served the expected revision, HTML, JS, CSS, streamed POST and API fallback. All 29 fingerprinted assets matched the manifest. The public origin still served V1 on the unchanged backend.
3. **19:27:29 · [Deploy backend](https://github.com/mrboxs/boxscast-ext/actions/runs/51418322571).** The approved `start` dispatch bound the existing `boxscast-ext` Worker to `boxscast-web`. The public smoke check matched the preview revision before the website environment changed to `start`. The active website version stayed fixed. All 29 Start files and 19 retained V1 files passed SHA-256 checks through the public origin.

The M0 and release lockfiles have the same `void-ws-v1` migration. Cloudflare reported the same SQLite `RoomsIdWs` class and namespace before and after. The recovery secret binding, both rate limits, public origin and cleanup schedule matched the baseline. The private Worker had no public routes, domains or recovery secret. The first scheduled cleanup after activation succeeded at 19:30 UTC.

**24 December 2026 · 19:40 UTC.** Deployment history confirmed that both Workers served their original cutover versions at 100% throughout the [first 24 hours](cloudflare-cost.md#m12-production-comparison). Neither had an intervening deployment. The final check confirmed Start routing, the website binding and the public revision. All 29 Start assets and 19 V1 assets still matched their original hashes. The [original editor session and OBS source](compatibility.md#m12-production-continuity) survived the switch. V1 remains available for rollback.

### M13 production release

On 25 December 2026, both deployments used `main` at `a39d1b4` from [PR #38](https://github.com/mrboxs/boxscast-ext/pull/38). The release record preserves the previous M12 Worker versions and their asset digests. Times below are UTC.

1. **10:31:18 · [Website](https://github.com/mrboxs/boxscast-ext/actions/runs/51770451935).** The workflow repeated staging before production approval. Preview and the public origin served the M13 revision through the existing backend. The 29 current assets matched staging.
2. **10:34:18 · [Backend](https://github.com/mrboxs/boxscast-ext/actions/runs/51771063816).** The native Worker activated with the same `WEBSITE` binding. Both Workers served one version each at 100%. The SQLite namespace, `void-ws-v1` migration, recovery binding, rate limits and 15-minute schedule matched the baseline.

The public origin passed SHA-256 checks for 29 current Start assets, 14 additional files for open M12 tabs and 19 pinned V1 files. The retired `/assets/v1.json` returned 404. The landing page, dashboard, privacy page, license files, streamed POST and missing API checks passed. The [editor and OBS continuity test](compatibility.md#m13-production-continuity) reused the same session and viewer URL through both deployments.

**26 December 2026 · 12:19 UTC.** The [24-hour review](cloudflare-cost.md#m13-production-monitoring) confirmed that both versions stayed at 100% traffic without an intervening deployment. The final public and preview probes passed, all 62 asset digests matched again and the live checks confirmed the website binding, room namespace, rate limits and cleanup schedule. The scheduled invocation history confirmed all 96 cleanup runs.

## Rollback decisions

Pause concurrent releases while diagnosing a failure. Before a public switch, a failed preview, split deployment or unexpected binding, migration or namespace blocks promotion. Keep the last verified version serving traffic. After a switch, use the smallest recovery that restores the affected path.

| Signal                                                                                                             | Action                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Healthy site with a stale SHA only                                                                                 | [Recheck propagation](#recheck-a-deployment-without-publishing-again). Hold further changes until the binding and revision agree.                                                |
| Isolated 4xx, disconnect or traffic spike                                                                          | Compare with V1 at similar volume. Check the existing room and investigate repeated failures, rising 5xx, Worker or Durable Object errors, or missed cleanup.                    |
| Broken assets or hydration, failed dashboard saves, lost bookmark session, blank or opaque OBS with valid playback | On a confirmed public regression, restore the last working website immediately. If there is no verified Start predecessor, follow [archived V1 recovery](#archived-v1-recovery). |
| Website unreachable, or rollback build cannot retrieve the live assets                                             | Restore the recorded compatible V1 backend version directly if workflow recovery cannot run.                                                                                     |
| API, room upgrades, playback or reconnects fail on the native backend                                              | Restore the last compatible backend and its matching assets. Stop if resource identity or migration history differs and reconcile before changing versions.                      |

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

   For a Start deployment, use the target version ID for the restored Worker and the previous ID for the untouched Worker. Both checks require 100% traffic. For a pre-Start backend use the [archive procedure](#archived-v1-recovery) instead.

   ```sh
   BOXSCAST_WEB_STAGE=production vpx scripts/ci/live.ts web after "${WEB_VERSION_ID:?}"
   vpx scripts/ci/live.ts backend after "${BACKEND_VERSION_ID:?}"
   ```

4. Run the matching [smoke checks](#recheck-a-deployment-without-publishing-again). Verify Start through preview when restoring the web Worker. Recheck the public site, already-open tabs, the original editor cookie, a new save and playback after refreshing the unchanged OBS source. Confirm cleanup runs again.
5. Once GitHub is available, reconcile the release commit on `main` with the active versions before resuming deployments. Record the recovery result. Start a fresh 24-hour observation period after the next successful switch.

### Archived V1 recovery

Use this only if the last working Start versions cannot restore service. The production recovery target is the original pre-M12 `boxscast-ext` version with its own assets, recorded privately. The M0 archive is also a reproducible local rehearsal. Removing the service binding from today's Worker cannot restore the SPA.

1. For a rehearsal, verify the [M0 archive checksum](m0-compatibility-baseline.md), extract it into a new private directory and run `vp run test:upgrade /path/to/extracted-directory` after `vp run build`. The test validates the 19 files and reuses the original room, cookie, key and OBS link through both rollbacks.
2. For a real incident, stop releases. Use the [emergency procedure](#emergency-recovery-without-github-actions) to verify the recorded backend version, attached assets, unchanged migrations, SQLite namespace, secret binding and rate limits. Restore that exact native version and its assets together. Leave the private website unchanged. Stop if the version or its resources are unavailable or incompatible. Never upload a local test configuration to production.
3. Confirm the restored version has 100% traffic, no website service binding, and the original public routes and cron. Verify the V1 HTML entry, all pinned files, a non-HTML 404 on a POST to `/api/missing`, editor saves and playback from the original OBS URL. The current Start smoke checks intentionally reject this state.
4. If Start needs a repair while V1 is public, run **Deploy website** with both `promote` and `repair_behind_v1`. This requires the archived V1 entry on the public origin. The job retrieves the previous Start manifest and assets through preview and verifies the repaired revision there. It leaves V1 serving public traffic.
5. To resume Start, verify the private site through preview and restore the recorded compatible Start backend version with its service binding. Run the live checks and the [public smoke check](#recheck-a-deployment-without-publishing-again) with the verified website SHA. Confirm continuity before resuming normal releases.

## Extension distribution

Only a matching stable version tag runs [Release extension](../.github/workflows/release.yml). It rejects origin overrides, tests the hosted bundle and verifies its checksum. [Marketplace sync](../.github/workflows/marketplace.yml) still runs after publication, on selected distribution file changes on `main` or by manual dispatch. See the [release checklist](boxscast-release.md).

For M13, pushes to [main](https://github.com/mrboxs/boxscast-ext/actions/runs/51767259585) and [dev](https://github.com/mrboxs/boxscast-ext/actions/runs/51767743497) ran checks only. The [Worker releases](#m13-production-release) required manual dispatch. Neither published an extension or triggered Marketplace synchronization. The [v1.0.0 release](https://github.com/mrboxs/boxscast-ext/actions/runs/49890383747) and [last Marketplace sync](https://github.com/mrboxs/boxscast-ext/actions/runs/49896326700) remained unchanged.
