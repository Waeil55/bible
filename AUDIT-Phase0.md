# Ask Holy Bible — Phase 0 Audit (Task1 §2)

Date: 2026-10-28 · Branch: `dev/task1-expansion` · Safe recovery point: git tag `pre-expansion-baseline` (the main branch at commit d0d7f061).

**What this audit covers:** the repository was read, and the live endpoints were probed from outside. No dashboards were opened, and no secrets were read or printed. Each item is marked:
- **[inspected]** — I checked it directly.
- **[probed]** — tested from outside only.
- **[not accessible]** — I can't see it without the owner.

---

## 1. What exists and works

| Area | Status | Evidence |
|---|---|---|
| Bible reader (Arabic/English and other languages), commentaries (st-takla, Malaty EN), dictionary, church library, Katameros, Agpeya, audio | Works | [inspected] `data/` (~700 MB, 25,581 files tracked in git; only `search-index.json` is rebuilt); [probed] askholybible.com and `/api/books` both return 200 in ~0.6 s |
| AI Helper (Bible questions, citations, citation check, built-in answers, audit set) | Works | [probed] `/health` reports `engine: openai, model: gpt-6-luna`. The first answer after an idle period took **~55 s** (cold start on Render's free plan, which sleeps when idle) |
| AI provider switch | **Already supports Gemini** | [inspected] `lib/providers.js` handles gemini / openai / anthropic / ollama / built-in through `AI_PROVIDER`. Switching to Gemini is a configuration change plus an audit run, not a rewrite |
| Mobile app | Works (Expo SDK 57) | [inspected] tabs Home / Bible / Ask / Listen / More; plus verse sharing with a QR code, plans, memorize, quiz, offline, saved items, login, profile |
| Accounts | **Exist, on Supabase (optional)** | [inspected] `mobile/supabase/schema.sql` stores one JSON row per user (row-level security: own row only) and includes in-app account deletion. The app works with no account |
| Tests | 22/22 pass | [inspected] `npm test`. The mobile app has Jest tests too (not run in this audit) |
| Security headers | Present | [inspected] `render.yaml`: nosniff, frame protection, HSTS, referrer policy, permissions policy |

## 2. Hosting and domain (Task1 §4)

- askholybible.com DNS is at Cloudflare and resolves to Cloudflare IPs [probed]. `render.yaml` says the domain points to the Render static site.
- **There is a second host:** the Cloudflare Pages project `askholybible.pages.dev` (200) [probed], with a proxy function `functions/api/[[path]].js` that forwards `/api/*` to Render.
- **Which one actually serves askholybible.com** (Render custom domain or Pages) can't be confirmed without the Cloudflare and Render dashboards [not accessible]. This must be settled to avoid running two parallel hosts.

## 3. What is missing (the Task1 vision)

None of these exist yet:
- Firebase / Firestore
- churches and church profiles
- pastor invitations and verification
- roles (pastor / teacher / member)
- church feeds
- YouTube livestream and video integration
- photos and posts
- comments, reactions and stories
- moderation and reporting
- notifications
- owner and pastor admin consoles
- backups of user data

## 4. Security problems found

1. **The Cloudflare Pages proxy removes the AI origin check.** [inspected] The helper only allows requests from askholybible.com and its other known sites, but the Pages function adds `Access-Control-Allow-Origin: *` to `/api/ask` responses. Any website can therefore call the paid AI through `askholybible.com/api/ask`. *Fix: copy the helper's origin allowlist into the proxy.* Small and safe.
2. **The per-device rate limit probably doesn't work through the proxy.** [inspected, not yet proven] The helper identifies a device by `CF-Connecting-IP`. A request forwarded by the Pages function probably arrives with Cloudflare's own address, so all web visitors share a single 30-questions-per-10-minutes limit. That would block real users at busy times, and it makes per-device limits meaningless. *Fix: have the proxy forward the visitor's IP in a header the helper trusts only from the proxy, or call the helper directly.* This needs a live test.
3. **Cold starts.** [probed] The free plan sleeps when idle, so the first question takes ~55 s. This is a user-experience problem, not a security one. The fix is either a paid always-on plan (a cost) or a "waking up…" message.
4. **No moderation or abuse tooling exists yet.** Under app-store rules this blocks any user-generated content feature (posts, photos, comments).

## 5. The biggest architectural decision: Supabase or Firebase

Task1 prefers Firebase/Firestore, **but accounts already run on Supabase** (Postgres with row-level security), and the store release already relies on it (account deletion). Task1 §2/§3 says don't migrate working parts without a reason.

- **Stay on Supabase:** no migration, and no second auth system. Postgres suits the church data well (memberships, invitations, roles, reports, admin reporting). Row-level security covers what Firestore Security Rules would do. Storage for photos is included.
- **Move to Firebase:** matches your stated preference for Google and your Firestore experience. But existing accounts would have to be migrated, and the app's sign-in flow rewritten.

This decision is the owner's, and it must be made before Phase 2 (accounts and churches).

## 6. Costs I can and can't see

- Render: two services on the free plan [inspected, render.yaml]. Cloudflare: Pages and DNS, probably free [not accessible].
- OpenAI: paid per use [not accessible — usage dashboard]. Supabase: plan unknown [not accessible].
- **The $4–5 Google charges:** nothing in this repository uses Google Cloud or Firebase. The only Google service it touches is the optional Gemini key. Those charges therefore come from a different Google project or service. Finding the source needs the Google Cloud billing report (Billing → Reports, grouped by project and SKU) [not accessible].

## 7. Things that must be preserved

Reader, commentaries, dictionary, library, audio (including the other-language recordings), the AI helper with its citation checker and audit set, verse images with QR codes, optional accounts with in-app deletion, offline mode, and the app's no-login use of the Bible.

## 8. What would break if done carelessly

- Changing the AI model without rerunning `npm run audit:helper`.
- Moving hosting before settling which host serves the domain.
- Switching the account provider without migrating existing users.
- Any change to `data/` paragraphing that would shift the citations stored in answers.
