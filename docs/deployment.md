# Deploying Boxscast

[Check](../.github/workflows/check.yml) runs for pull requests, pushes to `main`, `dev` and the migration branch, and manual runs. Merging the monorepo never deploys a Worker. Both deployment workflows require a manual dispatch on `main`. They share a concurrency group so that a website promotion cannot overlap a routing change. Check the selected revision before approving a production job.

## Validation

[Change selection](../scripts/ci/scope.ts) includes both paths of a rename. All changes check Markdown formatting and local file links. Documentation alone skips application tests. The bundled privacy policy is website code. Source changes add type checking, lint and unit tests. Shared code, lockfiles, tooling and unknown paths run every consumer. A manual Check runs the complete suite.

| Change    | Additional checks                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website   | Build both Workers, compare the 13 themes with V1 and the PNG baseline, exercise navigation, pairing, editing and OBS through a service binding      |
| Backend   | Check the compiled Worker, migration history and room integration without a website binding                                                          |
| Extension | Build and simulate hosted and loopback bundles separately                                                                                            |
| All three | Rebuild M0 in isolation and exercise the [upgrade and rollback matrix](compatibility.md#upgrade-and-rollback) with the published and rebuilt bundles |

To repeat the Worker checks locally, run `vp install --frozen-lockfile`, `vp run build:backend`, `vp run test:workers backend`, `vp run build:web`, `vp run test:visual` and `vp run test:workers web`. The tests start and stop Miniflare with disposable rooms and a random backend key. Set `CHROMIUM` to the Chrome for Testing executable used in Check for comparable pixels. See [compatibility checks](compatibility.md) for individual tests.

## One-time setup before deployment

Use protected GitHub environments restricted to `main`. Require review for production. Set `CLOUDFLARE_ACCOUNT_ID` to the account in the [backend lockfile](../apps/backend/void.lock.json). The [setup action](../.github/actions/setup/action.yml) installs Node 26.12.1, Bun 1.4.5 and the frozen workspace. Only the Cloudflare steps receive tokens. Scope them to their respective Workers and grant the metadata reads required for preflight. Keep the recovery key in the existing backend Worker. Never add its value to GitHub or the website.

| Environment          | Secret                     | Variables and target                                                                                                                                |
| -------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web-staging`        | `CLOUDFLARE_WEB_API_TOKEN` | Private `boxscast-web-staging`                                                                                                                      |
| `web-production`     | `CLOUDFLARE_WEB_API_TOKEN` | Private `boxscast-web`. Set `BOXSCAST_WEBSITE` to the currently public site, initially `v1`.                                                        |
| `backend-production` | `CLOUDFLARE_API_TOKEN`     | Existing `boxscast-ext`. Set `ROOMS_NAMESPACE_ID` from the verified live `RoomsIdWs` binding and `BOXSCAST_WEBSITE` to the approved routing choice. |

The [live checks](../scripts/ci/live.ts) expect existing Workers. Bootstrap private website targets in isolation before the first workflow run. Use each target's own clean checkout, set `BOXSCAST_WEB_STAGE` explicitly to `staging` or `production` and follow [Void's initial deployment procedure](https://void.cloud/integrations/cloudflare). Keep public routing on V1 throughout bootstrap. Disable workers.dev and preview URLs on both web targets and verify that neither has routes, custom domains, schedules or inherited secrets.

Provision two isolated native test backends with separate test resources, keys and room namespaces. Do not reuse the production backend lockfile for these backends. Configure each [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/) in its own environment. The [test origins](../scripts/ci/website.ts) below are deployment assumptions to confirm before rollout.

| Test origin under `isntboxs.workers.dev` | `WEBSITE` service      |
| ---------------------------------------- | ---------------------- |
| `boxscast-ext-staging`                   | `boxscast-web-staging` |
| `boxscast-ext-preview`                   | `boxscast-web`         |

## Before cutover

1. Run the full [Check workflow](../.github/workflows/check.yml) and confirm the [local upgrade rehearsal](compatibility.md#upgrade-and-rollback) passed. Keep the last good Worker versions, their matching asset sets and the routing choice in a private release record.
2. Repeat the upgrade on an isolated staging origin. Pair a test browser on V1, save a theme and keep a private OBS scene. Preserve that origin, its test namespace and key while changing versions. Confirm the Start revision through the binding. Reopen the bookmark, edit the saved theme and reload the original Browser Source.
3. Exercise both recovery paths on staging. Remove the binding to restore V1 on the relocated backend, then restore the previous compatible Worker with its assets. After each switch, verify the same cookie, copied OBS URL, playback and a new save. Confirm the SQLite namespace, migration history and cleanup trigger still match the staging record.
4. Stop on any mismatch. Record only versions, checks and results. Keep cookies, grants, room links and keys out of logs. Complete [native desktop checks](compatibility.md#desktop-checks) before production cutover.

## Website release and rollback

1. Run [Deploy website](../.github/workflows/deploy-web.yml) on `main`. The default stops after staging. A private Worker can activate without a readiness request. The job therefore checks the website through the staging backend, including HTML, JavaScript, CSS, the reserved API path, a streamed POST with its original URL, and the revision manifest.
2. For a release, enable `promote`. The same run must pass staging before the production job. Verify the staging origin and record the last working version and commit before approving. The workflow rebuilds the same commit in the production workspace. Once Start is public, it retains one generation of fingerprinted assets, validating their SHA-256 digests before copying. Void rebuilds at deploy time. The web job never deploys the backend.
3. Confirm the new revision through the preview backend and verify the current public routing at `https://boxscast-ext.isntboxs.workers.dev`. Before cutover this public check expects V1. After cutover it expects the deployed Start revision. A failed smoke check after activation requires recovery.
4. To roll back, revert the website change on `main` and repeat the website workflow. This preserves the departing build's assets for open tabs. For urgent recovery use the recorded previous Worker version following [Void rollback guidance](https://void.cloud/integrations/cloudflare#readiness-and-rollback). A version rollback may drop newer URLs. Retest the original OBS link, dashboard and session. Leave the extension and room namespace in place.

## Backend release and routing

Run [Deploy backend](../.github/workflows/deploy-backend.yml) on `main`. The routing input must agree with the protected backend environment. Keep `v1` until the isolated release and rollback rehearsal passes. To switch, approve `start` in the backend environment and select it at dispatch. The job checks Start through the preview binding before deploying the native Worker. After verifying the public revision, update the web environment to match. Use the same sequence with `v1` to restore the SPA.

The [build check](../scripts/ci/worker.ts) verifies the SQLite export, `void-ws-v1` migration, rate limits, recovery binding and cleanup schedule. The live check reads the [active version](https://developers.cloudflare.com/api/workers/legacy/scripts/versions/methods/get/) and [cron triggers](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/) before and after deployment. Stop on unexpected resource changes or a split deployment. Verify live migration history and ownership against the [baseline](m0-compatibility-baseline.md) before approval. Restore the recorded compatible backend version if needed. Never recreate storage, rotate the recovery key or force an atomic migration as a recovery shortcut.

## After cutover

Recheck a dedicated room through the public origin. Monitor errors, reconnects, missing assets, scheduled cleanup and usage for [the first 24 hours](tanstack-start-migration.md#rollout). Keep V1 and its assets available during that window. If the website is unhealthy, restore the last working website version or select `v1` in the backend workflow. If routing or native room behavior regresses, restore the known-good compatible backend. Recheck session continuity after either recovery.

## Extension distribution

Only a matching stable version tag runs [Release extension](../.github/workflows/release.yml). It rejects origin overrides, tests the hosted bundle and verifies its checksum. [Marketplace sync](../.github/workflows/marketplace.yml) still runs after publication, on selected distribution file changes on `main` or by manual dispatch. See the [release checklist](boxscast-release.md).
