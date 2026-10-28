# Task1 — decisions from the deliberation

Each item says where it came from, its status, and what enforces it.

## Applied now (enforced in `firebase/firestore.rules`, tested in `firebase/test/rules-test.js`)
| # | Decision | Why |
|---|----------|-----|
| D1 | A post with photos goes **public only by the pastor**; teachers can post photos to members/teachers only | Main real-world harm is minors published to the open internet by well-meaning teachers |
| D2 | **Only the pastor hides comments** (teachers no longer can) | Public disagreement with clergy is pastoral, not a moderation item |
| D3 | `youtubeChannelId`, `status` and `verifiedUntil` are **not pastor-editable** | A hijacked or wrong channel embedded under a verified church name |

## Required before each later phase
| # | Decision | Phase |
|---|----------|-------|
| D4 | App opens to the Bible as today; Churches is a tab; sign-in appears only at an action (join, comment, react, report) | Sign-in |
| D5 | Google project **budget alert + kill switch** before any Cloud Function is deployed; every function `minInstances: 0`, `maxInstances: 2` (CLAUDE.md) | Backend |
| D6 | Church verification evidence: official domain email **or** a diocese contact vouching; channel ID checked at verification; `verifiedUntil` yearly | Owner console |
| D7 | Invitation link = sign-in + redemption in one tap; redemption bound to the invited email; single-use in a transaction | Invitations |
| D8 | Uploads: EXIF location stripped, SafeSearch before visible, attachment `pending` until checked; no photos in comments | Photos |
| D9 | Reaction counts read on open, not live-subscribed (read cost) | Feed |
| D10 | YouTube via the channel live-embed URL, no Data API polling (shared daily quota) | Livestream |
| D11 | AI never speaks as the church: answers privately, labelled, with the commentary source shown; a crisis-topic layer (Arabic + English) in front of the model routes to a human and a crisis line | AI |
| D12 | Gemini adopted only if it passes the Helper audit set **and** a doctrine review, not citation checks alone | AI |
| D13 | Pastor transfer by the owner (not delete-and-orphan); owner can suspend a membership instantly; a second owner account | Owner console |
| D14 | Supabase users: an explicit "import my old account" path, not email matching (Apple relay addresses differ) | Migration |

## Open — needs the owner
- Have real pastors asked for this? (decides how far the feed goes beyond a notice board)
- Number of Supabase users.
- Which host serves askholybible.com: Render or Cloudflare Pages.
- Source of the $4–5 Google charges.
- Pastor notifications: priests read WhatsApp, not app badges. No email/message vendor is chosen yet.
