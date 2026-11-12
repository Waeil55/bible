# Ask Holy Bible: the owner's guide

You are the owner of the whole platform. This guide lists every control you have, where it lives, and what to do in an
emergency. The in-app console handles day-to-day work. A few outside dashboards handle the rest.

## 1. Become the owner (once)

1. Sign in with **waeil.usa@gmail.com**, in the app or at <https://askholybible.com/m/>. Confirm the email if asked.
2. Open **More → Owner console → Activate owner access**.

Only an address listed in `OWNER_EMAILS` (`firebase/functions/.env.askholybible`) can do this.

**Second owner:** add their address to `OWNER_EMAILS`, redeploy the functions, then they do the two steps above.
Adding an owner on purpose takes a redeploy, so a stolen owner session cannot create new owners.

**Protect this account.** It controls everything, so give it a long, unique password. Anyone who gets into it can do
everything in this guide.

## 2. The owner console (More → Owner console)

It works in the store app and on the web at `askholybible.com/m/`, and in both Arabic and English. The web version gets
updates first, because it needs no store review. Every action is checked on the server and written to the security log.

### Top of the page

| Part | What it shows |
|---|---|
| The counts | Churches by state, users, pastors, teachers, open reports, requests, suspended accounts, invitations and posts this week, YouTube units today. Tap a number to open its list (churches by state, people) or jump to it on the page (reports, requests, invitations); YouTube units open Settings |
| System status | Whether the Bible Helper server answers and how fast (tap to check again), the month's cost against the budget (tap: Google Cloud budgets), the YouTube key and Service keys (tap: Settings), and who the owners are |

### Switches

| Switch | When it is off |
|---|---|
| AI answers | The Helper uses its built-in answers and stops sending questions to the selected external provider. Takes up to a minute |
| Photo uploads | New photos are refused. Existing photos stay |
| SafeSearch | Photos are no longer checked automatically for adult or violent content. Keep it on unless the Vision cost is a problem |
| YouTube sync | Church videos and live status stop updating |
| Comments | Nobody but you can add a comment |
| New church requests | The "ask for a church" form is refused |
| An invited pastor's church waits for your approval | A pastor invited by another pastor goes live at once, without you |
| **Emergency stop for the network** | See section 3 |

### All churches

Find any church in any state by name, city, country or language, then tap it:

- **Open** the church's page.
- **Manage this church** to change its name, profile and join rule, approve or remove members, make a teacher or a
  **new pastor**, ban a person, invite teachers, approve or remove its YouTube channel, and handle its reports.
- **Activate** or **Suspend** it, with a reason. Suspending hides the church and all its content from the public, and
  restoring brings it all back. Nothing is erased.

To remove a church for good, suspend it, then delete it by hand in Firebase → Firestore. There is no delete button, on
purpose, because deleting a church cannot be undone.

### All people

Search by email, name or id. An empty search shows the people seen most recently. Tap a person to see:

- their email, whether it is confirmed, when they joined and last signed in;
- their churches and roles, and how many posts, comments and reports they have;
- their lines in the security log.

Then you can:

| Action | What it does |
|---|---|
| Send a password reset link | Emails them the normal reset link. You never see their password |
| Mark the email as confirmed | For someone who cannot receive the message, or the reviewers' demo account |
| Sign out of every device | They must sign in again |
| Hide everything they wrote / Bring back | All their posts and comments go out of sight, or come back. Items removed one by one stay removed |
| **Suspend the account** (with a reason) / Restore | They cannot sign in or add anything, immediately. Nothing is erased |
| **Delete the account for good** | You must type their email to confirm. The account and its data are erased, and their comments stay under "Former member". A pastor's church is flagged as needing a pastor |
| Remove owner access | For another owner. They cannot take it back, even if their address is still in `OWNER_EMAILS` |

You cannot do these to your own account, so you cannot lock yourself out. Another owner must lose owner access before
they can be suspended or deleted.

**Deletion requests by email:** the support page promises deletion within 7 days. Check that the sender matches the
account, then use *Delete the account for good* here.

### Limits and announcement

- **Announcement to everyone:** one message in Arabic and English at the top of Today for 1 to 30 days, including for
  people not signed in. It appears in the app only, not on the desktop website. Readers can close it.
- **Limits:** invitation life, invitations per day and in total, how many reports hide an item automatically, time
  between comments, comments per day, church announcements per day, wrong class-code tries, and story life. Each has
  a safe range the server enforces, so class codes cannot be made easy to guess by accident.
- **Church announcements** (not the owner's): a church's pastors and teachers both post them. Each one goes to the
  notifications and phones of that church's members only (or only its pastors and teachers, when they choose so).
  Each pastor or teacher sends at most 5 a day to phones (*Announcements a pastor or teacher sends to phones a day*);
  past that, the announcement still shows in the church, without notices.
- **Repair → Count the members of every church again:** corrects the totals shown on churches.

### Waiting for you (same page)

- Churches waiting for approval.
- New church requests.
- YouTube channel requests.
- Reports: open the item, hide or remove it, see who wrote it or who reported it, or dismiss the report.
- Pastor invitations: create one, and see or cancel every invitation on the platform.
- Suspended churches, and churches without a pastor.

An owner-created pastor invitation is also the church-creation flow: the invited pastor accepts it, enters the church
details, and the church is created according to the owner approval switch. The owner can then manage it under **All
churches**.

### Global AI provider

Open **Owner console → Limits and announcement → Global AI provider**. Choose Gemini, OpenAI or Anthropic, enter the
provider's API key, and save. The key is stored in a server-only Firestore document; the app never reads it, and
ordinary users cannot see it. The Helper refreshes the setting within about 30 seconds. Choose **Built-in** to stop
using an external text-answer provider. Until an owner-managed provider is saved, the Helper keeps its existing
server environment configuration.

The owner-managed credential configures text answers and study tools. Provider usage and charges are billed by that
provider; set spending limits with the provider. The image and voice services may still use their own server
credentials.

### Service keys

**Owner console → Settings → Service keys** holds the keys for the outside services, so no server file or deploy is
needed:

| Key | What it turns on | Where to get it |
|---|---|---|
| YouTube Data API | Live / upcoming state of church streams (videos show without it, from the channels' feeds) | Google Cloud → enable *YouTube Data API v3* → Credentials → API key, restricted to that API ([docs/YOUTUBE.md](YOUTUBE.md)) |
| AI Horde | AI verse pictures get priority in the free painter's queue | Free at aihorde.net/register |

Each key is checked with its service before it is saved (a wrong key is refused with the reason), is stored in
`private/serviceKeys` where only the functions can read it, and shows afterwards only as its last four letters. A key
saved here replaces the same key in the server files; **Remove** goes back to the server file's key, if any. The AI
provider's key is in **Global AI provider** above. Every change is written to the security log.

### Security log

Every owner, pastor and security action in plain words, newest first, with a filter. Tap a line to open the person it
is about.

### Things the console does not do

- **Sending your own push notification** to everyone. Phones get the notices people already get in their inbox
  (announcements, lessons, class challenges and exams, invitations...), and the announcement banner reaches everyone
  in the app.
- **Removing a whole church's data**: see above.
- **Changing Bible text, commentaries, the library or audio**: these live in `data/` in the code and reach people by
  publishing (section 5).

## 3. Emergencies

| What happened | What to do first |
|---|---|
| Spam or abuse from one person | All people → find them → **Hide everything they wrote**, then **Suspend the account** |
| Spam or abuse from many people | Switches → **Emergency stop for the network**. Reading, the Bible and the Helper keep working. Clean up, then switch it off |
| A church misbehaving | All churches → **Suspend**, with a reason |
| Costs climbing | Switch off **AI answers** and **Photo uploads**. If the budget guard is connected, it does this by itself at 100% of the budget |
| The budget guard switched things off | Check the cost first. Raise the budget if it is too low, or the guard switches them off again at its next message. Then press **Switch all paid features back on** |
| An owner account was stolen | From another owner account: **Remove owner access**, then sign them out. With no other owner: Firebase → Authentication → reset that account's password. Check `OWNER_EMAILS` too, and redeploy the functions if it was changed |
| An AI provider key leaked | Revoke it with the provider, enter a replacement in **Global AI provider**, and check the provider's usage and billing |
| Bad data was written | Restore from a backup into a separate database (`docs/OPERATIONS.md` §3). Never overwrite the live one before checking |
| The website is broken | Cloudflare → Pages → askholybible → Deployments → pick the last good one → **Rollback** |
| The Helper is down | Render → agape-bible-helper → Events and Logs, then **Manual Deploy** or roll back. The app keeps giving built-in answers meanwhile |

**How fast each one takes effect:**

- The emergency stop and account suspension stop new content at once. A switch or limit can take up to a minute.
- A sign-in someone already holds lasts up to an hour. Removing owner access can take that long to fully apply.

## 4. Outside the app

The console's **Outside the app** section links to each of these.

| Service | Sign in | What you control there |
|---|---|---|
| [Firebase](https://console.firebase.google.com/project/askholybible/overview) (project `askholybible`) | Google | Accounts and sign-in methods, email templates, all data, photos, functions, logs |
| [Google Cloud billing](https://console.cloud.google.com/billing/budgets?project=askholybible) | Google | The budget, spending, payment method |
| [Google Cloud alerts](https://console.cloud.google.com/monitoring/alerting?project=askholybible) | Google | Emails when errors or traffic jump |
| [Render](https://dashboard.render.com) | Your Render account | The Helper server and its secret keys, the data site, deploys, logs |
| [Cloudflare](https://dash.cloudflare.com) | waeil.usa@gmail.com | The domain askholybible.com, the website, rollbacks, `PROXY_KEY` |
| [OpenAI](https://platform.openai.com/usage) | Your OpenAI account | AI cost, spending limit, the API key |
| [Expo](https://expo.dev/accounts/waeil/projects/agape-bible) | `waeil` | App builds, the Android signing key |
| [Google Play Console](https://play.google.com/console) | Your developer account | The Android listing, releases, reviews |
| [App Store Connect](https://appstoreconnect.apple.com) | Your Apple account | The iPhone listing, releases, reviews |
| [GitHub](https://github.com/Waeil55/bible) | `Waeil55` | All the code and content (private repository) |

Keep every one of these accounts on two-step sign-in. They are the real keys to the platform.

**Where the secrets are:** `docs/OPERATIONS.md` §2. In short:

- The shared AI key lives in the server-only Firestore document configured from the owner console. `HELPER_CONFIG_KEY` must also be set as a Firebase Functions secret and as a Render environment variable; it authenticates the Helper's config request. `PROXY_KEY` lives on Render and Cloudflare.
- `OWNER_EMAILS` and the optional YouTube key are in `firebase/functions/.env.askholybible`, which is never in Git.
- Nothing secret is in the app.

## 5. Publishing a change

Each part goes out separately:

| Part | Command, from the repository folder | Reaches people |
|---|---|---|
| Backend: rules, indexes, functions | `cd firebase`, then `npx firebase deploy --only firestore,storage,functions --project askholybible` | At once |
| Website and the web app | `npm run build:pages`, then `npx wrangler pages deploy dist-web --project-name=askholybible --branch=main` | At once |
| Helper and the data site | Push to `main` on GitHub | In a few minutes (Render) |
| Android app | From a clean checkout, in `mobile/`: `npx eas-cli@latest build --platform android --profile production`, then upload the `.aab` to Play Console | After Google's review |
| iPhone app | Same with `--platform ios`, after the Apple Developer account exists | After Apple's review |

Run the tests first (`docs/OPERATIONS.md` §5). Backend changes go first when a new app screen depends on them.

## 6. Money

| Service | Cost today |
|---|---|
| Firebase | Blaze plan, paid only for use, and likely free or nearly free at this size. All functions scale to zero, and each is capped at 2 instances |
| Render | Free plan. The Helper visits itself to stay awake, using about 744 of the 750 free hours a month, so **a second free service in that Render workspace would run the hours out** (`docs/OPERATIONS.md` §4) |
| Cloudflare Pages | Free |
| OpenAI | Pay per question. **Set a monthly limit on the OpenAI site.** The budget guard does not see this bill |
| Expo | Free builds have a monthly limit |
| Apple / Google | $99 a year / $25 once |

Budget steps and the numbers are in `docs/COSTS.md`.

## 7. Backups and restoring

- **Firestore:** daily backups, kept 14 days (checked live on 2026-11-05).
- **Photos:** deleted photos can be restored for 7 days.
- **Code and content:** Git.
- **Accounts:** export whenever you like. The file contains password hashes, so keep it offline and never in Git:
  `npx firebase auth:export accounts.json --project askholybible`.
- **Restoring:** `docs/OPERATIONS.md` §3. **Test one restore** so you know it works before you need it.

## 8. What only you can do before launch

These need your accounts or your decision. Nobody can do them for you.

**Needed:**

1. **Activate owner access** (section 1).
2. **Connect the budget:** a Cloud Billing budget that publishes to the Pub/Sub topic `budget-alerts` (`docs/COSTS.md`
   §5). Until then the system status shows "Not connected yet" and **nothing stops runaway spending automatically**.
3. **Set a monthly spending limit with the AI provider you choose.**
4. **Create the reviewers' demo pastor account** (`mobile/store/README.md`).
5. **Upload the Android `.aab`** to Play Console. The first upload has to be by hand. Fill in the listing and the Data
   safety answers from `mobile/store/README.md`.
6. **Apple Developer account**, then the iPhone build and listing. Afterwards put the App Store address in
   `mobile/store/links.json` as `appStore`, run `npm run web-pages` in `mobile/`, and publish the site.
7. **Permission for the content.** The st-takla.org texts and the Malaty English PDFs still need written permission
   from their owners. This is a legal risk and can get the app rejected or taken down. Get it in writing before launch,
   or remove those texts.

**Strongly advised:**

8. **Alerts:** the three Monitoring alerts in `docs/OPERATIONS.md` §4.
9. **Restrict the browser key** in Google Cloud → Credentials to the Firebase APIs it needs.
10. **Two-step sign-in** on every account in section 4.
11. **Test one backup restore.**

**Optional:**

12. A **YouTube API key** for exact live status (`docs/YOUTUBE.md`). Without it, videos still appear from the free feed.
13. Choose a global AI provider and API key in the owner console, or choose Built-in.
14. **Push notifications:** built (each notice in a person's inbox goes to the phones they turned on). Nothing to set
    up: iPhones go through Expo with the Apple key EAS keeps, Android phones through this Firebase project. They work
    from the first store build that has them (iOS build 5, Android 12) and the functions deploy that adds `onNoticeCreated`.
