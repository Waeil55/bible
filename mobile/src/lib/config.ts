// App-wide settings. Values come from mobile/.env (EXPO_PUBLIC_* variables are built into the app);
// every one has a working default, so the app runs in Expo Go with no .env at all.

// Each variable is read by its full name (process.env.EXPO_PUBLIC_…): Expo only builds in names written out like that.
const env = (v: string | undefined, fallback: string): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);

export const CONFIG = {
  /** The website's data files (GitHub Pages). The app reads everything from here and keeps it offline. */
  apiBase: env(process.env.EXPO_PUBLIC_API_BASE, 'https://waeil55.github.io/bible/api/').replace(/\/?$/, '/'),
  /** The website itself, linked from the share card and the About screen. */
  siteUrl: env(process.env.EXPO_PUBLIC_SITE_URL, 'https://waeil55.github.io/bible/'),
  /** Store links printed as QR codes on shared verse pictures (they start working once the app is published). */
  iosUrl: env(process.env.EXPO_PUBLIC_IOS_URL, 'https://apps.apple.com/app/agape-bible/id6700000000'),
  androidUrl: env(process.env.EXPO_PUBLIC_ANDROID_URL, 'https://play.google.com/store/apps/details?id=org.agapecare.bible'),
  /** Accounts and sync (optional): a Supabase project. Without it, the profile lives on this device. */
  supabaseUrl: env(process.env.EXPO_PUBLIC_SUPABASE_URL, '').replace(/\/$/, ''),
  supabaseAnonKey: env(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ''),
} as const;

export const cloudConfigured = (): boolean => Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
