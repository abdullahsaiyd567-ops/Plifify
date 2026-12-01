import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

type AppletConfigModule = { default?: Partial<FirebaseRuntimeConfig> };

const configModules = import.meta.glob<AppletConfigModule>('/firebase-applet-config.json', {
  eager: true,
});
const appletConfig: Partial<FirebaseRuntimeConfig> =
  Object.values(configModules)[0]?.default ?? {};

function resolveConfig(): {
  config: FirebaseRuntimeConfig | null;
  missingFields: string[];
} {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || appletConfig.apiKey || '').trim();
  const authDomain = (
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    appletConfig.authDomain ||
    ''
  ).trim();
  const projectId = (
    import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    appletConfig.projectId ||
    ''
  ).trim();
  const storageBucket = (
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    appletConfig.storageBucket ||
    ''
  ).trim();
  const messagingSenderId = (
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    appletConfig.messagingSenderId ||
    ''
  ).trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID || appletConfig.appId || '').trim();
  const measurementId = (
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ||
    appletConfig.measurementId ||
    ''
  ).trim();
  const firestoreDatabaseId = (
    import.meta.env.VITE_FIREBASE_DATABASE_ID ||
    appletConfig.firestoreDatabaseId ||
    ''
  ).trim();

  const missingFields: string[] = [];
  if (!apiKey) missingFields.push('VITE_FIREBASE_API_KEY');
  if (!authDomain) missingFields.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!projectId) missingFields.push('VITE_FIREBASE_PROJECT_ID');
  if (!appId) missingFields.push('VITE_FIREBASE_APP_ID');

  if (missingFields.length > 0) {
    return { config: null, missingFields };
  }

  return {
    config: {
      apiKey,
      authDomain,
      projectId,
      storageBucket: storageBucket || undefined,
      messagingSenderId: messagingSenderId || undefined,
      appId,
      measurementId: measurementId || undefined,
      firestoreDatabaseId: firestoreDatabaseId || undefined,
    },
    missingFields: [],
  };
}

const resolved = resolveConfig();

export const firebaseConfigMissingFields = resolved.missingFields;
export const isFirebaseConfigured = resolved.config !== null;

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let initError: string | null = null;

if (resolved.config) {
  try {
    firebaseApp =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: resolved.config.apiKey,
            authDomain: resolved.config.authDomain,
            projectId: resolved.config.projectId,
            storageBucket: resolved.config.storageBucket,
            messagingSenderId: resolved.config.messagingSenderId,
            appId: resolved.config.appId,
            measurementId: resolved.config.measurementId,
          });
    firebaseAuth = getAuth(firebaseApp);
    firestoreDb = resolved.config.firestoreDatabaseId
      ? getFirestore(firebaseApp, resolved.config.firestoreDatabaseId)
      : getFirestore(firebaseApp);
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Failed to initialize Firebase SDK.';
  }
}

export const app = firebaseApp;
export const auth = firebaseAuth;
export const db = firestoreDb;
export const firebaseInitError = initError;

export async function testConnection(): Promise<void> {
  if (!firestoreDb) return;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (firestoreDb) {
  void testConnection();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth?.currentUser?.uid,
      email: firebaseAuth?.currentUser?.email,
      emailVerified: firebaseAuth?.currentUser?.emailVerified,
      isAnonymous: firebaseAuth?.currentUser?.isAnonymous,
      tenantId: firebaseAuth?.currentUser?.tenantId,
      providerInfo:
        firebaseAuth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyFirestoreMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code ?? '';

  if (code === 'permission-denied' || raw.includes('Missing or insufficient permissions')) {
    return 'You do not have permission to perform this action.';
  }
  if (code === 'unavailable' || raw.includes('client is offline')) {
    return 'Connection unavailable. Check your internet connection and retry.';
  }
  if (code === 'resource-exhausted' || raw.includes('Quota exceeded')) {
    return 'Daily database quota exceeded. Please try again later.';
  }
  if (code === 'not-found') {
    return 'The requested item was not found.';
  }
  if (code === 'failed-precondition' || raw.includes('requires an index')) {
    return 'Database index is still preparing. Please try again shortly.';
  }
  return 'Something went wrong while loading data. Please try again.';
}
