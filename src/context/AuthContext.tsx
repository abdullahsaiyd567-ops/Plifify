import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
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
  const [profileError, setProfileError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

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
    let creatingDoc = false;
    let didUpdateLastLogin = false;
    const userPath = `users/${activeUser.uid}`;
    const userRef = doc(activeDb, 'users', activeUser.uid);

    setProfileError(null);

    const unsubscribeDoc = onSnapshot(
      userRef,
      (docSnap) => {
        if (cancelled) return;

        if (!docSnap.exists()) {
          if (creatingDoc) return;
          creatingDoc = true;
          const fallbackName =
            activeUser.displayName?.trim() ||
            activeUser.email?.split('@')[0] ||
            'Plifify Creator';
          void setDoc(userRef, {
            uid: activeUser.uid,
            name: fallbackName.slice(0, 80),
            email: (activeUser.email || '').slice(0, 160),
            avatarId: DEFAULT_AVATAR_ID,
            role: 'user',
            downloadCount: 0,
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          }).catch((err) => {
            if (cancelled) return;
            setProfileError('Could not initialize your account profile. Please retry.');
            setProfileReady(true);
            try {
              handleFirestoreError(err, OperationType.WRITE, userPath);
            } catch {
              // Error logged with structured context; surfaced via UI retry state
            }
          });
          return;
        }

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
        setProfileReady(true);

        if (!didUpdateLastLogin) {
          didUpdateLastLogin = true;
          void updateDoc(userRef, {
            email: (activeUser.email || data.email || '').slice(0, 160),
            lastLoginAt: serverTimestamp(),
          }).catch(() => {
            // Background login timestamp update; non-blocking
          });
        }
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

    return () => {
      cancelled = true;
      unsubscribeDoc();
    };
  }, [firebaseUser, retryToken]);

  const retryProfile = useCallback(() => {
    setRetryToken((n) => n + 1);
  }, []);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
  }, []);

  const loading = !authReady || !profileReady;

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
