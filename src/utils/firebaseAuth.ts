import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth';

export const FIREBASE_WEB_CONFIG = {
  apiKey: 'AIzaSyBcQN2gPZFPD0MvzxjIMpITGQIiIAVJ4co',
  authDomain: 'artha-finance-b57c4.firebaseapp.com',
  projectId: 'artha-finance-b57c4',
} as const;

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_WEB_CONFIG);
  }
  cachedAuth = getAuth(cachedApp);
  cachedAuth.languageCode = 'id';
  return cachedAuth;
}

export async function completeFirebaseGoogleRedirect(): Promise<string | null> {
  try {
    const auth = getFirebaseAuth();
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    return await result.user.getIdToken();
  } catch {
    return null;
  }
}

export async function signOutFirebaseAuth(): Promise<void> {
  try {
    if (cachedAuth || getApps().length > 0) {
      await signOut(getFirebaseAuth());
    }
  } catch {
    // Ignore client sign-out errors
  }
}

export async function signInWithFirebaseGoogle(): Promise<
  | { ok: true; idToken: string }
  | { ok: false; cancelled?: boolean; redirected?: boolean; error: string }
> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    return { ok: true, idToken };
  } catch (err: unknown) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';

    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      try {
        await signInWithRedirect(auth, provider);
        return { ok: false, redirected: true, error: 'Mengalihkan ke halaman login Google...' };
      } catch (redirErr) {
        return {
          ok: false,
          error: redirErr instanceof Error ? redirErr.message : 'Gagal membuka login Google.',
        };
      }
    }

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, cancelled: true, error: 'Login Google dibatalkan.' };
    }

    if (code === 'auth/unauthorized-domain') {
      return {
        ok: false,
        error: `Domain ${window.location.hostname} belum ditambahkan di Firebase Authentication > Settings > Authorized domains.`,
      };
    }

    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal masuk dengan Google.',
    };
  }
}
