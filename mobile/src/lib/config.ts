// App-wide settings. Values come from mobile/.env (EXPO_PUBLIC_* variables are built into the app);
// every one has a working default, so the app runs in Expo Go with no .env at all.

import { HELPER_URL } from '../engine/modules.generated';

// Each variable is read by its full name (process.env.EXPO_PUBLIC_…): Expo only builds in names written out like that.
const env = (v: string | undefined, fallback: string): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);

export const CONFIG = {
  /** The website's data files (the agape-bible static site on Render, render.yaml). The app reads everything from here and keeps it offline. */
  apiBase: env(process.env.EXPO_PUBLIC_API_BASE, 'https://agape-bible.onrender.com/api/').replace(/\/?$/, '/'),
  /** The website itself, linked from the share card and the About screen. */
  siteUrl: env(process.env.EXPO_PUBLIC_SITE_URL, 'https://agape-bible.onrender.com/'),
  /** Store links printed as QR codes on shared verse pictures (they start working once the app is published). */
  iosUrl: env(process.env.EXPO_PUBLIC_IOS_URL, 'https://apps.apple.com/app/agape-bible/id6700000000'),
  androidUrl: env(process.env.EXPO_PUBLIC_ANDROID_URL, 'https://play.google.com/store/apps/details?id=org.agapecare.bible'),
  /** Accounts and sync (optional): a Supabase project. Without it, the profile lives on this device. */
  supabaseUrl: env(process.env.EXPO_PUBLIC_SUPABASE_URL, '').replace(/\/$/, ''),
  supabaseAnonKey: env(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ''),
  /**
   * The helper server holding the AI key: by default the online one (../helper/url.txt, helper/server.js); or the
   * project's server.js on this computer, e.g. http://192.168.1.20:3000 while testing on the home network. The Bible Helper's answers are then written by that AI from the stored
   * explanations and verses; without it, or offline, the phone answers from the stored texts by itself.
   * Never put an AI key in the app: everything built into an app can be read by anyone who has it.
   */
  helperUrl: env(process.env.EXPO_PUBLIC_HELPER_URL, HELPER_URL).replace(/\/+$/, ''),
} as const;

export const cloudConfigured = (): boolean => Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
