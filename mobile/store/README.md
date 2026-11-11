# Publishing Agape Bible on the App Store and Google Play

Everything the stores ask for is in this folder. `npm run release-check` (in `mobile/`) checks it and prints what is
still missing. It also writes [`LISTING.md`](LISTING.md), the listing texts ready to paste.

| What | Where |
|---|---|
| Listing texts, Arabic and English (name, subtitle, keywords, description) | [`listing.json`](listing.json), readable in [`LISTING.md`](LISTING.md) |
| Screenshots: iPhone 6.9", iPad 13", Android phone, each in Arabic and English | `screenshots/<device>/<lang>/` |
| Google Play icon (512 × 512) and feature graphic (1024 × 500) | `graphics/` |
| Privacy policy, support page, "get the app" page (QR codes) | `../../public/privacy.html`, `support.html`, `app.html` (made by `npm run web-pages`) |
| Store addresses used by the QR codes | [`links.json`](links.json) |
| Tools that remake the screenshots and graphics | `tools/` (see the end of this page) |

App identity: name **Ask Holy Bible** (`app.json`; on Google Play "Ask Holy Bible Coptic Orthodox"), bundle id and package **`org.agapecare.bible`**, EAS project
**@waeil/agape-bible**, version **1.0.0** (`app.json`). EAS counts the build numbers by itself.

---

## 1. Before you submit (only you can do these)

1. **The contact email** is **waeil.dev@gmail.com** (`src/lib/privacy.json`, `"contact"`; change it there, then run
   `npm run web-pages`, commit and push). It appears in the app (About, Privacy), on the privacy and support pages, and
   is the one to give both stores. Also set it as the reply-to of the sign-in emails in the Firebase console
   (Authentication → Templates), as `firebase/email-templates.md` says.
2. **The right to publish the texts.** Both stores ask whether you have the rights to the content
   (App Store: "Content Rights"; Google Play: its intellectual-property policy). See [Content rights](#content-rights).
3. **Developer accounts.** Both are set up, under waeil.dev@gmail.com. EAS asks for that Apple ID the first time it
   builds for iPhone; sign in yourself when it asks (with the code Apple sends to your phone).
   - Apple Developer Program, $99 a year: <https://developer.apple.com/programs/enroll/>. An organisation account needs a
     D-U-N-S number. An individual account shows your own name as the seller.
   - Google Play Console, $25 once: <https://play.google.com/console/signup>. It verifies your identity. **A new personal
     account must run a closed test with at least 12 testers for 14 days** before it can publish to everyone. An
     organisation account skips this.

## 2. iPhone and iPad (App Store)

Run these in `mobile/`. EAS asks for your Apple ID once and creates the certificates and profiles by itself.

```bash
npx eas-cli@latest build --platform ios --profile production
```

```bash
npx eas-cli@latest submit --platform ios --latest
```

`submit` creates the app in App Store Connect if it doesn't exist yet and uploads the build to TestFlight. Then, in
[App Store Connect](https://appstoreconnect.apple.com):

The texts, categories and age-rating answers can also be sent by EAS Metadata: `node store/tools/store-config.js`
writes `store.config.json` from `listing.json`, then `npx eas-cli@latest metadata:push`. (On 8 November 2026 Apple
refused it from this PC with "401: credentials missing or invalid", both with the API key and the saved session, so
the texts were pasted by hand. Screenshots and App Privacy are never part of it.)

1. **App Information.** Name and subtitle from `LISTING.md`. Category: **Reference**; secondary: **Books**.
   Content Rights: see below. Age Rating: [answers](#age-rating).
2. **Pricing and Availability.** Free, all countries.
3. **App Privacy.** Privacy policy URL `https://askholybible.com/privacy.html`, then the
   [answers below](#app-privacy-apple).
4. **Version 1.0.0.**
   - Screenshots: `screenshots/iphone-6.9/` for the 6.9" iPhone, `screenshots/ipad-13/` for the 13" iPad. Add the
     Arabic set to the Arabic localisation (add Arabic under "Localizable information" first).
   - Promotional text, description and keywords from `LISTING.md`.
   - Support URL `https://askholybible.com/support.html`; marketing URL `https://askholybible.com/`.
   - Copyright: `2026` followed by your name or your organisation's.
   - Build: the one `submit` uploaded.
   - App Review Information: tick **Sign-in required** and give the [demo account](#the-demo-account-for-reviewers).
     Give your contact details and paste the [review notes](#app-review-notes).
5. **Submit for Review.**

As soon as the app exists in App Store Connect, it has an Apple ID number (App Information → General). Put
`https://apps.apple.com/app/id<that number>` in `links.json` (`"appStore"`), run `npm run web-pages` and push. The QR
codes on shared verse pictures then lead to the App Store. Until then they show "soon" for iPhone.

## 3. Android (Google Play)

1. In the [Play Console](https://play.google.com/console), **Create app**: name **Ask Holy Bible Coptic Orthodox** (the `googlePlay` title in `listing.json`, 30 characters at most),
   default language English (United States), App, Free.
2. **The app bundle.** Make it with the command below, or use the last one EAS made (expo.dev → agape-bible → Builds).
   Download the `.aab` from the build page.

   ```bash
   npx eas-cli@latest build --platform android --profile production
   ```

   Google wants the **first** upload by hand: Testing → Internal testing → Create new release → upload the `.aab`.
   Later builds can be sent with `npx eas-cli@latest submit --platform android --latest` once a Google service-account
   key is set up (EAS explains it the first time). Let Google manage the app signing key (Play App Signing).

   **The first bundle (11 November 2026) was built on this PC**, not by EAS: `store-builds/ask-holy-bible-1.0.1-13.aab`
   (version 1.0.1, version code 13; `store-builds/` is not in git). It is signed with an **upload key made on this PC**,
   kept outside the project in `%USERPROFILE%\.agape-android\` (`upload.jks` and `signing.json`, alias `upload`).
   **Back that folder up somewhere safe** (a password manager or an encrypted drive): Google accepts later uploads only
   from that key until you ask Play support to reset it. Before EAS builds Android again, give EAS this key: run
   `npx eas-cli@latest credentials -p android`, choose the production profile, and upload `upload.jks` with the alias and
   password from `signing.json`. Otherwise EAS signs with its own key and Google refuses the upload.
   How it was built (Windows): the clean copy at `C:\ahb` (a short path: deep folders break the native build), JDK 21
   (Android Studio's JDK 25 fails), `android/app/build.gradle` release signing read from `AGAPE_UPLOAD_STORE` and
   `AGAPE_UPLOAD_PASSWORD`, then `gradlew bundleRelease`.

   **Until Google Play works, Android users download the app from the website.** askholybible.com/app.html has a
   "Download for Android" button that gives `https://askholybible.web.app/download/ask-holy-bible.apk`. The file is
   hosted on Firebase hosting (project askholybible), deployed alone from a separate folder with its own `firebase.json`
   (the project's `firebase/firebase.json` has no hosting). A hosting deploy replaces the whole web.app site. The APK
   also carries x86_64 (`gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64`) so it runs on
   Chromebooks and PC emulators. It was tested on Android Studio's Pixel 10 Pro emulator (Welcome, Home, Genesis 1).
   Google's device check refuses emulators ("use a device running Android 10 or newer", even on Android 17).
3. **Store listing** (Grow → Store presence → Main store listing). Short and full description from `LISTING.md` (the full
   description is the App Store description). Add Arabic under "Manage translations". App icon
   `graphics/play-icon-512.png`, feature graphic `graphics/feature-graphic.png`, phone screenshots
   `screenshots/android-phone/`. Category: **Books & Reference**. Contact email and website as above. Privacy policy URL
   `https://askholybible.com/privacy.html`.
4. **App content** (Policy → App content):
   - Privacy policy: the URL above.
   - Ads: **No**.
   - App access: **All or some functionality is restricted**. Add one set of instructions: name "Church features",
     the [demo account](#the-demo-account-for-reviewers)'s email and password, and "Open the Church tab: the account
     is the pastor of the demo church. Reading, readings, prayers and the Bible Helper need no account."
   - Content rating: the [IARC answers](#content-rating-google-play).
   - Target audience: **13 and over** (13–15, 16–17, 18+). Choosing under-13 groups would put the app in the Families
     programme, with extra rules for the AI helper. "Could the app appeal to children?": No.
   - Data safety: the [answers below](#data-safety-google-play).
   - Government app, financial features, health, news: **No**.
   - **Foreground service permissions**: `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, task **Media playback**. Description: "Plays
     the Bible chapters, hymns and sermons the reader starts, and keeps playing with the screen off, with controls in the
     notification and on the lock screen." Google asks for a short video: record the phone playing an album from the Listen
     tab, then turning the screen off while it keeps playing. A private YouTube or Drive link is fine.
5. **Testing → Closed testing.** With a new personal account: add 12 or more testers (their Google accounts), publish
   the release to them, and keep it running for 14 days. Then **Apply for production** on the Dashboard.
6. **Production → Create release** with the same bundle, then **Send for review**.

---

## The demo account for reviewers

Both stores need to see the church features, which need an account, and the pastor's tools, which need an invitation.
Make one account for them, once, after owner access is active:

1. In the app, signed in as the owner: More → Owner console → **Invite a pastor**. Type a new email you control (for
   example a `+review` address of your own) and send the link to yourself from the share sheet. It works for 24 hours.
2. On a phone, open the link. Create the account with that email and a strong password you keep only for the
   reviewers, confirm the email, then accept the invitation and name the church "Demo Church (App Review)". The account
   is now that church's pastor.
3. As that pastor, publish one announcement, one post with a photo, and one class with a lesson, so the reviewers find
   content.

Give that email and password in App Store Connect (App Review Information) and in Play Console (App access). Never
use your owner account for this.

## App Review notes

Paste into App Store Connect → App Review Information → Notes. Fill in the line about the texts.

```text
Ask Holy Bible is a free Bible app for Coptic Orthodox Christians: the Holy Bible in Arabic and English with the
explanations of Coptic Orthodox pastors for every chapter and verse, the daily readings (Katameros), the Synaxarium,
the Agpeya prayers, Coptic hymns and sermons, and a network of churches.

Reading, the readings, the prayers and the Bible Helper need no account. The Church tab needs a free account (email
and password) to join a church, comment, react, save posts and join classes. The demo account above is the pastor of
"Demo Church (App Review)", so it also shows the pastor's tools (posting, members, classes, reports).

User-generated content (guideline 1.2):
- Only invited pastors and teachers post; members may comment, and links are refused in members' comments. Photos are
  checked automatically (Google Cloud Vision SafeSearch) before anyone sees them.
- Every post, comment and church has Report in its menu. Reports go to the church's pastor and to us; enough reports
  from different people hide the item at once until it is reviewed.
- Every post and comment by someone else has Block in its menu: that person's posts and comments disappear for the
  reader at once, and "Block and report" also files a report. Profile lists the people blocked, with Unblock.
- Contact: the support page and the email below. Accounts can be deleted in the app: Profile > Delete account.

To try the main features:
- Bible tab: tap any verse for its explanation, or to bookmark, highlight, add a note or share it.
- Ask tab (the Bible Helper): the first question shows a consent dialog. If allowed, the question is sent to our
  helper server, which uses OpenAI to write the answer only from the stored explanations and shows its sources.
  If not allowed, the phone answers by itself from the stored explanations. Settings > AI-written answers changes it.
- Listen tab: hymns and sermons. Audio keeps playing in the background and on the lock screen (background mode
  "audio"): start any album, then lock the device.
- Share: Today > Verse of the day > Share. "Save to Photos" asks for add-only photo access.
- More > Privacy policy; Settings; About.

The Bible texts are public domain (Smith & Van Dyke Arabic, King James Version, Douay-Rheims) or openly licensed
translations. The explanations, Agpeya and Synaxarium come from St-Takla.org and the Coptic Treasures Project.
[Say here how you have the right to publish them, for example: "published with the written permission of ..."]
Recordings stream from St-Takla.org, the Internet Archive, LibriVox and SoundCloud under their licences, credited in
the app.
```

## App Privacy (Apple)

- Do you or your third-party partners collect data from this app? **Yes**.
- For every type below: purpose **App Functionality** only, used for tracking **No**.
  - **Contact Info → Email Address**: linked to the user **Yes** (the account).
  - **Contact Info → Name**: linked **Yes** (the name shown with comments and memberships).
  - **Identifiers → User ID**: linked **Yes** (the account id).
  - **User Content → Photos or Videos**: linked **Yes** (photos pastors and teachers post for their church).
  - **User Content → Other User Content**: linked **Yes** (posts, comments, class lessons; and the Bible Helper questions,
    which are sent without any identity, when the reader allows AI answers).
- Not collected: location, contacts, health, financial info, browsing or search history, usage data, diagnostics,
  purchases.

## Data safety (Google Play)

- Does your app collect or share any of the required user data types? **Yes**.
- Is all of the user data encrypted in transit? **Yes** (https only).
- Do you provide a way for users to request that their data is deleted? **Yes**: in the app, or by email. The helper
  server keeps no questions, and OpenAI deletes API data within 30 days.
- Account creation: **Yes**, username (email) and password. Delete account URL:
  `https://askholybible.com/support.html#delete-account`. In the app: Profile → Delete account.
- Every type below: collected **Yes**, shared **No** (Google Firebase and OpenAI process it for us as service
  providers), processed ephemerally **No**, purposes **App functionality** and, for the first three, **Account
  management**.
  - **Personal info → Email address**: **Optional** (only with an account).
  - **Personal info → Name**: **Optional**.
  - **Personal info → User IDs**: **Optional**.
  - **Photos and videos → Photos**: **Optional** (only pastors and teachers post photos).
  - **App activity → Other user-generated content** (posts, comments, lessons, Bible Helper questions): **Optional**.
- Everything else: not collected.

## Age rating

App Store: violence, mature or medical content, gambling, unrestricted web access, private messaging, ads: **None** or
**No**. **User-generated content: Yes**: church members comment on their church's posts, with the moderation in the
review notes (report, block, links refused, photo checks). If asked about an AI assistant: the Bible Helper writes text
answers only from the stored Church explanations. Apple sets the age from these answers. It may come out higher than
4+ because of the comments.

## Content rating (Google Play)

Category **Reference, News, or Educational**. Violence, sexuality, language, controlled substances, gambling: **No**.
Users interact or exchange content: **Yes** (comments on church posts; moderated, with report and block). Shares the
user's location: **No**. Digital purchases: **No**. Unrestricted internet access: **No**. Generative AI (if asked):
**Yes**, text answers from the stored explanations, with a consent prompt. Expected rating: **Everyone / PEGI 3**, with
the notice "Users Interact".

## Content rights

The stores remove an app when a rights holder complains, and Apple may ask for proof during review (rule 5.2.1). Here
is where each text comes from:

| Content | Source | Status |
|---|---|---|
| Arabic Bible (Smith & Van Dyke), King James Version, Douay-Rheims deuterocanon readings | public domain | free to publish |
| 28 other translations | the website's openly licensed or public-domain editions (licence shown in the app) | free to publish with the credit |
| English daily readings | shown in the KJV (the collected text was the NKJV, which is © Thomas Nelson) | free to publish |
| Easton's Bible Dictionary, the Church Fathers (Schaff) | public domain | free to publish |
| Cross-references (Treasury of Scripture Knowledge), topics (Nave), word study (Strong's 1890, KJV with numbers, 1904 Patriarchal Greek NT) | public domain (`tools/build-study.js` names each source) | free to publish |
| The free books in the English library (159: Project Gutenberg, the Internet Archive, tertullian.org) | every named writer and translator died at least 71 years ago; each book's page says why it is free (`tools/fetch-free-library.js`) | free to publish; they come from every Christian tradition, and the shelves say so, so have a priest look through them |
| Arabic explanations, Arabic dictionary, Agpeya, Synaxarium, library books | St-Takla.org | **needs St-Takla.org's permission** |
| Fr. Tadros Y. Malaty's English explanations | Coptic Treasures Project PDFs | **needs the publisher's permission** (St. George's Church, Sporting, Alexandria) |
| Hymns and sermons | St-Takla.org, the Internet Archive, LibriVox, SoundCloud; some CC BY-NC-ND | credit shown; the app is free and does not change them |

Ask St-Takla.org (their contact page) and the publisher of Fr. Malaty's works for written permission to show their texts
in a free app with credit and links. Keep the replies; Apple may ask for them.

---

## More places to publish

The same app and data can go further, each with its own account. None of these is needed for the App Store and Google Play.

| Where | What it takes | Build |
|---|---|---|
| The web (installable on any phone or computer) | already live at askholybible.com/m/ | `npm run build:pages`, then publish to Cloudflare Pages |
| Amazon Appstore (Fire tablets) | a free Amazon developer account | the same Android build, as an `.apk` (an EAS profile with `"android": { "buildType": "apk" }`) |
| Huawei AppGallery | a Huawei developer account, identity checked | the same Android build; notifications and maps that rely on Google services need checking on a Huawei phone |
| Samsung Galaxy Store | a free Samsung seller account | the same Android build |
| Microsoft Store (Windows) | a Microsoft developer account | the web app packaged with PWABuilder (pwabuilder.com) from askholybible.com/m/ |
| Mac | an Apple Developer account (the same one) | the iPad build can be offered on Apple silicon Macs: a tick box in App Store Connect |

---

## Updating the app later

1. Change `"version"` in `app.json` (for example 1.0.1). Build numbers go up by themselves.
2. Build and submit again with the commands above, then fill in "What's new" in each store.

## Remaking the screenshots and graphics

The pictures come from the app's web build at the stores' exact sizes, with the device's safe areas, then get a caption
(`tools/frame.js` holds the captions). In `mobile/`:

```bash
npx expo export --platform web --output-dir ../dist-web
```

```bash
npm i --no-save puppeteer-core@24
```

```bash
node store/tools/serve.js ../dist-web 8765
```

In another terminal, for each device (`iphone`, `ipad`, `android`) and language (`en`, `ar`), shoot the raw screens,
then frame them:

```bash
node store/tools/shoot.js ../shots-raw/iphone-en iphone en
```

```bash
node store/tools/frame.js ../shots-raw/iphone-en store/screenshots/iphone-6.9/en iphone en
```

The folders are `iphone-6.9`, `ipad-13` and `android-phone`. Empty each folder first: a picture with an old name would
stay. There are ten screens; Google Play takes eight phone pictures at most, so `frame.js` gives Android the first eight
(without the readings and share screens). To shoot the built site instead of `serve.js`, set `SHOOT_BASE`, for example
`http://127.0.0.1:8799/m` for the `/m/` app in `dist-web`. `node store/tools/frame.js --graphics store/graphics`
remakes the Play icon and feature graphic.
