# Task1 acceptance checklist (Task1 Part 33, §34)

The brief's rule: each capability must be **implemented and tested, or explicitly identified as blocked by an
external dependency**. Checked on 2026-10-29 against the deployed system (Firebase project `askholybible`,
askholybible.com on Cloudflare Pages, the helper on Render).

**Test suites and results on 2026-10-30** (load: 2026-10-29; no backend code changed since)

| Suite | Command | Result |
|---|---|---|
| Firestore and Storage rules | `npm test` in `firebase/` | 25/25 |
| Backend end to end (real sign-ins, callables, triggers) | `npm run test:functions` in `firebase/` | 26/26 |
| Load | `npm run test:load` in `firebase/` | 4/4 |
| The app's own code against the emulators | `npm run test:app` in `firebase/` | 2/2 |
| App unit tests | `npx jest` in `mobile/` | 51/51 (2 suites skipped: the emulator ones, run above) |
| Reader, helper, safety, Gemini request | `npm test` in the root | 27/27 |

Status key: **Done**, meaning implemented and tested (the evidence column names the test). **Blocked**, meaning it
waits on something outside the code; the blocker is named.

## Core application

| Requirement | Status | Evidence |
|---|---|---|
| Existing Bible features are preserved | Done | Root suite 26/26 (engine, data); app tests 49/49; askholybible.com home and `/api/books` answer 200 |
| Existing verse-sharing features continue to work | Done | Not changed by Task1; app tests pass. The picture itself has no automated test |
| The existing audio library remains functional | Done | Not changed by Task1; `voices-test`, `miniplayer-test` |
| Gemini integration works where implemented | Done in code; a live call is blocked on a key | Gemini is used in two places: a reader's own Google AI Studio key in Settings, which comes first, and the helper's `GEMINI_API_KEY`. `safety-test` covers choosing it, plus Google's documented request and streamed reply played back: system instruction, roles, chunks broken mid-line, and a refused key. The live helper runs on OpenAI (`render.yaml`). A key is now in the local `.env` (2026-10-30), but a live call returns 403: the Gemini API (`generativelanguage.googleapis.com`) is disabled in the key's project, askholybible. Once the owner enables it, run `npm run audit:helper` with Gemini before switching the helper (D12) |
| Answers use the approved pastor sources | Done | The helper answers from the stored Coptic commentaries (`engine-test`: verse explanations, follow-ups, both languages) |
| Source attribution is accurate | Done | Citation check (`engine-test`: "a verse quoted a few words after its reference is checked too") |
| Supported languages render correctly | Done | `i18n-test`: every key has Arabic and English with the same placeholders and one script per screen; `translations-test` |

## Church network

| Requirement | Status | Evidence |
|---|---|---|
| Authorized pastors can create or manage their own church profiles | Done | functions: "a pastor invitation: preview, wrong person, unconfirmed email, redemption, and never twice"; "a pastor manages only their own church" |
| Unauthorized people cannot create official churches | Done | rules: "nobody creates an official church from the app"; functions: "a church without an invitation can ask; only the owner…" |
| Invitations expire after 24 hours | Done | functions: "expired and revoked invitations never work" |
| Invitations are single-use | Done | functions: "…redemption, and never twice"; load: "one invitation, 10 simultaneous redemptions: exactly one church is created" |
| Invitations cannot be reused by a second person | Done | functions: "two redemptions of one invitation at the same moment: exactly one succeeds" |
| Unauthorized recipients cannot redeem restricted invitations | Done | functions: "…wrong person, unconfirmed email…"; "an unconfirmed email cannot redeem" |
| Pastors can manage their own teachers | Done | functions: "pastors invite pastors… and teachers for their own church only"; `setMember` (make teacher / member, ban, remove) |
| Teachers can publish only within their authorized scope | Done | rules: "only an active pastor or teacher posts, as themselves, into their own church"; "photos go public only through the pastor"; "classes: only the pastor or a teacher opens one…" |
| Members cannot grant themselves administrative permissions | Done | rules: "a user cannot make themselves pastor or teacher, or approve their own membership" |
| Church A cannot access Church B's protected administration data | Done | rules: "membership lists are private to the church"; "…private administration is for its pastor and the owner"; "a pastor cannot change another church" |

## Community

| Requirement | Status | Evidence |
|---|---|---|
| Users can select their preferred church | Done | App: "Make this my church" (synced preference, never a role); rules: "a user profile cannot carry role fields" |
| My Church displays the appropriate church content | Done | app test: the guest and member feeds differ exactly by visibility |
| Discover Churches allows intentional exploration | Done | app test: church search and Discover; rules: "feeds: the church feed and Discover work as queries" |
| Authorized content can be published | Done | app test: announcement, members' post, story |
| Photos are stored in object storage rather than in Firestore | Done | Storage rules tests (uploads, processed photos); functions: "a photo is resized, its location removed, a thumbnail made, and the original deleted"; `onUploadFinalized` live in us-east1 next to the bucket |
| Posts, reactions, comments and sharing work | Done | app test: comments, replies, reactions, saved posts; load: "100 people react to one post at the same moment: the total is exact". The share sheet has no automated test |
| Inappropriate content can be reported and moderated | Done | rules: "anyone signed in can report…"; functions: "reports are filed under the real church, and enough reports hide the item", "moderation…" |
| Church classes (added 2026-10-29): members see lessons only when admitted | Done | rules: "classes: lessons are for the students admitted…"; functions: "classes: the backend counts admitted members…"; app test: open a class, join with its code, read lessons, close |
| Sunday school classes and meetings (added 2026-11-04): the pastor and teachers open both; a class is its teacher's own students, who join with a 4–6 digit code; a meeting is open to every member of the church with no code; both live inside their church | Done | rules: "classes: only the pastor or a teacher opens a class or a meeting…", "classes: nobody joins from the app (the backend checks the code); a code is for its class's teacher and the pastor only", "…a meeting's topics for every member of its church"; functions: "class codes: the teacher or the pastor makes them; members join with the right one; wrong tries are limited" (5 per 15 minutes, 20 a day, counted before the lookup so a burst of tries is counted too; Arabic digits accepted; the code goes with a deleted class); app test: a 4-digit code at creation, a new 6-digit one, a wrong code refused, joining with Arabic digits, the meeting's topics read with no join step, the teacher told who joined |
| The owner controls the whole platform from the app (added 2026-11-05): any church, any person, limits, switches, an emergency stop, one announcement to everyone, and a log in plain words | Done, not yet deployed | functions: "the owner finds anyone by email, name or id…", "suspending an account stops sign-in and new content at once…", "the switches: settings are checked…", "an announcement: only the owner writes one…", "the owner edits any church…", "closed comments, closed church requests and a frozen network are refused…"; rules: "while the network is frozen nobody posts, joins or reacts…", "a suspended account writes nothing…"; the app against the emulators: "the owner finds a person, acts on them, reads the log, and speaks to everyone". The screens were tapped through in English and Arabic by hand against the emulators. Guide: `docs/OWNER.md` |
| A reader can block an abusive person (§22 harassment; App Store 1.2), added 2026-10-30 | Done | Block, or Block and report, in the menus of other people's posts and comments. Their posts, stories and comments disappear for that reader at once. Profile lists the blocked people, with Unblock. The list syncs with the reader's settings. `store-test`: "blocking a person". The menus themselves have no automated test |
| The privacy policy matches the app (§21, platform policies), updated 2026-10-30 | Done | `privacy.json` (in the app, and askholybible.com/privacy.html) covers Firebase accounts, church posts, who sees memberships, photo checks, reporting, blocking, YouTube, 13+ accounts, and what deletion erases and keeps. The support page's `#delete-account` section is the Delete account URL for Google Play. The store answers are in `mobile/store/README.md` |

## Video

| Requirement | Status | Evidence |
|---|---|---|
| Eligible churches can connect their authorized YouTube channels | Done | functions: "a YouTube channel is used only after the owner approves it" |
| Official livestreams are associated with the correct church | Done | units: "live and upcoming streams appear on the church…" |
| Users can watch eligible streams inside the application | Done | App video screen (YouTube's privacy-enhanced player). The player itself has no automated test |
| Available recordings can be displayed | Done | units: "the feed is read: titles decoded, Shorts recognised"; rules: videos of suspended churches are hidden |
| Unauthorized users cannot publish official church streams | Done | rules: "nobody writes videos from the app"; the channel must be approved by the owner |
| Video upload workflows comply with the platform's restrictions | Done | No direct video hosting. Videos are YouTube links (rules: "a video link must be a YouTube id"); `docs/YOUTUBE.md` |
| API quotas and failures are handled correctly | Done | units: "an exhausted quota is remembered…", "without an API key only the free feed is used", "a stream deleted or made private stops being shown" |
| The application does not falsely promise YouTube monetization | Done | `docs/YOUTUBE.md` (Monetization); the app's note: ads and view counts belong to YouTube and the channel owner |

## Infrastructure

| Requirement | Status | Evidence |
|---|---|---|
| The domain remains properly configured | Done | askholybible.com and www served by Cloudflare Pages (deployment 8ee166c9), checked 2026-10-29 |
| DNS records are not accidentally destroyed | Done | Task1 made no DNS changes (Pages deploys only) |
| Hosting is documented | Done | `docs/ARCHITECTURE.md` §1, §5; `docs/OPERATIONS.md` §1 |
| Secrets are protected | Done | `functions/.env.askholybible` is git-ignored; AI keys live only in Render; helper test: "health tells the engine without any secret". The Firebase web settings are public identifiers by design |
| Firestore and Storage rules are tested | Done | rules suite 25/25 |
| Backups and recovery procedures are documented | Done | Daily Firestore backups kept 14 days (live since 2026-10-29); `docs/OPERATIONS.md` §3 |
| Cost monitoring is configured where appropriate | Done, and one step left for the owner | `budgetGuard` live; units: "the spending guard switches paid features off when the budget is reached, and only then". The owner still has to create the Cloud Billing budget linked to Pub/Sub topic `budget-alerts` (`docs/COSTS.md` §5) |
| Performance has been measured | Done | load suite 4/4 (100 simultaneous reactions, 50 readers loading a feed, 10 simultaneous redemptions) |
| Critical security tests pass | Done | rules 25/25, backend 26/26, app 2/2 |

## Financial transparency

| Requirement | Status | Evidence |
|---|---|---|
| The current architecture is documented | Done | `docs/ARCHITECTURE.md` |
| Actual charges are distinguished from estimates | Done | `docs/COSTS.md` §1 (billed today) versus §3–§4 (estimates) |
| Monthly cost estimates state their assumptions | Done | `docs/COSTS.md` §2 (unit prices, dated), §4 (scenarios) |
| Expensive usage patterns are identified | Done | `docs/COSTS.md` §3–§5 |
| Free allowances are distinguished from paid usage | Done | `docs/COSTS.md` §2 |
| The application can be monitored as usage grows | Done | Owner console (real counts, YouTube units); `config/billing` from the budget messages; `docs/OPERATIONS.md` §4 |

## Waiting on the owner (not code)

1. **Owner access:** in the app, More → Owner console → Activate owner access (signed in as waeil.usa@gmail.com).
2. **Budget alert:** Cloud Billing budget → Actions → connect Pub/Sub topic `budget-alerts` (project askholybible).
3. **Gemini (optional):** the key is in `.env`; enable the Gemini API in project askholybible
   (APIs & Services → Generative Language API → Enable). With billing on, its calls are charged; a key from a project
   without billing stays on the free tier. Then `npm run audit:helper` before switching (D12).
4. **Store release:** use the newest Android build, which includes blocking (see `mobile/store/README.md` and the
   EAS builds page). Uploading it to Google Play needs your Play Console account; Google takes the first upload only by
   hand. iOS store builds need your Apple Developer account. Both stores need the
   [demo account for reviewers](../mobile/store/README.md#the-demo-account-for-reviewers), which you make once owner
   access is active.
