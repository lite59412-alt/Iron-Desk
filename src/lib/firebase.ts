import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyCrgkyFawhE4fzX-I9ZnLcAc_wUqMhv2fM',
  authDomain: 'iron-desk-84232.firebaseapp.com',
  projectId: 'iron-desk-84232',
  storageBucket: 'iron-desk-84232.firebasestorage.app',
  messagingSenderId: '800137215368',
  appId: '1:800137215368:web:8d53c0355a6490088dce3d',
  measurementId: 'G-7E35PQ1DPR',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  });
} catch {
  try {
    firestoreInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentSingleTabManager({ forceOwnership: false }),
      }),
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
    });
  } catch {
    try {
      firestoreInstance = initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      });
    } catch {
      firestoreInstance = getFirestore(app);
    }
  }
}

export const db = firestoreInstance;
export const auth = getAuth(app);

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

function buildErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  return {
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
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.warn('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFirestoreErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code);
  }
  return '';
}

export function isPermissionDeniedError(error: unknown): boolean {
  const code = getFirestoreErrorCode(error);
  const message = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    message.toLowerCase().includes('missing or insufficient permissions')
  );
}

export function isFirestoreUnavailableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code = getFirestoreErrorCode(error);
  return (
    code === 'unavailable' ||
    message.includes('code=unavailable') ||
    message.toLowerCase().includes('client is offline') ||
    message.toLowerCase().includes('could not reach cloud firestore')
  );
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'appConfig', 'settings'));
    return true;
  } catch (error) {
    const code = getFirestoreErrorCode(error);
    // permission-denied or not-found confirms Firestore backend is reachable.
    if (code === 'permission-denied' || code === 'not-found') {
      return true;
    }
    if (isFirestoreUnavailableError(error)) {
      connectionTested = false;
      console.warn('Firestore backend temporarily unavailable; will retry when online.');
      return false;
    }
    return true;
  }
}
