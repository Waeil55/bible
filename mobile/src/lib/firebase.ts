// The Firebase connection (accounts, churches, posts). Without settings in mobile/.env the app keeps working
// as before: everything Bible-related never needs it.

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { CONFIG } from './config';

export const firebaseReady = Boolean(CONFIG.firebase.apiKey && CONFIG.firebase.projectId && CONFIG.firebase.appId);

let app: FirebaseApp | null = null;

export function firebaseApp(): FirebaseApp | null {
  if (!firebaseReady) return null;
  if (!app) app = getApps().length ? getApp() : initializeApp(CONFIG.firebase);
  return app;
}

export function db(): Firestore | null {
  const a = firebaseApp();
  return a ? getFirestore(a) : null;
}
