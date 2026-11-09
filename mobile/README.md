# Agape Bible: phone app (iOS and Android)

The native version of the Agape Bible website, built with Expo (SDK 57, the version the App Store's Expo Go runs) and React Native. It has the same content and
the same Bible Helper as the website:

- **Bible.** Arabic or English, never mixed. Bookmarks, four highlight colours, notes, and listening to human recordings
  with the verse being read followed on screen.
- **Explanations.** Every chapter and verse, from Egyptian Coptic Orthodox pastors.
- **Daily readings.** The Katameros and the Synaxarium.
- **Agpeya.** Every hour, with a contents list.
- **Bible Helper.** Answers come only from the stored explanations, with a source for each point.
- **More.** Search, saved verses, reading plans, the church library and the Bible dictionary.
- **Profile.** Your activity, recently read chapters and daily readings, saved verses, plan progress and preferences.
  It can sync between devices if you sign in.
- **First launch and text size.** Choose the app language and reading font when you first open the app. A saved app-wide
  text-size control makes labels and text on all screens larger; the Bible reading size remains adjustable separately.
- **Notifications and widget.** Set a daily reading reminder on your phone and, when signed in, receive church and class
  announcements. On iOS, add the **Daily Bible Verse** widget from the Home Screen widget gallery; it refreshes its
  seven-day verse schedule whenever the app opens.
- **Church moderation.** Pastors manage church memberships. Teachers can block or unblock ordinary members; they cannot
  approve members, change roles, remove accounts, or block other teachers.
- **Share a verse as a picture.** The picture shows the verse, its reference, "Download the Holy Bible app" and two
  small QR codes (App Store and Google Play). You can share it to:
  - the system share sheet;
  - Save to Photos;
  - Facebook and X;
  - Instagram and TikTok (the picture opens in the share sheet and the caption is copied);
  - WhatsApp and Telegram;
  - or copy the text.

## Test it on your phone with Expo Go

1. Install **Expo Go** from the App Store or Google Play.
2. On the computer, in this folder:

   ```bash
   npm install
   ```

   ```bash
   npm start
   ```

3. Scan the QR code shown in the terminal. On iPhone, use the Camera app. On Android, use the scanner in Expo Go.
   The phone and the computer must be on the same Wi-Fi. If they cannot reach each other, run
   `npx expo start --tunnel` instead.

The app reads the website's data files (`https://agape-bible.onrender.com/api/`) and keeps every file it opens on the
phone, so anything read once works offline afterwards. **Settings → Download the whole Bible** stores the complete
Bible for offline use in one go.

`npm start` first runs `scripts/build-engine.js`, which copies the Bible Helper's modules from `../lib` into
`src/engine/modules.generated.js`. That way the phone answers exactly like the website.

## Checks

```bash
npm run check
```

This runs the engine build, TypeScript (`tsc --noEmit`), `expo lint` and `expo-doctor`. To be sure the code compiles
for phones (Hermes), bundle it:

```bash
npx expo export --platform ios --platform android --output-dir dist
```

## AI answers (the helper server)

On its own, the phone answers questions by matching the stored explanations. For accurate, complete answers, the
Bible Helper's AI writes them from the same explanations and verses, and every reference it gives is checked against
the Bible text.

The AI key lives only in the project's server, never in the app. Anything built into an app can be read by anyone who
has it, and a paid key could then be run up.

1. Put the key in the `.env` of the folder above, for example `OPENAI_API_KEY=…` with `AI_PROVIDER=openai`.
2. Start the server from that folder:

   ```bash
   npm start
   ```

3. Point the app at the server: in `mobile/.env.local`, set `EXPO_PUBLIC_HELPER_URL`. While testing at home, use
   this computer's address on the Wi-Fi, for example `http://192.168.1.20:3000`. Then restart Expo:

   ```bash
   npx expo start --clear
   ```

How the server behaves:
- Each device may ask 30 questions per 10 minutes (`ASK_LIMIT` in the server's `.env`).
- Web pages from other sites are refused, except those listed in `ASK_ORIGINS`.
- When the server can't be reached (offline, or the computer is off), the phone answers from the stored explanations
  by itself.

For readers outside your home, the app asks the online helper (`helper/server.js`) by default. Its address is in
`../helper/url.txt`, and the main README's "AI answers online" section shows how to create it. Set
`EXPO_PUBLIC_HELPER_URL` only to use another server, such as your computer while testing.

## Accounts and sync (optional)

Without any setup, the profile, bookmarks, notes, plan and history are kept on the phone. To let readers sign in and
find everything on all their devices:

1. Create a free project at [supabase.com](https://supabase.com).
2. In the project's SQL editor, run [`supabase/schema.sql`](supabase/schema.sql). It creates one row per reader,
   protected by Row Level Security.
3. Copy `.env.example` to `.env.local` and fill in the `EXPO_PUBLIC_FIREBASE_*` settings (Firebase console → Project settings → Your apps)
   (Project Settings → API).
4. Restart `npm start`.

How signing in and syncing work:

- Sign-in uses Supabase's plain HTTP API, so it works in Expo Go with no extra native code.
- The session is kept in the phone's secure storage.
- Changes upload a few seconds after they are made.
- When two devices disagree, the newest bookmark or note wins.
- An optional Gemini key is never uploaded.
- Readers can delete their account in the app (Profile → Delete account), as the App Store requires. It calls the
  `delete_account()` function in `schema.sql`.
- Store builds don't read `.env.local`: set the two values for the "production" environment on EAS
  (`npx eas-cli@latest env:create`). Then add the account data to the store privacy forms (`store/README.md`).

## Store links on the shared pictures

The QR codes point to the website's `app.html?ios` and `app.html?android`, which send each reader on to the store.
The store addresses are in `store/links.json`. After changing them, run `npm run web-pages` and push. Pictures shared
earlier keep working, because the QR codes themselves never change. `EXPO_PUBLIC_IOS_URL` and
`EXPO_PUBLIC_ANDROID_URL` can point the QR codes somewhere else.

## Build and publish (EAS, App Store, Google Play)

The bundle id and package are both `org.agapecare.bible`; the EAS project is `@waeil/agape-bible` (`app.json`,
`eas.json`). EAS uploads only this folder (`../.easignore`) and counts the build numbers.

```bash
npm run release-check
```

checks what the stores ask for: permissions, privacy policy, contact email, listing lengths, screenshots and graphics.
**[`store/README.md`](store/README.md)** goes through publishing step by step: builds, uploads, the store forms
(App Privacy, Data safety, age rating), the review notes and content rights.

```bash
npx eas-cli@latest build --platform all --profile production
```

`preview` instead of `production` makes an APK to install on Android phones directly, for testing. `ios/` and
`android/` are generated by the build. Do not create or edit them by hand.

## Layout

| Path | What |
|---|---|
| `src/app/(tabs)/` | Bible, Readings, Agpeya, Ask, More |
| `src/app/` | verse and chapter explanations, share, search, saved, plan, library, dictionary, settings, profile, login, about |
| `src/components/` | the HTML renderer for explanations, the verse sheet, the share card, icons, UI parts |
| `src/engine/` | the Bible Helper, Coptic calendar and readings (the website's `lib/` modules plus a small adapter) |
| `src/lib/` | data loading and offline cache, settings and saved data (`store.ts`), accounts (`auth.ts`), audio, strings |
| `scripts/make-icons.js` | rebuilds the app icon, Android adaptive icons and splash from `tools/icon/holy-bible-tile.png` |
