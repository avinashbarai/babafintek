import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGooglePopup(): Promise<{ user: User; idToken: string }> {
  const credential = await signInWithPopup(auth, googleProvider);
  const idToken = await credential.user.getIdToken();
  return { user: credential.user, idToken };
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await fbSignOut(auth);
  }
}

export async function syncFirebaseUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const profilePath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Member').slice(0, 80),
        email: (user.email || '').slice(0, 120),
        role: 'USER',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function loadWatchlistFromFirestore(uid: string): Promise<string[]> {
  const listPath = `users/${uid}/watchlist`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'watchlist'));
    // Guard client query size limit conceptually while reading user's own watchlist
    return snap.docs.slice(0, 50).map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, listPath);
  }
}

export async function addToWatchlistFirestore(
  uid: string,
  symbol: string,
  exchange: 'NSE' | 'BSE'
): Promise<void> {
  const safeSymbol = symbol.toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 20);
  if (!safeSymbol) return;
  const docPath = `users/${uid}/watchlist/${safeSymbol}`;
  try {
    await setDoc(doc(db, 'users', uid, 'watchlist', safeSymbol), {
      symbol: safeSymbol,
      exchange,
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeFromWatchlistFirestore(uid: string, symbol: string): Promise<void> {
  const safeSymbol = symbol.toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 20);
  if (!safeSymbol) return;
  const docPath = `users/${uid}/watchlist/${safeSymbol}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchlist', safeSymbol));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export { limit };
