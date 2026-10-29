# Ask Holy Bible — architecture (Task1)

Status as of **2026-10-28**. "Verified" means tested here; "probed" means checked from outside; anything not
inspectable without the owner's dashboards is marked so. Decisions referenced as Dn are in `DECISIONS-Task1.md`.

## 1. The pieces

```
 Phone app (Expo, mobile/)            Website (public/, Cloudflare Pages)
   │  Bible, Helper, audio — as before    │  Bible, Helper — as before; invite.html for invitation links
   │  Church tab, Discover, posts …       │
   ▼                                      ▼
 Firebase project "askholybible" (Google)            Render (free)
   • Authentication (email + password, verification)    • agape-bible-helper: the AI helper (OpenAI today;
   • Firestore (nam5): churches, memberships, posts,      Gemini-ready), reads config/platform for the AI switch
     comments, reactions, videos, reports, invitations  • agape-bible: an older copy of the static site
   • Storage: photos (uploads/ → media/), church logos
   • Cloud Functions (2nd gen, 0–2 instances each):     YouTube (Google): livestreams and videos, played in the
     invitations, roles, moderation, photo processing,   app through the official embedded player
     YouTube sync, story expiry, budget guard           Cloudflare: domain registration and DNS (unchanged)
```

**Which host serves askholybible.com?** Probed 2026-10-28: `askholybible.com` returns byte-for-byte the same page as
`askholybible.pages.dev`, so the domain is served by **Cloudflare Pages** (Option A of Task1 §4). The Render static
site (`agape-bible.onrender.com`) is an older parallel copy and can be retired; the Render **helper** stays (it holds
the AI key). Keeping Cloudflare for DNS and Pages costs nothing extra and needs no DNS change. Moving the site to
Firebase Hosting (Option B) would add one more thing to manage without a benefit: the site is static and talks to
Firebase over HTTPS either way.

**Why Firestore, not PostgreSQL** (Task1 §3): the data is documents with clear owners (a church, a person, a post);
the queries are simple, indexed and paginated (a church's feed, Discover, a church's members); multi-church
isolation is enforced per request by the rules, tested in the emulator; transactions cover what must be atomic
(invitation redemption, role changes); free daily quotas cover the early stages. Reporting needs are counts, done
with aggregation queries (≈1 read per 1,000 items). Nothing here needs SQL joins enough to justify a second database.

## 2. Roles and who decides (Task1 §9–§11, §21)

| Role | Where it lives | Who grants it | What it allows |
|---|---|---|---|
| Owner | Auth custom claim `owner` | `claimOwner` for confirmed emails in `OWNER_EMAILS` (functions env) | Approve/suspend churches, approve channels, transfer pastors, review all reports, platform switches, security log |
| Pastor | `memberships/{church}_{uid}.role` | Only the backend: invitation redemption, an approved church request, a pastor transfer | Their own church: profile, members, teachers, invitations, channel request, moderation, reports about it |
| Teacher | same | The pastor (teacher invitation or "make teacher") | Publish in their own church; photos stay inside the church unless the pastor publishes (D1) |
| Member | same | Joining (open church) or the pastor's approval | Read members' posts, react, comment, report |
| Guest | — | — | The Bible, the Helper, public church content |

A reader's **preferred church** (My Church) is a preference in their synced settings; it never grants anything.
Nothing the app sends is taken as proof of a role: rules and functions read the membership on the server.

## 3. Flows

- **Invitation** (D7): owner or an approved church's pastor → `createInvitation` → a 256-bit token shown once; only
  its SHA-256 is stored; bound to one email; 24 h; limits per day and in total. The recipient opens
  `askholybible.com/invite.html#i=…&t=…` (the token after `#` never reaches a server) → the app → `previewInvitation`
  → `redeemInvitation`, a transaction: valid, unexpired, unrevoked, unused, the caller's **confirmed** email equals the
  invited one → church created (active when the owner invited; pending owner approval when a pastor invited) or teacher
  role granted → invitation consumed for good. Ten simultaneous redemptions: exactly one succeeds (tested).
- **Church request**: a church without an invitation sends `requestChurch`; nothing is created until the owner approves.
- **Posts and photos** (Task1 §16): the app creates the post, then uploads originals into
  `uploads/{church}/{uploader}/{post}/` (Storage rules check the uploader's role and the post); `onUploadFinalized`
  checks it is really an image, rotates it, strips EXIF/GPS, makes 1600 px + 480 px WebP, runs SafeSearch (switchable),
  attaches the result to the post and deletes the original. Photos are read through rules that mirror the post's
  visibility; no public bucket, no guessable URLs.
- **Comments** go through `addComment` (membership, length, links from members refused, cooldown + daily limit);
  **reactions** are one document per person; counts are kept by triggers, never by the app.
- **Reports** are filed under the church the item really belongs to (backend), visible to that pastor and the owner;
  three reporters hide the item automatically; `moderate` hides, restores or removes, and closes the reports.
- **YouTube** (docs/YOUTUBE.md): the pastor proposes the channel, the owner approves; every 15 minutes the free RSS
  feed and, with an API key, `videos.list` (1 unit per 50 videos) update `videos/` and the church's live/upcoming card.
- **Notifications**: written by the backend for one person (reply, reactions — one per post per day, invitation,
  approval, role change); kept 60 days (TTL). No fan-out to every member: a church's new posts are read from the feed.
- **Stories**: posts of kind `story` with `expiresAt` ≤ 25 h; deleted hourly with their photos and replies.
- **Account deletion**: profile, synced data, saved posts, notifications and memberships erased; comments stay as
  "Former member"; a church whose pastor left is flagged for the owner.

## 4. AI (Task1 §6, §25)

The Helper already retrieves the selected pastors' explanations (st-takla Arabic, Fr. Tadros Malaty English, and the
other authors in `data/`), grounds the answer in them, shows sources and checks citations (`lib/cite-check.js`,
audit set `npm run audit:helper`). It runs on OpenAI today; `lib/providers.js` already supports Gemini
(`AI_PROVIDER=gemini` + `GEMINI_API_KEY` on Render). **Switching is a configuration change, but D12 requires running
the audit set on Gemini and a doctrine review first** — not done yet (needs the Gemini key).
New: the owner's AI switch (`config/platform.aiEnabled`, honoured by the helper within a minute) and the pastoral
safety layer (`lib/safety.js`, D11). AI questions are not stored.

## 5. What is deployed, and what waits

| Piece | State |
|---|---|
| Firestore rules (full model) | **Deployed** 2026-10-28, 22 rule tests pass |
| Firestore indexes + notification TTL | Blocked: needs the Blaze plan (Firebase refused: "billing disabled") |
| Cloud Functions (31) | Blocked: needs the Blaze plan |
| Storage rules / bucket | Blocked: new projects need Blaze for Storage |
| Website (invite page) | Ships with the next push to `main` (Cloudflare Pages builds from the repo) |
| Helper (AI switch, safety layer) | Ships with the next push (Render deploys `main`) |
| App (church features) | In the code; reaches phones with the next store build (`eas build`) |

See `docs/OPERATIONS.md` for deployment, backups and monitoring, and `docs/COSTS.md` for costs.
