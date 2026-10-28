# OPERATIONS ROOM — FULL DELIBERATION TRANSCRIPT
## Project: Ask Holy Bible (askholybible.com) — source brief: Task1.docx, Sections 1–35

*Recorder's oath: I transcribe. I do not conclude, summarize, or answer. Words below belong to the speakers.*

*Recorder's procedural note: this file is the official record of the session. It replaces the earlier rough notes taken in chat, including a draft in which the Maestro was wrongly shown speaking. The Maestro has not spoken. Items left open in the rough notes are argued on the record here:*
- *pastor-verification throughput — Section 10*
- *the lens for users with no church — Section 6*
- *the owner-gate items (member video, stories, DMs, instance cap) — Sections 15, 18, 22 and 26*

**Seated:**
- **Karim Haddad** — The Engineer
- **Vera Lindqvist** — The Devil's Advocate
- **Bob** — The Stupid Customer
- **Dr. Teodora Malik** — The Domain Expert (called in first; see Section 1)
- **The Maestro** — silent observer for the entire session

**Rules posted on the wall:** (1) no compliments or easy agreement — Vera and Bob must reject first drafts with a fatal flaw; (2) the Expert breaks each idea to its roots and forecasts second-order disasters; (3) the plan must visibly evolve under fire.

---

## SECTION 1 — Mission (Task1 §1) · Calling the Expert

**Recorder (procedural, before anyone speaks):** The brief was analysed before the room opened. Its objective is three products under one domain:
1. A Bible-first reader with grounded AI answers.
2. A multi-tenant church network with invitations, roles, feeds, video, photos, stories, moderation and notifications.
3. All of it run by a single owner on a low budget, who has already seen unexplained Google charges of $4–5 on a single day.

The highest-consequence failures are identity forgery, cross-church data leakage, harm to minors, doctrinal misrepresentation by AI, and runaway cost. The room needs one person whose career spans multi-tenant Firebase/GCP platforms, trust-and-safety at a faith community network, and cost engineering for small operators. That person is called in.

*Dr. Teodora Malik enters.*

**Malik:** Before anyone builds, here are the four roots everything in this brief reduces to:
- **Identity** — who someone is, and who vouches for them.
- **Tenancy** — which church owns each byte.
- **Authority** — whose words carry weight: Scripture, a named pastor, the AI, a member.
- **Marginal cost** — what each read, upload, AI call and view costs, and who pays.

Every one of the 35 sections is a UI over those four. Get one root wrong and the failure spreads to everything built on it.

There is also a contradiction in the brief you must not ignore. Section 2 says preserve what works. Section 3 says prefer Google. The working system today is not on Google:
- the site and data are served from Render
- the AI helper calls OpenAI from a second Render service
- the mobile app is Expo
- askholybible.com was just pointed at Cloudflare Pages with a proxy function

Two of the owner's own rules pull in opposite directions. Whoever pretends otherwise will break something.

**Bob:** I just want to read John 3:16 without making an account. Is that allowed in your four roots?

**Malik:** That's the most important sentence anyone will say today, Bob. Keep saying it.

---

## SECTION 2 — Protect the existing project (Task1 §2)

**Karim (Draft 1):**
- Branch off main.
- Run the audit.
- Then migrate the site to Firebase Hosting and the AI to Gemini, to consolidate on Google.

**Vera:** Rejected. **Fatal flaw:** "then migrate" is written before the audit exists. You've decided the result of an inspection you haven't done. If the Render service does server-side work, a static host breaks it. And you'd go from two hosts to three — Render, Cloudflare Pages, Firebase — while calling it consolidation.

**Bob:** Also, "branch" — is that like a backup? Because last time someone said "backup" my photos disappeared.

**Malik:** Bob's confusion is the real requirement. A git branch is not a backup of data. The root is that there are three separate things to protect, and each needs its own protection:
- **Code** → branch plus a tag.
- **Data** → the Bible corpus, commentaries, dictionary, library, audio indexes: an inventory and offline reproducibility.
- **Configuration** → env vars, DNS, Render settings: written down, values never printed.

Second-order risk: the corpus was built by scrapers against st-takla and a Google Drive. If those sources change and the server disk is lost, you can't rebuild what the AI cites.

**Karim (Revision 1):**
- Tag `pre-expansion-baseline` on main and work on a `dev` branch.
- Data inventory: every data file, its size and source, and whether it can be rebuilt.
- A configuration map that holds names only, never secrets.
- **No migration may be proposed until the audit is written.** Every audit line is marked *inspected* or *not accessible* — Cloudflare dashboard, Google billing, Render dashboard, OpenAI usage.

**Vera:** "Not accessible" will be most of the external lines. Then the audit is half guesses.

**Karim:** Then it's half *declared unknowns*. §2 literally says "do not guess". Declaring an unknown follows that rule; guessing would break it.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 3 — One ecosystem, low cost, Firestore vs PostgreSQL, the $4–5 charge (Task1 §3)

**Karim (Draft 1):**
- Gemini for AI.
- Firebase Auth.
- Firestore as the main DB.
- Storage for photos.
- Cloud Run (min 0, max 2, request billing per CLAUDE.md).
- YouTube for video.

**Vera:** **Fatal flaw:** you're adding Google services while an unexplained charge is still running. Likely culprits:
- Artifact Registry storing old images
- a Cloud Run service with min instances above 0
- Cloud Build triggers
- Firestore PITR
- egress
- a forgotten VM

You'd be scaling something you can't see.

**Malik:** Root: **observe before building.** Second-order: at 100k users, a Firestore trigger that writes into its own collection doesn't cost $5 a day, it costs $5 a minute. Max instances of 2 caps compute, not writes.

**Bob:** Is it Google or not Google? Pick one, I'm getting a headache.

**Karim (Revision 2):**
- **Phase 0 cost audit first**: billing export to BigQuery (or the owner's screenshot of the per-SKU breakdown if export isn't granted), budgets at $5/$20/$50, and a check of every Cloud Run service against CLAUDE.md.
- Google is the *default for new components*. **Existing working components move only when a written benefit exceeds the risk.**

**Vera:** Now Postgres. You'll have memberships, invitations with expiry, verifications, reports, moderation actions, audit logs, cross-church reporting. That's relational data.

**Malik:** The root isn't the database brand. It's **where each invariant must hold.** Three cases:
- **Single-use invites** need transactions. Firestore has them.
- **"An ex-member can't read posts"** is enforced at the edge by Security Rules. Postgres would need an API layer you'd write yourself.
- **Cross-church reporting** is analytics and can tolerate lag. Use a BigQuery export.

Second-order risk: Firestore has no `ALTER TABLE`. A wrong schema means migration scripts over millions of documents. So the schema is designed *before* data exists.

**Karim (Revision 3):** Firestore for the live app, provisionally. BigQuery export for reports. A schema document reviewed before any write.

**Vera:** "Provisionally" carries the whole sentence.

**Karim:** It's meant to. It gets removed only when the §19 schema passes review.

---

## SECTION 4 — Domain, DNS, hosting (Task1 §4)

**Karim:** The brief offers options: Cloudflare Pages with Cloudflare DNS, Firebase Hosting behind Cloudflare DNS, or others. Draft 1: **Option A** — Cloudflare registrar + DNS + Pages for the static app; dynamic API on Cloud Run behind the Pages proxy function already in the repo.

**Vera:** **Fatal flaw:** Pages Functions proxying to an origin adds a hop and a second runtime with its own limits and logs. When something breaks you have two dashboards and no single trace. And Render still exists — you haven't said what happens to it.

**Bob:** I don't know what any of that means. Does askholybible.com open or not?

**Malik:** Root: the domain is the one asset that must never break. Second-order risks:
- Moving DNS or toggling Cloudflare proxy mode over a Firebase-hosted origin causes certificate provisioning failures.
- A Pages proxy in front of an origin that also has a public URL creates a **bypass**: rate limits on the proxy don't protect the raw origin.

**Karim (Revision 4):**
- Keep the Cloudflare registrar and DNS.
- Keep Pages serving the static app.
- The API origin stays wherever the audit finds it, Render today. A Cloud Run move is a separate, costed decision.
- Rate limits and App Check verification are enforced **at the origin**, not just at the proxy, so bypassing the proxy gains nothing.
- One request ID is passed through proxy → origin, giving one trace across both dashboards.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

**Bob:** So it opens?

**Karim:** It opens, Bob. It already does.

---

## SECTION 5 — Bible-first (Task1 §5)

**Karim (Draft 1):** Bottom tabs: Bible · Ask · My Church · Videos · Profile.

**Bob:** **Fatal flaw:** I open it and it asks me to log in to see "My Church". I don't have a church in your app. Delete.

**Vera:** And "Videos" as a top-level tab puts a feed one tap from the Bible. That's how Bible apps turn into scroll apps — exactly what §5 forbids.

**Malik:** Root: cold start. A church network is worth nothing until churches join, and churches won't join while it's worth nothing. The Bible core is the only thing valuable on day one. Second-order: if the network features are prominent before the network exists, every new user sees empty rooms.

**Karim (Revision 5):**
- Tabs: **Bible · Ask · Library/Audio · My Church · More.**
- Bible, Ask, Library and Audio **never require login**.
- My Church shows "Find your church / Request your church" until the user joins one.
- Videos and photos live *inside* My Church and a church's page, not as a global tab, until there are enough churches for discovery to make sense.

**Bob:** Okay. That one I'd keep.

**Vera:** He said "keep". Record that the Customer has been partially satisfied, once.

---

## SECTION 6 — Gemini and trusted pastor explanations (Task1 §6)

**Karim (Draft 1):** Replace OpenAI with Gemini, reuse the retrieval over the st-takla Arabic commentaries and the Malaty English texts, and keep the citation check.

**Vera:** **Fatal flaw:** the current helper has built-in direct answers, an audit set, a citation checker and a second pass on unseen questions. Change the model and every passing test is void. You'd trade proven quality for one billing account.

**Malik:** And the deeper root: **who is speaking when the app answers?**
- The corpus is Coptic Orthodox plus the Church Fathers (Schaff).
- §1 targets "different denominations".
- A Baptist and a Copt asking about the Eucharist can't be given one unlabelled answer truthfully.

Second-order: unlabelled AI text gets heard as the app's own doctrine. The first church to notice calls it deceptive.

**Bob:** I want the answer short. Not five priests fighting in my phone.

**Karim (Revision 6):**
- A **provider switch** sits behind an interface. Gemini (Flash-class first) and OpenAI both run the existing audit set; Gemini is adopted only if its pass rate is ≥ the current baseline on the same questions.
- Answers are **two sentences plus citations**, attributed by name ("According to Fr. Tadros Malaty…").
- Deeper tradition sections sit behind "More from…".
- The Ask screen states the corpus honestly: "Answers draw on the Bible, the Church Fathers, and Coptic Orthodox commentary."

**Vera:** What does a user with no church see? Coptic by default is a choice nobody made.

**Malik:** Default lens = **Scripture + Church Fathers**. Coptic commentary appears as a labelled section. Users can pin a tradition, and church members inherit their church's lens.

**Vera:** "Church Fathers" isn't neutral to a Baptist.

**Malik:** Correct. No label can make it neutral. Only honesty helps. Other traditions are listed as "not yet covered" instead of being faked. Some users leave; the rest trust it.

**Vera:** ...I can't break honesty. Not accepted, only parked: I want the lens policy written into the spec as a deliberate choice, not a default someone forgot to set.

**Karim (Revision 6b):** New sources enter the global corpus **only by the owner**, with a recorded license or permission status. A church may add a **church-private** source — its own pastor's teachings — used only for its members and always labelled with that pastor's name, never as "the Bible says".

---

## SECTION 7 — Authentication (Task1 §7)

**Karim (Draft 1):** Firebase Auth with email-link, Google and Apple sign-in. Apple is mandatory on iOS when Google is offered.

**Bob:** **Fatal flaw:** the email link opens on my laptop, but the app is on my phone. Now the laptop is logged in and the phone is staring at me.

**Vera:** And a pastor broadcasting to 5,000 people is protected by one magic link? Also: account deletion — Apple requires in-app deletion for apps with account creation.

**Malik:** Root: an account's value depends on its role, so the protection should depend on the role too. Second-order: MFA recovery becomes the new attack surface. Whoever can talk the owner into "reset my 2FA" owns a church.

**Karim (Revision 7):**
- Members: Google, Apple, or email+password with verification and reset. The email link is optional, not the default.
- **Pastor, teacher-admin and owner roles require TOTP MFA** (Identity Platform). No SMS — it costs per message and is a toll-fraud target.
- MFA recovery goes through the **same out-of-band verification as onboarding**.
- In-app account deletion that deletes the user's data while keeping church records anonymised (posts become "former member").
- Abuse protection: App Check on mobile; rate limits per IP and device at the origin.
- Minimum data: name, email and church only.

**Vera:** Identity Platform MFA can move you off the free tier.

**Karim:** The MFA requirement applies to roughly 1,000 pastors plus about 15,000 teachers at most. The pricing is checked in Phase 0 against current published rates; if MFA moves the auth bill, that's a line in §26, not a surprise.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 8 — Multi-church platform (Task1 §8)

**Karim (Draft 1):** One Firebase project. `churches/{churchId}` with subcollections `members`, `posts`, `comments`, `invitations`, `videos`.

**Vera:** **Fatal flaw:** where do roles live? If they're on the user document, "users can update their own profile" — the first rule everybody writes — lets a member promote themselves to pastor.

**Bob:** I go to two churches — mine and my wife's. Does the app make me pick? Because I'll pick wrong and her priest sees my posts.

**Malik:** Root: **no role ever lives in a document the user can write.** Custom claims hold about 1,000 bytes at most, so they can't hold 40 memberships. Second-order: if Security Rules read membership with `get()`, every rule check is a billed read on every feed scroll.

**Karim (Revision 8):**
- Custom claims carry **platform role only** (owner, staff).
- `memberships/{churchId}_{uid}` documents are **written only by the backend** and hold role, status and joinedAt.
- Rules check that membership doc for church reads and writes.
- Multi-church is supported, and posts always carry a single `churchId`. Bob posts *into* one church explicitly, with the church name shown on the composer.

**Vera:** The cost of `get()` on every read?

**Karim:** One `get()` per query is evaluated once per query, not once per document returned. Feeds are paginated at 20 items, so it's one extra read per page.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 9 — Owner administration and church approval (Task1 §9)

**Karim (Draft 1):** An owner console to approve pastors, suspend or restore churches, revoke invitations, review reports and security events, and manage settings.

**Vera:** **Fatal flaw:** it's a web page with god-mode powers. One XSS or one stolen session, and every church is suspended at once.

**Malik:** Root: owner power should be powerful but **slow and logged**. Second-order: the owner will one day act while tired or angry. Destructive actions need a confirmation and a delay.

**Karim (Revision 9):**
- Owner actions go only through backend endpoints that require a claim **plus a recent MFA**.
- Every action is written to an append-only `auditEvents` collection.
- "Suspend church" is reversible and **never deletes**. Hard deletion of a church isn't in the console at all; it's a documented, two-step script.
- The console has a strict CSP and lives on its own subdomain.

**Bob:** Can I accidentally become the owner?

**Karim:** No, Bob. Only a server holding the owner's credentials can set that claim, and no client code path exists for it.

---

## SECTION 10 — Invitation-only pastor registration (Task1 §10)

**Karim (Draft 1), following the brief:**
- The owner approves 2–4 seed pastors.
- Each pastor invites pastors they know by a unique link.
- The invitee signs in, redeems the link, and a church is created.

**Vera:** **Fatal flaw:** a link proves only that someone opened an email. Links get forwarded, so the "intended recipient" is whoever clicks first. And a chain of trust means one bad pastor invites ten fake ones, and each of those invites ten more. The chain grows exponentially, and so does any abuse that gets into it.

**Bob:** My priest is 70. He'll forward the link to the WhatsApp group "so everyone can join."

**Malik:** Bob just described the most likely real failure. Roots:
- An invitation must be **bound to an identity**, not just to possession of a link.
- Trust must be **attributable along the chain**, so revoking a bad pastor shows exactly what they spawned.

Second-order: pastors get reassigned, churches split, and a five-year-old "verified" account ends up controlled by a successor or a stranger.

**Karim (Revision 10):**
- An invite is created **for a specific email**. Redemption requires signing in with **that verified email**; anyone else gets "this invitation belongs to someone else."
- Tokens are single-use: random 128-bit, **only the hash is stored**. Redemption runs in a Firestore transaction that checks unused + unexpired + unrevoked + email match. Expiry is 7 days.
- Every church record stores `invitedBy`. A **"revoke branch"** tool suspends a pastor and flags (not suspends) everything they invited, for owner review.
- **Rate limits:** a pastor may have at most 3 open pastor invites, at most 5 per month, configurable by the owner. The seed count is configurable (§10 asks for this).
- Verified status **expires after 24 months**. Thirty days before expiry the pastor reconfirms with MFA, and the inviting pastor or owner gets a one-click renew. Lapsed churches become read-only, never deleted.
- The owner gets a weekly digest of new churches grouped by inviter.

**Vera:** How long does owner review take at 1,000 churches?

**Karim:** Growing to 1,000 over about 3 years is roughly 1 church a day. Because pastors vouch for each other, the owner only *reviews the digest*, not every church. Renewals add about 0.5 a day. That's around 10–15 minutes a day at peak.

**Vera:** And when a vouching pastor's account is compromised?

**Malik:** The rate limit caps the damage at 5 a month, the inviter field traces it, and branch revocation cleans it up. That's damage contained, not prevented. Prevention would need the owner to phone every church, and §10 explicitly chose the trust chain over that.

**Vera:** I accept a bounded risk the owner chose deliberately over an unbounded one nobody chose. Parked, not accepted.

**Bob:** And my priest's WhatsApp forward?

**Karim:** Everyone in the group clicks it and sees "this invitation belongs to someone else", Bob. Members join differently — next section.

---

## SECTION 11 — Pastors, teachers, members (Task1 §11)

**Karim (Draft 1):** Roles: owner > pastor > teacher > member > visitor. The pastor appoints teachers (10–20, no hard cap). Members join by tapping "Join" on a church.

**Vera:** **Fatal flaw:** "Join" with no approval means anyone joins any church and reads its private announcements: youth retreat times, a parishioner's illness. And can a pastor appoint a teacher *in another church*?

**Malik:** Root: membership is a **church's** decision, not the user's. Second-order: a church with open joining becomes a target directory for predators. Children's events are listed right there.

**Karim (Revision 11):**
- Each church sets `joinPolicy`: *open* (public churches; members see only public posts until approved), *approval* (the default — the pastor or a delegated teacher approves), or *code* (a rotating join code shown in church).
- Content visibility per post: `public` / `members` / `teachers`.
- A pastor can only act on `memberships` where `churchId == theirs`. This is enforced in the backend *and* the rules, and tested.
- Teacher appointment is a backend action. A teacher can't appoint teachers; publishing rights are per role.

**Bob:** A join code read out at the end of Mass. That I understand.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 12 — Church feeds and discovery (Task1 §12)

**Karim (Draft 1):** Fan-out on write. Each post copies into `feeds/{uid}/items` for every member, so feed rules are a simple uid match.

**Vera:** **Fatal flaw:** a church with 5,000 members posting daily means 5,000 writes per post, across 1,000 churches. And when someone leaves, their feed copies of private posts stay behind until you purge them.

**Malik:** Root: most users belong to **one** church. Design for one and tolerate a few. Second-order of fan-out: purge bugs become privacy leaks.

**Karim (Revision 12):**
- **Fan-out on read**: one query per membership, `posts where churchId == X and visibility in [allowed] orderBy createdAt limit 20`, merged on the client.
- My Church is the default; other churches appear only under **Discover**, which shows public profiles and public posts only, searched by name and city.
- No global mixed feed (§12 forbids it).

**Vera:** The `in` operator and the rules?

**Karim:** The rules check `resource.data.churchId` against the membership and the visibility against the role. Queries that don't constrain both are rejected by the rules, and there are tests proving it.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 13 — YouTube livestreaming (Task1 §13)

**Karim (Draft 1):** Churches connect YouTube via OAuth, and we list their live broadcasts through the Data API and embed them.

**Vera:** **Fatal flaw:** OAuth with YouTube scopes on a public app means Google's verification process, possibly a security assessment for sensitive scopes, plus storing refresh tokens for a thousand channels. That's a thousand credentials to protect, for an embed.

**Malik:** Root: to *watch* a stream you need only a video ID or a channel's live URL. Second-order: storing a thousand OAuth tokens makes us a high-value breach target for no viewing benefit.

**Karim (Revision 13):**
- **No OAuth.**
- The pastor pastes their channel URL. The owner/verification step confirms the channel belongs to the church: the church's website links to it, or the channel's About text includes a verification code we issue.
- We store `youtubeChannelId` only.
- Live status comes from a cheap API call — `search.list` costs 100 units, `videos.list` costs 1 — so we use the channel's uploads playlist and `videos.list` for live detection, cached for minutes. Or the pastor taps "We're live" with a video ID.
- Playback uses the official IFrame embed, which works inside the app.

**Vera:** Polling 1,000 channels every few minutes?

**Karim:** Only channels with a scheduled service window, or after the pastor taps "going live". Otherwise nothing is polled.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 14 — YouTube costs, quotas, monetization (Task1 §14)

**Vera:** §14 says verify real costs; don't trust memory. Your numbers so far come from memory.

**Karim:** Correct. Working figures, **to be re-verified against current Google docs in Phase 0**, not used as fact:
- Data API default quota is 10,000 units a day.
- `videos.insert` costs about 1,600 units, so ≈6 uploads a day for the entire platform without a quota extension (which requires an audit).
- `videos.list` costs 1 unit.
- Embedded playback costs no quota.
- Monetization belongs to the channel owner under YouTube's own Partner Program rules. Our app doesn't receive YouTube ad revenue from embeds, and our own ads must not be overlaid on the player.

**Bob:** So YouTube is free?

**Malik:** **Viewing** is free to us. **Uploading through us** is effectively impossible at scale. Second-order: any feature that depends on uploading through our API project dies on day two.

**Karim (Revision 14):** All video enters as **links or IDs** to videos the church already uploaded with YouTube's own apps. No upload via our API.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 15 — User videos, shorts, reels (Task1 §15)

**Karim (Draft 1):** Members upload reels as YouTube Shorts through our app.

**Vera:** **Fatal flaw**, twice:
1. The quota arithmetic from §14 allows six uploads a day.
2. The video sits on the member's own public channel, outside our moderation, yet shows inside our feed with a church badge.

We'd outsource the hosting but keep the liability.

**Bob:** My nephew wants to post dancing at the picnic. Now?

**Malik:** Root: church-produced video and member-produced video are different businesses. Member video means minors, CSAM reporting duties, and app-store UGC rules — report, block, filter — from day one. Second-order: the first reported video of a minor arrives at 2 a.m., and the owner is the whole moderation team.

**Karim (Revision 15):**
- **Pastors and authorized teachers** may post video **references** (YouTube links/IDs, Shorts included) to their church.
- **Members** may *share* a church's video, and may suggest a video link that a teacher approves before it appears.
- No member video bytes ever touch our storage.
- Every video card supports report and hide, and an unavailable or removed video shows a graceful placeholder (§28).

**Bob:** So my nephew sends it to the youth teacher, who posts it.

**Malik:** And an accountable adult who knows the family decides — the right person for a picnic video of minors.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 16 — Photos (Task1 §16)

**Karim (Draft 1):**
- Image files go to Firebase Storage; Firestore holds metadata: id, uploaderId, churchId, path, caption, date, visibility.
- A Cloud Function resizes uploads.

**Vera:** **Fatal flaw:** Storage rules can't see Firestore visibility cheaply. If the Storage path is public-readable, a "members-only" photo is one leaked URL from public. And the resize function writes into the bucket it listens to — that's the loop that bills $5 a minute.

**Malik:** Root: the image file and its permission metadata live in two systems, so the access check has to cover both. Second-order: photos carry EXIF GPS data, so a photo of a child at home reveals where the child lives.

**Karim (Revision 16):**
- Uploads go to `uploads/{uid}/…` (writable only by the owner, max 10 MB, image MIME types only).
- The function **strips EXIF**, resizes to ≤1600px WebP plus a thumbnail, runs **SafeSearch**, and writes to a *different* prefix `churches/{churchId}/photos/…`. It never triggers on its own output (prefix guard plus a test).
- Storage rules for `churches/{churchId}/…` check membership via `firestore.get()` (supported in Storage rules). Public photos get a separate public prefix.
- Flagged images are held for human review before publishing.
- Lifecycle rule: delete abandoned `uploads/` after 1 day.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 17 — Posts, comments, likes, reactions, sharing (Task1 §17)

**Karim (Draft 1):**
- Posts have text, photo, video reference, livestream reference, Bible passage, announcement.
- Reactions are docs per user.
- Comments with one level of replies.
- Like counts kept as a counter on the post.

**Vera:** **Fatal flaw:** a single counter field on a popular post means contended writes, and if the client increments it, anyone sets likes to a million. Comments open to the world on church posts means spam and harassment.

**Bob:** Can I like my own post 50 times? Asking for my ego.

**Malik:** Root: counts are **derived** data, never data a user enters. Second-order: comment threads between adults and minors are a safeguarding surface (see §21).

**Karim (Revision 17):**
- Reactions live at `posts/{id}/reactions/{uid}` — one per user, enforced by the doc ID.
- Counts are maintained by a trigger with a distributed counter if needed. Clients can't write counts.
- Comments are members-only by default (the church can open them); one reply level; rate-limited; link-posting restricted for new accounts.
- **Sharing** produces a deep link that respects visibility: a members-only post's link shows "join this church to view".
- Saved posts live in `users/{uid}/saved` and are private.

**Bob:** So no 50 likes.

**Karim:** One, Bob.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 18 — Stories (Task1 §18)

**Karim (Draft 1):** Stories from pastors and teachers expire after 24 hours using a Firestore TTL policy.

**Vera:** **Fatal flaw:** TTL deletes the document within roughly a day *after* expiry, not on the second, and it doesn't touch the Storage file. The story is "gone" from the app while the photo remains reachable by URL, and is billed forever.

**Malik:** Root: three clocks — display, document deletion, file deletion — must agree, or privacy is decided by whichever one runs last. Second-order: people post more candidly in content they believe disappears, so a failure to delete hurts more there than anywhere else.

**Karim (Revision 18):**
- The client hides any story where `expiresAt < now`, and the rules also deny reads after `expiresAt`. Display is therefore exact, whenever TTL runs.
- TTL removes the doc.
- An hourly scheduled job deletes the Storage objects of expired stories.
- Stories are **authored only by pastors and teachers**, with images only or YouTube Shorts references. No member stories in the first release (§18: "not unnecessarily complicated").
- The feature ships only after §21 moderation has been live for a defined period. The owner sets the period; the room proposes 3 months.

**Vera:** Not accepted yet. I do note it's sequenced *behind* moderation instead of being sold as "deferred".

---

## SECTION 19 — Navigation and feed design (Task1 §19)

**Karim (Draft 1):** Ten areas: Bible, Ask, My Church, Discover, Livestreams, Videos/Reels, Photos/Posts, Saved, Notifications, Profile, plus Admin.

**Bob:** **Fatal flaw:** ten buttons. I'll press the wrong one, every time, forever.

**Vera:** And §19 explicitly says don't put ten buttons on one screen.

**Malik:** Root: navigation should follow how often people use each area. Bible and Ask get used daily, My Church weekly, administration rarely. Second-order: every top-level tab you add takes attention away from the Bible.

**Karim (Revision 19):**
- **Five tabs:** Bible · Ask · My Church · Library (audio, dictionary, books) · Me.
- **My Church** has sub-tabs: Feed · Live & Videos · Photos · About. A red "LIVE" badge appears on the tab during a service.
- **Me:** profile, saved, notifications, settings, and Church Admin (visible only with a role).
- **Discover Churches** sits inside My Church's empty state and its header search.
- The existing branding and screens are kept; new areas are added into this structure.

**Bob:** Five. I can count to five.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 20 — Firestore schema (Task1 §20)

**Karim (Draft 1, top-level collections):**
- `users`, `churches`, `memberships`, `invitations`, `posts` (with `churchId`), `comments` (sub of post), `reactions` (sub of post), `photos` (metadata), `videoRefs`, `livestreams`, `stories`, `notifications` (sub of user), `reports`, `moderationActions`, `auditEvents`, `aiQuestions`.

**Vera:** **Fatal flaw:** `aiQuestions` stored per question. Someone asks about their divorce or their sin. Now it's in your database, discoverable, subpoenable, and leakable.

**Bob:** You SAVE what I ask the Bible robot?!

**Malik:** Root: store only what has a purpose. Second-order: a "global answer cache" built from users' questions leaks one person's private question to everyone who asks something similar.

**Karim (Revision 20):**
- **No raw AI questions are stored** by default.
- Aggregate counters only (per day, per model, tokens, cache hit rate).
- A user may opt in to history, stored at `users/{uid}/aiHistory` (owner-only, deletable).
- The cache key is **passage-based or canonical**: answers keyed on a verse reference or a curated question list ("Who wrote Hebrews?"). Free-text personal questions are never cached.
- Merged structure: `photos` and `videoRefs` become **attachments on `posts`** to avoid duplicate collections (§20: no redundant collections). `livestreams` stays its own collection because it has status.
- Every document carries `churchId` where it applies, plus `createdAt`, `createdBy` and `status`.
- The schema doc includes indexes, expected read/write counts per screen, and a migration note for the data that already exists.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 21 — Security Rules (Task1 §21)

**Karim (Draft 1):** Rules for every collection, plus emulator tests.

**Vera:** **Fatal flaw:** "rules plus tests" usually means tests of what's *allowed*. §21 lists what must be *denied*:
- self-promotion to pastor
- self-approval as teacher
- unauthorized church creation
- someone else's invite
- a reused invite
- an expired invite
- changing another church's settings

And Firebase ID tokens live up to an hour, so a banned pastor keeps writing for 59 minutes.

**Malik:** Root: rules are a whitelist, and every whitelist needs adversarial tests. Second-order: the hour right after a ban is exactly when the banned person does the most damage.

**Karim (Revision 21):**
- **Default deny.**
- Every §21 forbidden action gets an explicit deny-test in the emulator, run in CI. The build fails if a deny-test fails or a rule has no deny-test.
- Writes on church data check `membership.status == 'active'` (server-written), so a ban takes effect on the very next write regardless of the token.
- The ban flow also revokes refresh tokens.
- Role, invitation, church-creation and moderation operations exist **only** as backend endpoints; the rules deny those writes from clients entirely.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 22 — Security, privacy, moderation (Task1 §22)

**Karim (Draft 1):**
- Report buttons everywhere.
- Church admins moderate their own church.
- The owner handles escalations.

**Vera:** **Fatal flaw:** if a report *about* a pastor goes to that pastor, the reporter gets punished. And 1,000 churches with 1,000 different standards makes the platform look arbitrary.

**Bob:** Someone's gonna report my casserole photo as "illegal".

**Malik:** Root: two tiers that never merge.
- **Church norms** — off-topic, rude — are handled by church admins.
- **Platform law** — CSAM, threats, minors, impersonation, fraud — is handled only by the platform.

Second-order: false-report abuse (Bob's casserole) burns the owner's sleep, and real reports get lost in the noise.

**Karim (Revision 22):**
- Report categories route by tier. Any report about someone holding a church role goes to the platform.
- **Paging the owner** happens only for illegal or minor categories, after either 2 independent reports or a SafeSearch agreement. Auto-hide happens instantly on the first credible report.
- Reporters who abuse a category get rate-limited.
- Moderation actions are hide / remove / restore, each with a reason, logged in `moderationActions`. Removal is soft for 30 days, except confirmed CSAM, which is preserved and reported per legal duty — the procedure to be confirmed by counsel.
- **Minors:** minimum age 13 (under-13s use only the anonymous Bible core). Ages 13–17: comments only within their own church, not searchable, can't be tagged. **No direct messaging in the first release, and adult↔minor private messaging permanently out of scope.**
- Impersonation is covered by the verified church badge and the reserved-name list.
- Links are checked against Safe Browsing. New accounts have a link delay.
- Church data-processing terms are accepted at verification. They need counsel and **block launch, not development**.

**Vera:** Self-declared age is a fig leaf.

**Malik:** It is the industry baseline. What you can defend is acting the moment you learn someone's real age: a "this user is a minor" report immediately applies the restricted profile.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 23 — Notifications (Task1 §23)

**Karim (Draft 1):** FCM topics per church for new posts, livestreams and announcements, plus reply notifications.

**Vera:** **Fatal flaw:** clients choose their own topic subscriptions. Anyone subscribes to any church's topic and gets private announcement titles: "Youth retreat leaves 6 a.m. from the parish lot."

**Bob:** I'll turn them all off in a day anyway.

**Malik:** That's the real constraint. Over-notify and people disable OS permission, and then you lose the one alert that matters: "We're live." Second-order: notification records stored for every like explode write costs (§23: no unlimited records).

**Karim (Revision 23):**
- Topics are used **only for public broadcasts** ("St. Mark's is live").
- Members-only notifications are sent by the backend per device token after a membership check.
- Notification text never contains a location, a time, or minors' details — only "New post in St. Mark's".
- Defaults **on**: live started, replies to me, my invitations. Everything else is opt-in.
- Reactions are **aggregated** ("12 people reacted") into one doc per post per day.
- A dedupe key per (user, event) stops duplicates.
- Notification docs older than 30 days are removed by TTL.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 24 — Existing Bible features: verse images, QR, audio (Task1 §24)

**Karim (Draft 1):** Keep verse sharing as images, improve the templates, keep the QR download prompts, keep the audio library.

**Vera:** **Fatal flaw:** "keep" without a test means "keep until someone breaks it in Phase 2". And the audio library links to third-party sources, so you inherit their licensing and availability.

**Malik:** Root: what the app already has is its moat — Arabic and English, Coptic commentaries, men-only recordings in six other languages, the dictionary, the library. Second-order: a regression in the reader during the church rollout loses the users the church features depend on.

**Karim (Revision 24):**
- A **smoke test suite** before any Phase 2 code: open a passage in each language, play audio, render a verse image, scan the QR target, run a dictionary lookup, open a library book, ask the helper a canonical question.
- It runs on web and Expo on every release.
- Verse-image improvements: chosen verses, reference, translation name and attribution, with the existing QR/branding as an optional footer. Rendering happens on the device, so no server cost.
- Audio: each source's license or permission status recorded in the data inventory. Broken links reported in the owner console.

**Bob:** Will my verse pictures still look the same?

**Karim:** Same by default, Bob. New styles are optional.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 25 — Gemini cost control (Task1 §25)

**Karim (Draft 1):**
- Flash-class model.
- Top-k retrieval of 4 passages, no conversation history.
- Canonical cache.
- Per-user daily limit.

**Vera:** **Fatal flaw:** the Bible core is anonymous (§5), so "per-user" limits don't exist for most callers. One script burns the budget in an hour.

**Malik:** Root: anonymous plus AI means an open wallet. Second-order: a hard cap means the AI goes dark exactly when a sermon sends 500 new people to it.

**Bob:** Just make it say "the robot is praying, try later".

**Karim (Revision 25):**
- Limits per device (App Check on mobile) and per IP at the origin; signed-in users get a higher allowance.
- Retrieval sends at most about 2–3k tokens of source text. History is limited to the last turn only.
- **Retrieval results are cached by passage**, and identical canonical questions are cached.
- A daily spend ceiling set by the owner. Past it, the app serves cached and canonical answers plus the commentary text itself — retrieval only, no generation — with honest copy: "Live answers are resting for today; here is what the commentaries say."
- The AI request queue shows a waiting state (see §26 on the instance cap).

**Vera:** Bob's copy almost made it in.

**Bob:** Mine was better.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 26 — Scale: 1,000 churches / 100,000 users (Task1 §26)

**Karim (Draft 1):** Cloud Run max 2 instances (CLAUDE.md), with concurrency 80.

**Vera:** **Fatal flaw:** AI streaming responses hold connections for 10–20 seconds. Two instances at 80 concurrency is 160 streams. On a Sunday morning, 500 people open it within a minute. They queue, time out, and the reviews say "broken". The owner's cost rule conflicts with the owner's scale target.

**Malik:** Root: it's a deliberate tradeoff between protecting against a runaway bill and protecting against a crowd. The owner chose bill protection in CLAUDE.md. Second-order: silently raising the cap would protect the user experience but break the owner's explicit rule.

**Karim (Revision 26):**
- The cap **stays at 2**.
- Concurrency raised to the platform maximum for the I/O-bound AI service (requests mostly wait on the model).
- The AI uses a queue: a request enqueues, and the client shows "Preparing your answer…" until it's ready.
- Firestore reads and writes go **directly from the client under Security Rules**, not through Cloud Run, so feeds don't compete with the AI for the two instances.
- A load test (500 users in 60 seconds) is an acceptance criterion.
- Raising the cap is an owner decision presented with its cost.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 27 — Full cost estimation (Task1 §27)

**Karim (Draft 1):** "Mostly free tier."

**Vera:** **Fatal flaw:** §27 literally says "do not tell me everything will be free."

**Bob:** Give me one number. A monthly number. I can't read a spreadsheet.

**Karim (Revision 27):** These are planning estimates. **Every price is re-verified against current published pricing in Phase 0** before the owner sees a final figure. Assumptions: 100k registered users, about 15k daily active, 1,000 churches.

| Area | Assumption | Working monthly estimate |
|---|---|---|
| A. Domain/hosting | Cloudflare registrar (~$10/yr), Pages free tier; Render as found in the audit | ~$1 + Render's actual plan |
| B. Auth | Email/social free tier; TOTP MFA for ~16k role holders | $0 to low tens of dollars — verify Identity Platform tiers |
| C. Firestore | ~150 reads/DAU/day → ~68M reads/mo; writes ~5M; ~10 GB | ~$20–40 |
| D. Storage/CDN | ~20k photos/mo @ 300 KB → 6 GB/mo growing; egress via CDN | ~$2–10 growing |
| E. Image safety | SafeSearch ~20k images/mo | ~$30 |
| F. AI | ~6k questions/day, 40% cached → ~3.6k calls/day at ~3k in / 500 out tokens, Flash-class | ~$10–40 |
| G. Cloud Run | Request-billed, max 2 | ~$0–15 |
| H. Functions/scheduler | Triggers and jobs | ~$0–10 |
| I. Backups | Daily exports, 30-day retention | ~$2–5 |
| J. YouTube | Embeds; light API use | $0 |
| K. Notifications | FCM | $0 |
| **Planning range** | | **~$70–170/month at full target scale; near $0–10 idle today** |

Each line also gets a "what makes this explode" note (C: unpaginated queries; F: a scripted client; D: originals served instead of thumbnails; E: re-scanning images).

**Bob:** So at the dream size, maybe $100-something a month. And today, close to nothing.

**Vera:** "Close to nothing" except the $4–5 day you still haven't explained.

**Karim:** Which is why Phase 0 identifies it per SKU before any line here is called final.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 28 — Backup and recovery (Task1 §28)

**Karim (Draft 1):** Firestore PITR plus daily exports.

**Vera:** **Fatal flaw:** PITR costs money for a database that holds nothing yet. And you've forgotten the corpus. If an AI citation says "Malaty, John 3, para 4" and you rebuild with different paragraphing, every stored citation now points to the wrong text.

**Malik:** Root: back up what *can't be rebuilt*, and make what *can* be rebuilt reproducible. Second-order: an answer that's right today becomes "misquoting the Fathers" tomorrow, with no code change at all.

**Karim (Revision 28):**
- **Corpus:** versioned snapshots in a Cloud Storage bucket with object versioning. Citations use **stable passage IDs** (content-derived), not positions.
- **Firestore:** scheduled daily export to a bucket in a different region, 30-day lifecycle. PITR is enabled **only from Phase 2**, once real user data exists.
- **Photos:** bucket object versioning with a 30-day noncurrent-version lifecycle (covers accidental deletes without doubling storage forever).
- **Config:** env var *names* and DNS records documented in the repo. Secrets live in the provider's secret manager, never in git.
- **Restore drill:** one timed restore to a scratch project before launch, then quarterly.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 29 — Performance and mobile (Task1 §29)

**Karim (Draft 1):** Pagination, lazy images, skeleton loaders.

**Bob:** **Fatal flaw:** my church basement has one bar. Your skeleton loaders will skeleton forever.

**Malik:** Root: the basement is the real test environment, not office Wi-Fi. Second-order: Firestore offline persistence keeps a left church's private posts readable on the device.

**Karim (Revision 29):**
- The Bible, audio index and dictionary keep working **offline** (largely local today; verified in the smoke test).
- Church feeds use Firestore offline cache; on leave or ban the client clears that church's cache (best effort — a device is never fully ours).
- Images: thumbnails in lists, full size on tap.
- No feed loads on app open — only the current screen.
- Unavailable streams or videos show a clear placeholder.
- Accessibility: dynamic type, screen-reader labels, RTL correctness for Arabic.
- Budgets: first meaningful paint < 2.5s on a mid-range phone on 3G, measured.

**Vera:** "Best effort" is honest. I prefer honest to wrong. Still under watch.

---

## SECTION 30 — Administration and monitoring (Task1 §30)

**Karim (Draft 1):** An owner dashboard with every metric §30 lists, and a pastor dashboard for their church.

**Vera:** **Fatal flaw:** dashboards nobody looks at catch nothing, and "relevant user activity" shown to the owner is exactly the personal data §30 says not to display.

**Malik:** Root: monitoring is about *alerts*; dashboards are for *investigating* once alerted. Second-order: a dashboard that shows individuals' activity is a surveillance tool waiting for a leak.

**Karim (Revision 30):**
- The **owner dashboard** shows aggregates only: churches, pastors, users, pending requests, invitation activity, open reports by age, suspended items, errors, AI calls and spend today, Firestore and Storage usage, estimated month-to-date cost from the billing export.
- Individual records are visible only when opening a specific report or audit case, and that access is itself logged.
- **Three things page the owner**:
  1. Spend crosses the daily threshold.
  2. An illegal or minor report.
  3. Error rate above baseline for 10 minutes, or a write-rate spike (loop detector).
- The **pastor dashboard** shows their church only: profile, teachers, pending members, posts, reports within church norms, livestream links, verification expiry date.

**Bob:** My phone buzzes for a casserole?

**Karim:** No, Bob. Only for item 2, after two reports or the classifier agreeing.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 31 — Testing and QA (Task1 §31)

**Karim (Draft 1):** Unit tests and the emulator rules suite.

**Vera:** **Fatal flaw:** §31 names "simultaneous redemption attempts". Unit tests don't catch races, and nobody here has written a concurrency test.

**Malik:** Root: the risky moments are the state changes — invite redeemed, role granted, ban applied. Second-order: two people redeeming one invite at the same millisecond produces two pastors of one church, and nobody finds out until the two of them argue in public.

**Karim (Revision 31) — the full suite:**
- **Auth:** sign-up, login, logout, verification, reset, deletion, MFA on role elevation.
- **Church:** create via invite only, approve, update, suspend and restore, read-only on lapse.
- **Invitation:** valid, expired, revoked, used, wrong email, **20 parallel redemptions → exactly one succeeds** (emulator).
- **Roles:** teacher appoint and remove, self-promotion denied, cross-church denied.
- **Multi-church:** member of A can't read B's members-only posts; ex-member denied; banned user's next write denied.
- **Content:** visibility per post; reaction uniqueness; counts not client-writable; story hidden after expiry.
- **Storage:** EXIF stripped; private photo URL denied to non-members; resize function doesn't loop.
- **AI:** audit set pass rate ≥ baseline; every answer has a valid stable citation; seeded private questions never appear in the cache.
- **Notifications:** no notification for content the recipient can't access; dedupe works.
- **Regression:** the §24 smoke suite on web and Expo.
- **Load:** 500 users in 60 seconds degrades into the queue state with no errors.
- **Restore:** timed restore drill.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 32 — Implementation order (Task1 §32)

**Karim (Draft 1):** Audit → Auth → Churches → Feed → Video → Stories → Notifications.

**Vera:** **Fatal flaw:** livestreams sit after the feed. Livestream embeds are the cheapest, safest, most-wanted church feature — church-produced, no member content to moderate. You've put the feature pastors want first behind the feature that carries the most risk.

**Malik:** And there's a network effect. Churches arrive for the livestream, so the network forms *before* member content exists, and the moderation load arrives only once church admins are there to share it.

**Bob:** First church thing I see is my priest live? That I'd actually open.

**Karim (Revision 32):**
1. **Phase 0 — See.** Branch and baseline tag, read-only audit, data inventory, budgets and billing attribution, $4–5 source identified, smoke suite written. No feature code.
2. **Phase 1 — Core.** Anonymous Bible and AI hardened: stable passage IDs, provider switch with the audit set, canonical cache, per-device limits, degraded mode.
3. **Phase 2 — Identity & churches.** Auth with role MFA, invitation chain, memberships, rules with deny-tests, owner and pastor consoles, church terms (counsel).
4. **Phase 3 — Livestreams & videos.** Verified channel IDs, live detection, embeds, video references by pastors and teachers.
5. **Phase 4 — Church life.** Posts, photos with the safety pipeline, comments and reactions, two-tier moderation, notifications.
6. **Phase 5 — Stories**, after the moderation period. Member video stays limited to referrals approved by teachers.

Each phase merges to main only when its tests pass, and each release can be reverted with one documented step.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

---

## SECTION 33 — Development rules (Task1 §33)

**Karim:** The rules adopted as-is, plus enforcement:
- Preserve existing features — enforced by the smoke suite.
- Inspect before changing — Phase 0 comes first.
- No fabricated progress — every status line is labelled *done & tested* / *done, untested* / *not started*.
- No secrets in output — a secret scan runs in CI.
- No frontend authorization — rules plus backend.
- Don't mix churches — deny-tests.
- CLAUDE.md Cloud Run limits — checked in the deploy script, so a deploy refuses min > 0 or max > 2.

**Vera:** **Fatal flaw in the meta-rules:** an agent under pressure marks "tested" when it means "compiled".

**Malik:** Root: claims need evidence attached. Second-order: one false "tested" makes every later status report worthless.

**Karim (Revision 33):** Every "tested" claim links the test run output. No link means it's reported as untested.

**Vera:** Noted, not conceded. I come back to this when it is built and tested.

**Bob:** I don't understand any of these rules, but I like that someone gets in trouble for lying.

---

## SECTION 34 — Final acceptance (Task1 §34)

**Vera:** "Complete" for a platform is meaningless unless every item can be checked. Show me statements that pass or fail.

**Karim (Draft 1 of the criteria):**
1. **Preservation:** the smoke suite passes on web and Expo.
2. **Anonymous core:** reader, library and AI work without login; a scripted client is rate-limited.
3. **Isolation:** 100% of rules have deny-tests; all pass.
4. **AI integrity:** audit pass rate ≥ baseline; every answer cites a valid stable passage; no private question is cached.
5. **Verification:** no verified church without an evidence or inviter record and an expiry.
6. **Safety:** report, block and hide on every UGC surface; minor/illegal reports page the owner; under-13 sign-up blocked; no adult↔minor DMs.
7. **Cost:** budgets live; idle-day spend under the owner's target; the $4–5 source documented.
8. **Recovery:** a timed restore performed.
9. **Rollback:** a documented one-step revert per release.
10. **Honesty:** the audit marks every external item *inspected* or *not accessible*; no secrets in any output.

**Vera:** **Fatal flaw:** no load criterion. You'd call it complete and then fall over on the first Sunday.

**Malik:** And no legal criterion. Shipping UGC to families without church terms and a CSAM procedure isn't "complete", it's exposed.

**Karim (Revision 34):**
11. **Load:** 500 users in 60 seconds stays within the 2-instance cap and degrades into the queue with no errors.
12. **Legal:** church terms, privacy policy, store UGC requirements and the CSAM procedure reviewed by counsel before public launch of Phases 2–5.

**Bob:** If any of these say "fail", does it ship?

**Karim:** No, Bob.

**Vera:** Then I have no fatal flaw left in §34. For tonight. Ask me again after Phase 0.

---

## SECTION 35 — First action (Task1 §35)

**Bob:** So what happens Monday? In words a human uses.

**Karim (Draft 1):** Monday we start the audit and begin authentication in parallel, to save time.

**Vera:** **Fatal flaw:** "in parallel" breaks inspect-before-change. You'd be designing login before you know what the audit finds about the helper, the proxy and the data.

**Bob:** Also, "Monday" for who? The owner? You? Me? I don't do Mondays.

**Karim (Revision 35a):** Then no parallel work. Monday is read-only. Tag the current version, open a separate branch, read the code and the data, and touch nothing that's live.

**Malik:** Read-only is necessary, but it doesn't settle anything. The audit can't see the billing console, the Render dashboard or the Cloudflare account unless the owner opens them. Second-order risk: if the audit report is mostly "not accessible", it gets ignored, and you're back to guessing with nicer formatting.

**Vera:** So the first action depends on the owner, and the owner wrote a document that says "start now". Which one wins: "start now" or "don't guess"?

**Karim (Revision 35b):** Both, by splitting it. Work on what we *can* see starts now. Everything we *can't* see is written down as a named question for the owner, not a guess.

**Vera:** That's still a list you plan to hand the owner. And you'll be tempted to pre-fill the answers with what this room argued about. We haven't earned that. Half our positions rest on numbers from §14 and §27 that nobody has verified.

**Malik:** She's right. If the room's positions go to the owner as "settled", the owner reads them as decisions. Second-order risk: the owner signs things he didn't actually choose, and the brief's rule that the owner controls the platform is quietly reversed.

**Karim:** Then the room's positions go to the owner as *arguments with their counter-arguments attached*, not as sign-off items.

**Bob:** So you're sending him homework. He wrote you 35 sections. He'll love that.

**Vera:** And who decides how long the audit can run before "start now" means start building? A week? A month? You have no number.

**Karim:** I don't, yet.

**Malik:** And there shouldn't be one until the audit shows how much of the existing system is undocumented.

**Vera:** Then Section 35 isn't done. Neither is §27, and neither is §14.

**Bob:** And if it makes me log in to read John 3:16, I'm deleting it.

**Karim:** Then the audit starts read-only —

**Vera:** — and I start reading it the moment it exists.

*[Recording continues.]*
