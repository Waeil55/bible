# Task1 — decisions from the deliberation, and where each stands

Status as of 2026-10-28. "Built" means in the code and covered by tests; "live" means deployed. See
`docs/ARCHITECTURE.md` for the whole picture and `docs/OPERATIONS.md` for what deploying still needs.

| # | Decision | Status | Enforced by |
|---|----------|--------|-------------|
| D1 | A post with photos goes public only by the pastor; teachers' photos stay with members/teachers | Built, rules **live** | `firestore.rules` (publicPhotosAllowed), compose screen |
| D2 | Only the pastor hides comments; hiding is pastoral, not public | Built, rules **live** | rules, `moderate` |
| D3 | YouTube channel, church status and verification are not pastor-editable | Built, rules **live** | rules; `proposeChannel` → owner's `updateChurchAdmin` |
| D4 | The app opens to the Bible as before; *Church* is a tab; sign-in only when an action needs it | Built | app tabs, screens ask to sign in on join/comment/react/save/report |
| D5 | Budget alert + kill switch before functions go live; every function 0–2 instances | Built (`budgetGuard`, caps); the budget itself is created by the owner with Blaze (docs/COSTS.md §5) | functions, CLAUDE.md |
| D6 | Church verification by the owner; channel checked at approval; yearly re-verification | Built: owner approval of churches and channels, `verifiedUntil` one year. *Not built:* diocese verifiers (only the owner approves for now) | owner console |
| D7 | Invitation bound to the invited, confirmed email; single-use in a transaction; 24 h | Built (one-tap email-link sign-in left out: Firebase Dynamic Links is shutting down; the link opens the app and the reader signs in) | `redeemInvitation`, tests incl. 10 simultaneous redemptions |
| D8 | Photos: EXIF/GPS removed, SafeSearch before visible, no photos in comments | Built (SafeSearch switchable for cost) | `onUploadFinalized`, `addComment` (text only) |
| D9 | No live listeners on counts; feeds read on open, paginated | Built | `lib/church.ts` |
| D10 | YouTube through the free feed + quota-guarded API; embedded playback | Built | `syncYouTube`, video screen |
| D11 | AI never speaks as the church; crisis topics → people and crisis lines first | Built (helper and offline engine) | `lib/safety.js` |
| D12 | Gemini only after the audit set and a doctrine review | **Waiting**: needs a Gemini key on Render, then `npm run audit:helper` with `AI_PROVIDER=gemini` | `lib/providers.js` already supports it |
| D13 | Pastor transfer by the owner; instant suspension; a second owner possible | Built (`transferPastor`, ban, `OWNER_EMAILS` takes several addresses) | functions |
| D14 | Supabase users: explicit import | Not needed: Supabase was never configured in the app, so no accounts exist there | — |

## Settled since

- **Hosting:** askholybible.com is served by **Cloudflare Pages** (probed 2026-10-28: identical to
  askholybible.pages.dev). The Render static site is a leftover copy; the Render helper stays.
- **The $4–5 Google charges** do not come from askholybible (it had billing disabled). Check the other Firebase
  projects in Billing → Reports (docs/COSTS.md §1).

- **Sunday school classes and meetings** (2026-11-04): a class has a `kind`. A *class* (فصل مدارس الأحد) is its
  teacher's own students, who join with a 4–6 digit code (6 by default; the teacher may choose 4 or 5 for young
  children). A *meeting* (اجتماع) is open to every active member of the church, with no code and no join step, and its
  topics send no notices (the pastor announces when it matters). Codes are made and checked only by the backend
  (`newClassCode`, `joinClass`), unique within the church, readable only by the class's teacher and the pastor, and
  wrong tries are limited per person (`classCodeTries` 5 per 15 minutes, `classCodeTriesPerDay` 20; owner-tunable).
  Joining still requires active church membership, so a code never bypasses the pastor's approval of new members.
  Older classes (no kind) are classes; their teacher makes a code on the class page. The old open/approval choice is
  gone: nobody enrols from the app any more.
## Still open — needs the owner

- Upgrade askholybible to **Blaze** and create the budget (then deploy: docs/OPERATIONS.md §1).
- Have real pastors asked for this? (how far the feed should go beyond a notice board)
- Pastor notifications outside the app (WhatsApp/email): no vendor chosen; in-app notifications exist. Push
  notifications need a development build with FCM/APNs keys.
- A Gemini key, to run the audit set before switching (D12).
