# Ask Holy Bible — operations: deploy, back up, recover, monitor, test

## 1. Deploying

Everything below runs from `firebase/` with the Firebase CLI signed in as the project owner. Every function is
capped at **0–2 instances**, billed only while serving (CLAUDE.md); nothing else runs on Cloud Run.

**Once (the owner):**
1. Upgrade **askholybible** to the **Blaze** plan (Firebase console → ⚙ → Usage and billing → Modify plan) and create
   the budget of `docs/COSTS.md` §5 with its Pub/Sub topic `budget-alerts`.
2. Firebase console → **Storage → Get started**, location **us-central1** (the free allowance applies only to
   us-central1, us-east1 and us-west1 buckets).
3. Optional: a YouTube Data API key in `functions/.env.askholybible` (docs/YOUTUBE.md).
4. Create a long random `HELPER_CONFIG_KEY` and set the same value as a Firebase Functions secret and as a Render
   helper environment variable. From `firebase/`, run:
   ```sh
   npx firebase functions:secrets:set HELPER_CONFIG_KEY --project askholybible
   ```
   Then add `HELPER_CONFIG_KEY` and `FIREBASE_PROJECT_ID=askholybible` to Render. The Helper uses this secret only to
   fetch the owner's private AI configuration. Redeploy functions after setting the secret.

**Each release** (after `npm test`, `npm run test:functions` and `npm run test:app` pass — CI runs them on every push):
```
npx firebase deploy --only firestore,storage,functions --project askholybible
```
Then push `main` (Render redeploys the helper) and publish the website. askholybible.com is a direct-upload Pages
project, so pushing does not update it: from the repo root, with `mobile/node_modules` installed and `mobile/.env` in
place (the phone app at `/m/` is built from `mobile/`), run `npm run build:pages`, then
`npx wrangler pages deploy dist-web --project-name=askholybible --branch=main`.
The phone app reaches people through a store build: from a clean checkout, `eas build --profile production`
(the public Firebase settings are in `mobile/eas.json`).

**After the first functions deploy:** sign in to the app with the owner email (`OWNER_EMAILS` in
`functions/.env.askholybible`), confirm the email, open *More → Owner console → Activate owner access*.

## 2. Secrets and settings

| Where | What | Secret? |
|---|---|---|
| Render (helper) | `HELPER_CONFIG_KEY` (same value as the Firebase secret), `FIREBASE_PROJECT_ID=askholybible`, `PROXY_KEY`; optional `AI_CONFIG_URL` | Yes — only in Render |
| Cloudflare Pages | `PROXY_KEY` (same value as Render) | Yes |
| Firebase Functions Secret Manager | `HELPER_CONFIG_KEY` | Yes — only the `helperAIConfig` function can read it |
| Firestore `private/globalAI` | Owner-selected provider and API key | Yes — no app or user has Firestore read access |
| `firebase/functions/.env.askholybible` (not committed) | `OWNER_EMAILS`, `SITE_URL`, optional `YOUTUBE_API_KEY` | The YouTube key: restrict it to the YouTube Data API |
| `mobile/eas.json`, `mobile/.env` | Firebase web settings (`EXPO_PUBLIC_FIREBASE_*`) | No — public identifiers; access is decided by the rules. Restrict the browser key in Google Cloud → Credentials to the Firebase APIs it needs |
| Firebase Auth | email templates (`firebase/email-templates.md`) | No |

No service-account key exists anywhere: functions use their own runtime identity.

## 3. Backups and recovery (Task1 §28)

| Data | Backup | Recovery |
|---|---|---|
| Firestore (churches, memberships, posts, comments, invitations, reports, audit) | **Daily backups kept 14 days**: `npx firebase firestore:backups:schedules:create --database "(default)" --recurrence DAILY --retention 14d --project askholybible` (needs Blaze). For mistakes caught within a week, also turn on **point-in-time recovery** (Firestore → Disaster recovery). | `gcloud firestore databases restore --source-backup=… --destination-database=restored`, check it, then copy the needed documents back. Never overwrite `(default)` before the restored copy is verified. |
| Photos (Storage `media/`) | New buckets keep deleted files for **7 days** (soft delete). Originals are deleted after processing by design; the processed photo is the copy. | Restore soft-deleted objects in the console within 7 days. |
| Bible content, commentaries, audio lists (`data/`) | Git (GitHub) — the source of truth; rebuilt by `tools/` | `git checkout` |
| Rules, indexes, functions, app, site | Git; tag `pre-expansion-baseline` is the state before Task1 | Redeploy from a commit |
| Firebase Auth accounts | Exportable: `npx firebase auth:export accounts.json --project askholybible` (contains password hashes — store offline, never in git) | `auth:import` |
| Readers' synced settings (`userData`) | Also on each reader's phone | — |

Reconstructable without backup: `videos/` (the YouTube sync rebuilds it), counters (recomputable), notifications.
Test a restore once after the first backup exists (into a separate database name).

## 4. Monitoring (Task1 §30)

The owner console shows real counts, whether the Helper answers, the month's cost against the budget, the switches, and
the security log (`auditEvents`). `docs/OWNER.md` is the owner's complete guide to every control.
In Google Cloud console → Monitoring → **Alerting**, create (after Blaze):
- *Cloud Function error rate* > 5% over 10 minutes (all functions);
- *Firestore document reads* > 2,000,000 a day (unexpected traffic);
- *Cloud Functions instance count* = 2 for 15 minutes (at the cap: think about capacity);
- the **budget** alerts of `docs/COSTS.md` §5 (with the automatic kill switch).
AI usage: the selected provider's usage page; the helper logs only timings, never questions. Choose and rotate the
global provider/key from **Owner console → Limits and announcement**; do not put provider keys in app preferences,
public configuration, or `config/platform`.

**The helper stays awake.** Render's free plan puts a server to sleep after 15 minutes without a visit, and waking it
took about a minute (the reader's question waited). The helper visits its own `/ping` every 10 minutes
(`RENDER_EXTERNAL_URL`, set by Render), so it is always on: about 744 of the workspace's 750 free instance hours a
month. Another free web service in the same Render workspace would run the hours out (then every free service there
stops until the month ends): set `KEEP_AWAKE=0` on the helper, or move it to a paid plan.

**Account deletion asked for by email.** The support page (`support.html#delete-account`, the Delete account URL
given to Google Play) promises deletion within 7 days for people who write from their account's email. Check the
sender matches the account, then Firebase console → Authentication → find the email → ⋮ → **Delete account**.
`onAccountDeleted` then erases the same data as the in-app button. Reply when it is done.

## 5. Tests (Task1 §31)

| Command | What it proves | Result 2026-11-05 |
|---|---|---|
| `npm test` (root) | Bible engine, helper, safety layer, AI switch, the Gemini request and its streamed reply, the page around the phone app, and the reader's look (parchment, Bible font, everything on the first page) | 71/71 |
| `firebase/ npm test` | Firestore + Storage rules: every forbidden action of Task1 §21 is refused, and the emergency stop and a suspended account close writing | 28/28 |
| `firebase/ npm run test:functions` | All backend functions end to end in the emulators (invitations incl. races, roles, moderation, photos, deletion, classes, class codes and their wrong-try limit, YouTube sync with recorded answers, budget guard, the owner's tools for people, limits, switches and the announcement) | 38/38 |
| `firebase/ npm run test:app` | The app's own code (`lib/church.ts`, `lib/auth.ts`) against real rules + functions, including the owner finding and acting on a person | 3/3 |
| `firebase/ npm run test:load` | 100 simultaneous reactions (exact counts), 50 simultaneous feed loads, 10 simultaneous redemptions of one invitation (exactly one wins) | 4/4 |
| `mobile/ npx jest`, `tsc`, `eslint` | App unit tests (incl. blocking a person, the study tools), types, lint | 81 passed, 3 skipped, clean |
| The whole Bible in the app, and TestSprite | Every chapter opened with the Next arrow in Arabic and English; 27 AI-written tests of the study tools, library and second version ([TESTING.md](TESTING.md)) | 1,326/1,326 chapters; 27/27 |

**Load figures are emulator figures** (one local process, functions run one at a time in that mode): 100 reactions
p50 ≈ 2.1 s, 50 feed loads p50 ≈ 0.7 s. They show correctness under concurrency, **not production speed**.

**Not yet verified** (needs Blaze and real use): production latency and cold starts of functions; Firestore index
build in production; SafeSearch on real photos; the YouTube sync against real channels; the embedded player on
every phone model; capacity beyond 2 instances × 40 concurrent requests per function; push notifications (not built:
Firebase Cloud Messaging needs a development build with APNs/FCM keys, not Expo Go — in-app notifications are built).
