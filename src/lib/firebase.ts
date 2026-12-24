import {getApps, initializeApp} from 'firebase/app';
import {connectAuthEmulator, getAuth, GoogleAuthProvider} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const useFirebaseEmulators =
  import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

const emulatorProjectId =
  (import.meta.env.VITE_FIREBASE_EMULATOR_PROJECT_ID as string | undefined)?.trim() ||
  'demo-saaftrack-qa';

const effectiveFirebaseConfig = useFirebaseEmulators
  ? {
      apiKey: 'demo-saaftrack-emulator-key',
      authDomain: 'localhost',
      projectId: emulatorProjectId,
      appId: '1:000000000000:web:saaftrack-emulator',
    }
  : firebaseConfig;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(effectiveFirebaseConfig);

/* Explicit database ID required for AI Studio provisioned Firestore Enterprise database in non-emulator mode */
export const db = useFirebaseEmulators
  ? getFirestore(app)
  : getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

const globalForEmulator = globalThis as typeof globalThis & {
  __SAAFTRACK_EMULATORS_CONNECTED__?: boolean;
};

if (useFirebaseEmulators && !globalForEmulator.__SAAFTRACK_EMULATORS_CONNECTED__) {
  const authEmulatorUrl =
    (import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL as string | undefined)?.trim() ||
    'http://127.0.0.1:9099';
  const firestoreHost =
    (import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST as string | undefined)?.trim() ||
    '127.0.0.1';
  const firestorePort = Number(
    (import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT as string | undefined)?.trim() || '8080'
  );

  connectAuthEmulator(auth, authEmulatorUrl, {disableWarnings: true});
  connectFirestoreEmulator(db, firestoreHost, firestorePort);
  globalForEmulator.__SAAFTRACK_EMULATORS_CONNECTED__ = true;
}

export const FIREBASE_PROJECT_INFO = {
  projectId: effectiveFirebaseConfig.projectId,
  databaseId: useFirebaseEmulators ? '(default)' : firebaseConfig.firestoreDatabaseId,
  authDomain: effectiveFirebaseConfig.authDomain,
  usingEmulators: useFirebaseEmulators,
};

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export async function testFirestoreConnection(): Promise<'connected' | 'offline' | 'permission_denied'> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client appears offline.');
      return 'offline';
    }
    if (message.toLowerCase().includes('permission') || message.includes('PERMISSION_DENIED')) {
      /* Default-deny rules block /test/connection, confirming the backend responded online */
      return 'permission_denied';
    }
    return 'connected';
  }
}

void testFirestoreConnection();
