import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();

const isEmbeddedContext = (() => {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
})();

export const auth = (() => {
  try {
    return initializeAuth(app, {
      persistence: isEmbeddedContext
        ? [browserSessionPersistence, inMemoryPersistence]
        : [browserLocalPersistence, browserSessionPersistence, inMemoryPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
})();
export const googleProvider = new GoogleAuthProvider();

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
  const rawMessage = error instanceof Error ? error.message : String(error || 'Database request failed');
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (import.meta.env.DEV) {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  } else {
    console.error(
      'Firestore Error:',
      JSON.stringify({
        operationType,
        path,
        error: rawMessage.slice(0, 160),
      })
    );
  }

  const lower = rawMessage.toLowerCase();
  let friendly = rawMessage;
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    const signedEmail = auth.currentUser?.email;
    if (!auth.currentUser) {
      friendly =
        'Permission denied (session not active). Please sign in with an authorized account or refresh the page.';
    } else if (!auth.currentUser.emailVerified) {
      friendly = `Permission denied (Google email ${signedEmail || ''} is not verified). Please sign in with a verified Google account or refresh the page.`;
    } else {
      friendly = `Permission denied for ${signedEmail || 'current account'}. Please sign in with an authorized account or refresh the page.`;
    }
  } else if (lower.includes('resource-exhausted') || lower.includes('maximum') || lower.includes('exceeds the maximum')) {
    friendly = 'Upload size is too large for one item. Please use smaller compressed photos.';
  } else if (lower.includes('quota exceeded')) {
    friendly = 'Daily database quota limit reached. Please try again tomorrow.';
  } else if (lower.includes('unavailable') || lower.includes('client is offline') || lower.includes('network')) {
    friendly = 'Connection interrupted. Please check your internet connection and try again.';
  }

  throw new Error(friendly);
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase configuration check failed: client is offline.');
      return false;
    }
    return true;
  }
}

let memorySessionId = '';

export function getSessionId(): string {
  const key = 'zenova_session_id';
  try {
    let existing = sessionStorage.getItem(key);
    if (!existing) {
      existing = 'zm-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessionStorage.setItem(key, existing);
    }
    memorySessionId = existing;
    return existing;
  } catch {
    if (!memorySessionId) {
      memorySessionId = 'zm-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }
    return memorySessionId;
  }
}
