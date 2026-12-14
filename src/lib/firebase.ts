import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore/lite';
import { validateFirebaseConfig, type FirebaseClientConfig } from '../domain/sync';

const CUSTOM_CONFIG_KEY = 'trainheavy_custom_firebase_config_v1';

export type FirebaseConfigSource = 'custom' | 'env' | 'none';

export interface ActiveFirebaseConfigInfo {
  config: FirebaseClientConfig | null;
  source: FirebaseConfigSource;
}

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
  config: FirebaseClientConfig;
}

function readEnvConfig(): FirebaseClientConfig | null {
  return validateFirebaseConfig({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  });
}

export function readCustomFirebaseConfig(): FirebaseClientConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CUSTOM_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;
    return validateFirebaseConfig(parsed);
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig(): ActiveFirebaseConfigInfo {
  const custom = readCustomFirebaseConfig();
  if (custom) {
    return { config: custom, source: 'custom' };
  }
  const env = readEnvConfig();
  if (env) {
    return { config: env, source: 'env' };
  }
  return { config: null, source: 'none' };
}

export function isFirebaseConfigured(): boolean {
  return getActiveFirebaseConfig().config !== null;
}

let servicesPromise: Promise<FirebaseServices | null> | null = null;
let currentApp: FirebaseApp | null = null;

export async function resetFirebaseInstance(): Promise<void> {
  servicesPromise = null;
  if (currentApp) {
    try {
      const { deleteApp } = await import('firebase/app');
      await deleteApp(currentApp);
    } catch {
      // Ignore cleanup errors if app was already deleted
    }
    currentApp = null;
  }
}

export async function saveCustomFirebaseConfig(
  input: Partial<FirebaseClientConfig>,
): Promise<FirebaseClientConfig | null> {
  const valid = validateFirebaseConfig(input);
  if (!valid) return null;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(CUSTOM_CONFIG_KEY, JSON.stringify(valid));
  }
  await resetFirebaseInstance();
  return valid;
}

export async function clearCustomFirebaseConfig(): Promise<void> {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(CUSTOM_CONFIG_KEY);
  }
  await resetFirebaseInstance();
}

/**
 * Lazily loads and initializes Firebase Auth (with IndexedDB persistence for iOS PWA reliability)
 * and Cloud Firestore. Returns null when Firebase is not configured.
 */
export function getFirebaseServices(): Promise<FirebaseServices | null> {
  if (servicesPromise) return servicesPromise;

  const { config } = getActiveFirebaseConfig();
  if (!config) {
    return Promise.resolve(null);
  }

  servicesPromise = (async () => {
    const [appMod, authMod, firestoreMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore/lite'),
    ]);

    const existing = appMod.getApps().find((a) => a.name === 'trainheavy');
    const app = existing ?? appMod.initializeApp(config, 'trainheavy');
    currentApp = app;

    let auth: Auth;
    try {
      auth = authMod.initializeAuth(app, {
        persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence],
      });
    } catch {
      auth = authMod.getAuth(app);
    }

    const firestore = firestoreMod.getFirestore(app);
    return { app, auth, firestore, config };
  })();

  return servicesPromise;
}
