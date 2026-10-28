// App-wide settings. Values come from mobile/.env (EXPO_PUBLIC_* variables are built into the app);
// every one has a working default, so the app runs in Expo Go with no .env at all.

import { HELPER_URL } from '../engine/modules.generated';
import privacy from './privacy.json';

// Each variable is read by its full name (process.env.EXPO_PUBLIC_…): Expo only builds in names written out like that.
const env = (v: string | undefined, fallback: string): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);

export const CONFIG = {
  /** The website's data files (the agape-bible static site on Render, render.yaml). The app reads everything from here and keeps it offline. */
  apiBase: env(process.env.EXPO_PUBLIC_API_BASE, 'https://agape-bible.onrender.com/api/').replace(/\/?$/, '/'),
  /** The website itself, linked from the share card and the About screen. */
  siteUrl: env(process.env.EXPO_PUBLIC_SITE_URL, 'https://askholybible.com/'),
  /**
   * Store links printed as QR codes on shared verse pictures. They go through the website's app.html, which sends
   * each reader on to the store (public/app.html holds the store addresses), so pictures shared before the App Store
   * number existed keep working.
   */
  iosUrl: env(process.env.EXPO_PUBLIC_IOS_URL, 'https://askholybible.com/app.html?ios'),
  androidUrl: env(process.env.EXPO_PUBLIC_ANDROID_URL, 'https://askholybible.com/app.html?android'),
  /** The privacy policy and support pages (the stores link to them too), made by scripts/make-web-pages.js. */
  privacyUrl: 'https://askholybible.com/privacy.html',
  supportUrl: 'https://askholybible.com/support.html',
  /** The public contact address (privacy policy, support page, store listings): src/lib/privacy.json. */
  contactEmail: privacy.contact,
  /** Accounts and sync (optional): a Supabase project. Without it, the profile lives on this device. */
  supabaseUrl: env(process.env.EXPO_PUBLIC_SUPABASE_URL, '').replace(/\/$/, ''),
  supabaseAnonKey: env(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ''),
  /** Firebase (accounts and churches, Task1 Phase 2): the web app's settings from the Firebase console. These are public identifiers; access is decided by firebase/firestore.rules. */
  firebase: {
    apiKey: env(process.env.EXPO_PUBLIC_FIREBASE_API_KEY, ''),
    authDomain: env(process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN, ''),
    projectId: env(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID, ''),
    storageBucket: env(process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET, ''),
    messagingSenderId: env(process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, ''),
    appId: env(process.env.EXPO_PUBLIC_FIREBASE_APP_ID, ''),
  },
  /**
   * The helper server holding the AI key: by default the online one (../helper/url.txt, helper/server.js); or the
   * project's server.js on this computer, e.g. http://192.168.1.20:3000 while testing on the home network. The Bible Helper's answers are then written by that AI from the stored
   * explanations and verses; without it, or offline, the phone answers from the stored texts by itself.
   * Never put an AI key in the app: everything built into an app can be read by anyone who has it.
   */
  helperUrl: env(process.env.EXPO_PUBLIC_HELPER_URL, HELPER_URL).replace(/\/+$/, ''),
} as const;

export const cloudConfigured = (): boolean => Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
