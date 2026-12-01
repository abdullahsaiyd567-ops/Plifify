import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_AVATAR_ID } from '../data/avatars';
import type { UserProfile } from '../types/models';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  profileError: string | null;
  retryProfile: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSplashMinElapsed(true);
    }, 820);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      setProfileReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileError(null);
        setProfileReady(true);
      } else {
        setProfileReady(false);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!firebaseUser || !db) return;

    const activeUser = firebaseUser;
    const activeDb = db;
    let cancelled = false;
    let unsubscribeDoc: (() => void) | null = null;
    const userPath = `users/${activeUser.uid}`;
    const userRef = doc(activeDb, 'users', activeUser.uid);

    async function syncAndSubscribe() {
      try {
        setProfileError(null);
        const snap = await getDoc(userRef);
        if (cancelled) return;

        if (!snap.exists()) {
          const fallbackName =
            activeUser.displayName?.trim() ||
            activeUser.email?.split('@')[0] ||
            'Plifify Creator';
          await setDoc(userRef, {
            uid: activeUser.uid,
            name: fallbackName.slice(0, 80),
            email: (activeUser.email || '').slice(0, 160),
            avatarId: DEFAULT_AVATAR_ID,
            role: 'user',
            downloadCount: 0,
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          });
        } else {
          await updateDoc(userRef, {
            email: (activeUser.email || snap.data().email || '').slice(0, 160),
            lastLoginAt: serverTimestamp(),
          });
        }

        if (cancelled) return;

        unsubscribeDoc = onSnapshot(
          userRef,
          (docSnap) => {
            if (cancelled) return;
            if (docSnap.exists()) {
              const data = docSnap.data();
              setProfile({
                uid: data.uid ?? activeUser.uid,
                name: data.name ?? 'Creator',
                email: data.email ?? activeUser.email ?? '',
                avatarId: data.avatarId ?? DEFAULT_AVATAR_ID,
                role: data.role === 'admin' ? 'admin' : 'user',
                downloadCount: typeof data.downloadCount === 'number' ? data.downloadCount : 0,
                createdAt: data.createdAt ?? null,
                lastLoginAt: data.lastLoginAt ?? null,
              });
            }
            setProfileReady(true);
          },
          (err) => {
            if (cancelled) return;
            setProfileError('Could not load your profile. Please retry.');
            setProfileReady(true);
            try {
              handleFirestoreError(err, OperationType.GET, userPath);
            } catch {
              // Error logged with structured context; surfaced via UI retry state
            }
          },
        );
      } catch (err) {
        if (cancelled) return;
        setProfileError('Could not initialize your account profile. Please retry.');
        setProfileReady(true);
        try {
          handleFirestoreError(err, OperationType.WRITE, userPath);
        } catch {
          // Error logged with structured context; surfaced via UI retry state
        }
      }
    }

    void syncAndSubscribe();

    return () => {
      cancelled = true;
      if (unsubscribeDoc) {
        unsubscribeDoc();
      }
    };
  }, [firebaseUser, retryToken]);

  const retryProfile = useCallback(() => {
    setRetryToken((n) => n + 1);
  }, []);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
  }, []);

  const loading = !authReady || !profileReady || !splashMinElapsed;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        profileError,
        retryProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
