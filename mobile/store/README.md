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

App identity: name **Agape Bible**, bundle id and package **`org.agapecare.bible`**, EAS project
**@waeil/agape-bible**, version **1.0.0** (`app.json`). EAS counts the build numbers by itself.

---

## 1. Before you submit (only you can do these)

1. **The contact email.** Put the real address in `src/lib/privacy.json` (`"contact"`), then run `npm run web-pages`,
   commit and push. It appears in the app (About, Privacy), on the privacy and support pages and in both stores.
2. **The right to publish the texts.** Both stores ask whether you have the rights to the content
   (App Store: "Content Rights"; Google Play: its intellectual-property policy). See [Content rights](#content-rights).
3. **Developer accounts.**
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

1. **App Information.** Name and subtitle from `LISTING.md`. Category: **Reference**; secondary: **Books**.
   Content Rights: see below. Age Rating: [answers](#age-rating).
2. **Pricing and Availability.** Free, all countries.
3. **App Privacy.** Privacy policy URL `https://agape-bible.onrender.com/privacy.html`, then the
   [answers below](#app-privacy-apple).
4. **Version 1.0.0.**
   - Screenshots: `screenshots/iphone-6.9/` for the 6.9" iPhone, `screenshots/ipad-13/` for the 13" iPad. Add the
     Arabic set to the Arabic localisation (add Arabic under "Localizable information" first).
   - Promotional text, description and keywords from `LISTING.md`.
   - Support URL `https://agape-bible.onrender.com/support.html`; marketing URL `https://agape-bible.onrender.com/`.
   - Copyright: `2026` followed by your name or your organisation's.
   - Build: the one `submit` uploaded.
   - App Review Information: no sign-in is needed. Give your contact details and paste the [review notes](#app-review-notes).
5. **Submit for Review.**

As soon as the app exists in App Store Connect, it has an Apple ID number (App Information → General). Put
`https://apps.apple.com/app/id<that number>` in `links.json` (`"appStore"`), run `npm run web-pages` and push. The QR
codes on shared verse pictures then lead to the App Store. Until then they show "soon" for iPhone.

## 3. Android (Google Play)

1. In the [Play Console](https://play.google.com/console), **Create app**: name **Agape Bible: Coptic Orthodox**,
   default language English (United States), App, Free.
2. **The app bundle.** Make it with the command below, or use the last one EAS made (expo.dev → agape-bible → Builds).
   Download the `.aab` from the build page.

   ```bash
   npx eas-cli@latest build --platform android --profile production
   ```

   Google wants the **first** upload by hand: Testing → Internal testing → Create new release → upload the `.aab`.
   Later builds can be sent with `npx eas-cli@latest submit --platform android --latest` once a Google service-account
   key is set up (EAS explains it the first time). Let Google manage the app signing key (Play App Signing); EAS keeps
   the upload key.
3. **Store listing** (Grow → Store presence → Main store listing). Short and full description from `LISTING.md` (the full
   description is the App Store description). Add Arabic under "Manage translations". App icon
   `graphics/play-icon-512.png`, feature graphic `graphics/feature-graphic.png`, phone screenshots
   `screenshots/android-phone/`. Category: **Books & Reference**. Contact email and website as above. Privacy policy URL
   `https://agape-bible.onrender.com/privacy.html`.
4. **App content** (Policy → App content):
   - Privacy policy: the URL above.
   - Ads: **No**.
   - App access: **All functionality is available without special access**.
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

## App Review notes

Paste into App Store Connect → App Review Information → Notes. Fill in the line about the texts.

```text
Agape Bible is a free Bible app for Coptic Orthodox Christians: the Holy Bible in Arabic and English with the
explanations of Coptic Orthodox pastors for every chapter and verse, the daily readings (Katameros), the Synaxarium,
the Agpeya prayers, and Coptic hymns and sermons.

No account or sign-in is needed. Every feature works right away.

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
- Data type: **User Content → Other User Content** (the questions asked to the Bible Helper, when the reader allows
  AI answers). Purpose: **App Functionality**. Linked to the user's identity: **No**. Used for tracking: **No**.
- Nothing else is collected: no contact info, identifiers, location, usage data, diagnostics or purchases.
- If you later turn on accounts (Supabase, see `../README.md`), add **Contact Info → Email Address** and **Name**, and mark
  User Content as linked to the user. All purposes are App Functionality.

## Data safety (Google Play)

- Does your app collect or share any of the required user data types? **Yes**.
- Is all of the user data encrypted in transit? **Yes** (https only).
- Do you provide a way for users to request that their data is deleted? **Yes**: by email. The helper server keeps no
  questions, and OpenAI deletes API data within 30 days.
- Account creation: **No** (until you turn on accounts; then Profile → Delete account deletes it in the app).
- Data type **App activity → Other user-generated content**:
  - collected **Yes**; shared **No** (OpenAI processes it for us as a service provider);
  - processed ephemerally **No**;
  - **Optional** (the reader can refuse AI answers);
  - purpose **App functionality**.
- Everything else: not collected.

## Age rating

App Store: answer **None** or **No** to every question: no violence, mature or medical content, no gambling, no
unrestricted web access, no messaging between users, no user-generated content shared with others, no ads. If asked
about an AI assistant: the Bible Helper writes text answers only from the stored Church explanations. Expected rating:
**4+**.

## Content rating (Google Play)

Category **Reference, News, or Educational**. Violence, sexuality, language, controlled substances, gambling: **No**.
Users interact or exchange content: **No**. Shares the user's location: **No**. Digital purchases: **No**. Unrestricted
internet access: **No**. Generative AI (if asked): **Yes**, text answers from the stored explanations, with a consent
prompt. Expected rating: **Everyone / PEGI 3**.

## Content rights

The stores remove an app when a rights holder complains, and Apple may ask for proof during review (rule 5.2.1). Here
is where each text comes from:

| Content | Source | Status |
|---|---|---|
| Arabic Bible (Smith & Van Dyke), King James Version, Douay-Rheims deuterocanon readings | public domain | free to publish |
| 28 other translations | the website's openly licensed or public-domain editions (licence shown in the app) | free to publish with the credit |
| English daily readings | shown in the KJV (the collected text was the NKJV, which is © Thomas Nelson) | free to publish |
| Easton's Bible Dictionary, the Church Fathers (Schaff) | public domain | free to publish |
| Arabic explanations, Arabic dictionary, Agpeya, Synaxarium, library books | St-Takla.org | **needs St-Takla.org's permission** |
| Fr. Tadros Y. Malaty's English explanations | Coptic Treasures Project PDFs | **needs the publisher's permission** (St. George's Church, Sporting, Alexandria) |
| Hymns and sermons | St-Takla.org, the Internet Archive, LibriVox, SoundCloud; some CC BY-NC-ND | credit shown; the app is free and does not change them |

Ask St-Takla.org (their contact page) and the publisher of Fr. Malaty's works for written permission to show their texts
in a free app with credit and links. Keep the replies; Apple may ask for them.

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

The folders are `iphone-6.9`, `ipad-13` and `android-phone`. `node store/tools/frame.js --graphics store/graphics`
remakes the Play icon and feature graphic.
