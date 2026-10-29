# Ask Holy Bible — costs (Task1 §3, §25, §27)

Prices were checked on **2026-10-28** from the pages listed under *Sources*; where a page could not be read in full,
the figure is marked *(verify)*. These are **estimates with stated assumptions**, not bills. Nothing here is free
forever, and nothing here is expensive by default: the right service for each workload, with free allowances first.

## 1. What is billed today

- **askholybible (Firebase):** nothing. The project is on the free Spark plan; Firebase refused to deploy indexes
  because "billing is disabled" (2026-10-28). So **the $4–5 Google charges you saw do not come from this project.**
  Your Google account also has the Firebase projects *agape* (agape-95c9f), *Calc*, *DoTask* and *kidsy*; open
  **Google Cloud console → Billing → Reports**, group by **Project** and then **SKU**, to see which one it is.
  (I could not open billing myself.)
- **Render:** two free services. **Cloudflare:** DNS and Pages, free; the domain renewal (about $10 a year for a
  .com at Cloudflare's cost price — *verify* in Cloudflare → Domain Registration).
- **OpenAI** (the Helper): pay per use — see its usage page; not visible to me.

## 2. Unit prices used (2026-10-28)

| Service | Free allowance | Price beyond it |
|---|---|---|
| Firestore reads / writes / deletes | 50,000 / 20,000 / 20,000 a day; 1 GiB stored | Regional us-central1: $0.03 / $0.09 / $0.01 per 100,000; storage ≈ $0.15/GiB-month. Our database is **nam5 (multi-region)**, which costs more — about 2× *(verify in the pricing table "by location")* |
| Firestore TTL deletes, backups, PITR | none | deletes at the delete price; backups billed on backup size × time kept |
| Cloud Functions (2nd gen) | 2M invocations, 400K GB-s, 200K CPU-s a month | $0.40 per million invocations; compute at Cloud Run rates |
| Cloud Storage (photos) | 5 GB stored, 100 GB downloaded, 5K uploads, 50K downloads a month (us-central1/us-east1/us-west1 buckets only) | Cloud Storage rates; download ≈ $0.12/GB |
| Cloud Vision SafeSearch | 1,000 images a month | ≈ $1.50 per 1,000 *(verify)* |
| Authentication | 50,000 monthly active users | per-MAU price beyond that *(verify: Identity Platform rates)* |
| Cloud Messaging (push) | no charge | — |
| YouTube Data API | 10,000 units a day per project; videos.list = 1 unit (50 videos per call) | no money: a quota; more quota is requested through Google's audit form |
| YouTube playback (embedded) | YouTube pays delivery | — |
| Gemini 2.5 Flash-Lite | free tier exists (data may be used to improve Google's products) | $0.10 input / $0.40 output per 1M tokens |
| Gemini 2.5 Flash | free tier exists | $0.30 / $2.50 per 1M tokens |
| Gemini 3.1 Flash-Lite | — | $0.25 / $1.50 (rising 1 January 2027) |

## 3. Gemini: what AI answers would cost

Assumptions (from `lib/ai.js`): one Helper answer = the answer call (≈ 6,000 input tokens: the question, the verses
and the six best explanations; ≈ 700 output tokens) + two small calls (key verses, follow-up questions: ≈ 1,500 input
and 150 output each). Total ≈ **9,000 input + 1,000 output tokens per question**. Identical questions within 24 hours
are answered from the helper's cache (not counted below, so these are upper figures).

| Questions a day | 2.5 Flash-Lite ($0.0013 each) | 3.1 Flash-Lite ($0.0038) | 2.5 Flash ($0.0052) |
|---|---|---|---|
| 1,000 | ≈ $39 / month | ≈ $113 / month | ≈ $156 / month |
| 10,000 | ≈ $390 / month | ≈ $1,130 / month | ≈ $1,560 / month |
| 100,000 | ≈ $3,900 / month | ≈ $11,300 / month | ≈ $15,600 / month |

What moves this most: the amount of explanation text sent (input tokens), the model, and the cache hit rate.
Controls in place: per-device limits (`ASK_LIMIT`, 30 questions per 10 minutes), 24-hour answer cache, the owner's AI
switch, the budget guard. **Unauthenticated readers can ask** (as today); if usage grows, require sign-in for AI
answers beyond a few per day — a one-line change in the helper.

## 4. The church network by stage

Assumptions per daily active user (DAU): opens their church twice (≈ 17 reads each), one post with its comments
(≈ 14 reads), the notifications badge (1 read) → **≈ 50 reads a day**; ≈ 2 writes a day (reactions, comments and the
backend's counters). Photos: ≈ 20 a week per church, ≈ 290 KB each (picture + thumbnail); a feed shows thumbnails
(≈ 30 KB). Firestore at nam5 ≈ $0.06 per 100K reads and $0.18 per 100K writes (*verify*).

| Stage | Users / DAU | Firestore | Photos (storage + download) | SafeSearch | Functions | Total / month |
|---|---|---|---|---|---|---|
| Early development | < 100 / 20 | $0 (free quota) | $0 | $0 | $0 | **$0** (+ AI) |
| 10 churches | 1,000 / 200 | $0 | $0 | $0 | $0 | **≈ $0** (+ AI) |
| 100 churches | 10,000 / 2,000 | ≈ $1–2 | ≈ $0–2 | ≈ $10 | $0 | **≈ $15** (+ AI) |
| 1,000 churches, 10K users | 10,000 / 2,000 | ≈ $1–2 | ≈ $5 | ≈ $130 | $0 | **≈ $140** (+ AI) — or ≈ $10 with SafeSearch off |
| 1,000 churches, 100K users — low (5% daily) | 100,000 / 5,000 | ≈ $4 | ≈ $10 | ≈ $130 | ≈ $0 | **≈ $145** (+ AI) |
| — moderate (15%) | / 15,000 | ≈ $15 | ≈ $25 | ≈ $130 | ≈ $1 | **≈ $170** (+ AI) |
| — high (35%) | / 35,000 | ≈ $37 | ≈ $110 | ≈ $130 | ≈ $5 | **≈ $280** (+ AI; + Auth beyond 50K MAU) |

Expensive patterns to watch: **photo downloads** (high activity: ≈ 1 TB a month of thumbnails), **SafeSearch** on
every photo (the owner can switch it off; photos then still need a pastor for public posts, and reports stay),
**AI questions** (section 3), and **Auth beyond 50,000 monthly users**. Livestreams and videos cost nothing here:
YouTube carries them.

One-time costs: none required. Recurring: the domain, and whatever usage passes the free allowances.

## 5. Guards (D5)

1. **Budget with alerts** — Google Cloud console → Billing → Budgets & alerts → *Create budget*: project
   askholybible, amount (for example $25), alerts at 50%, 90%, 100%, and **Connect a Pub/Sub topic** named
   `budget-alerts` in project askholybible.
2. **Kill switch** — the function `budgetGuard` listens to that topic; when the month's cost reaches the budget it
   switches off photo uploads, AI answers and the YouTube sync at once and tells the owner. The Bible, churches and
   posts keep working. Switch them back on in the owner console. (Budget alerts alone do not stop spending.)
3. **Instance caps** — every function: 0–2 instances, billed only while serving (CLAUDE.md).
4. **Per-person limits** — invitations, comments, church requests, YouTube refreshes, AI questions.

## Sources

- [Firebase pricing](https://firebase.google.com/pricing) · [Firestore billing](https://firebase.google.com/docs/firestore/pricing) · [Firestore pricing by location](https://cloud.google.com/firestore/pricing)
- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [YouTube Data API quota costs](https://developers.google.com/youtube/v3/determine_quota_cost)
- [Cloud Vision pricing](https://cloud.google.com/vision/pricing)
- [YouTube: ads on embedded videos](https://support.google.com/youtube/answer/132596)
