import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { WarningNotice } from '../types/models';
import { useToast } from '../context/ToastContext';

interface MandatoryWarningModalProps {
  uid: string;
  onActiveChange: (hasBlockingWarning: boolean) => void;
}

export function MandatoryWarningModal({ uid, onActiveChange }: MandatoryWarningModalProps) {
  const { showToast } = useToast();
  const [allTargetWarnings, setAllTargetWarnings] = useState<WarningNotice[]>([]);
  const [userTargetWarnings, setUserTargetWarnings] = useState<WarningNotice[]>([]);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set());
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [acknowledging, setAcknowledging] = useState(false);

  const remainingMsRef = useRef<number>(0);
  const lastTickRef = useRef<number | null>(null);

  useEffect(() => {
    if (!db || !uid) return;

    const warningsRef = collection(db, 'warnings');
    const qAll = query(warningsRef, where('target', '==', 'all'));
    const qUser = query(warningsRef, where('targetUid', '==', uid));
    const acksRef = collection(db, 'users', uid, 'warningAcks');

    const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): WarningNotice => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? 'Important Notice'),
        message: String(data.message ?? ''),
        target: data.target === 'user' ? 'user' : 'all',
        targetUid: typeof data.targetUid === 'string' ? data.targetUid : null,
        lockSeconds: typeof data.lockSeconds === 'number' ? data.lockSeconds : 5,
        active: Boolean(data.active),
        createdAt: (data.createdAt as WarningNotice['createdAt']) ?? null,
        createdBy: String(data.createdBy ?? ''),
      };
    };

    const unsubAll = onSnapshot(
      qAll,
      (snap) => {
        setAllTargetWarnings(snap.docs.map(mapDoc));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'warnings');
        } catch {
          // Logged via structured handler
        }
      },
    );

    const unsubUser = onSnapshot(
      qUser,
      (snap) => {
        setUserTargetWarnings(snap.docs.map(mapDoc));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'warnings');
        } catch {
          // Logged via structured handler
        }
      },
    );

    const unsubAcks = onSnapshot(
      acksRef,
      (snap) => {
        setAcknowledgedIds(new Set(snap.docs.map((d) => d.id)));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/warningAcks`);
        } catch {
          // Logged via structured handler
        }
      },
    );

    return () => {
      unsubAll();
      unsubUser();
      unsubAcks();
    };
  }, [uid]);

  const activeWarning = useMemo(() => {
    const merged = new Map<string, WarningNotice>();
    for (const w of allTargetWarnings) merged.set(w.id, w);
    for (const w of userTargetWarnings) merged.set(w.id, w);

    const pending = Array.from(merged.values())
      .filter((w) => w.active && !acknowledgedIds.has(w.id))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        return aTime - bTime;
      });

    return pending[0] ?? null;
  }, [allTargetWarnings, userTargetWarnings, acknowledgedIds]);

  useEffect(() => {
    onActiveChange(Boolean(activeWarning));
  }, [activeWarning, onActiveChange]);

  useEffect(() => {
    if (!activeWarning) return;

    const storageKey = `plifify_warn_rem_${uid}_${activeWarning.id}`;
    const maxMs = Math.max(1, Math.min(3600, activeWarning.lockSeconds)) * 1000;

    let initialMs = maxMs;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= maxMs) {
          initialMs = parsed;
        }
      }
    } catch {
      // Ignore storage access errors
    }

    remainingMsRef.current = initialMs;
    setRemainingMs(initialMs);
    lastTickRef.current = document.visibilityState === 'visible' ? Date.now() : null;

    const persistRemaining = (ms: number) => {
      try {
        window.localStorage.setItem(storageKey, String(Math.max(0, Math.round(ms))));
      } catch {
        // Ignore storage errors
      }
    };

    persistRemaining(initialMs);

    const syncElapsed = () => {
      if (document.visibilityState !== 'visible') {
        lastTickRef.current = null;
        return;
      }
      const now = Date.now();
      if (lastTickRef.current !== null) {
        const delta = Math.max(0, now - lastTickRef.current);
        const next = Math.max(0, remainingMsRef.current - delta);
        remainingMsRef.current = next;
        setRemainingMs(next);
        persistRemaining(next);
      }
      lastTickRef.current = now;
    };

    const intervalId = window.setInterval(syncElapsed, 200);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (lastTickRef.current !== null) {
          const delta = Math.max(0, Date.now() - lastTickRef.current);
          const next = Math.max(0, remainingMsRef.current - delta);
          remainingMsRef.current = next;
          setRemainingMs(next);
          persistRemaining(next);
        }
        lastTickRef.current = null;
      } else {
        lastTickRef.current = Date.now();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const lockedUrl = window.location.href;

    const handlePopState = () => {
      window.history.pushState({ plififyWarningLock: true }, '', lockedUrl);
    };

    window.history.pushState({ plififyWarningLock: true }, '', lockedUrl);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('popstate', handlePopState);

    return () => {
      persistRemaining(remainingMsRef.current);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [activeWarning, uid]);

  if (!activeWarning) return null;

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const canClose = remainingSeconds <= 0 && !acknowledging;

  const handleAcknowledge = async () => {
    if (!canClose || !db) return;
    setAcknowledging(true);
    const ackPath = `users/${uid}/warningAcks/${activeWarning.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'warningAcks', activeWarning.id), {
        warningId: activeWarning.id,
        acknowledgedAt: serverTimestamp(),
      });
      try {
        window.localStorage.removeItem(`plifify_warn_rem_${uid}_${activeWarning.id}`);
      } catch {
        // Ignore storage error
      }
    } catch (error) {
      showToast('Could not save confirmation. Please try again.', 'error');
      try {
        handleFirestoreError(error, OperationType.CREATE, ackPath);
      } catch {
        // Logged via structured error handler
      }
    } finally {
      setAcknowledging(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="mandatory-warning-title"
      aria-describedby="mandatory-warning-message"
      className="absolute inset-0 z-[80] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-5"
    >
      <div className="w-full max-w-[360px] bg-white rounded-[20px] border border-[#E5EAF2] p-6 shadow-2xl animate-fade-in">
        <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>

        <h2 id="mandatory-warning-title" className="text-lg font-bold text-[#0F172A] leading-snug">
          {activeWarning.title}
        </h2>

        <p
          id="mandatory-warning-message"
          className="mt-2.5 text-sm text-[#475569] leading-relaxed whitespace-pre-line max-h-[240px] overflow-y-auto frame-scroll"
        >
          {activeWarning.message}
        </p>

        <div
          aria-live="polite"
          className="mt-5 flex items-center gap-2 rounded-xl bg-[#F7F9FC] border border-[#E5EAF2] px-3.5 py-2.5 text-xs font-medium text-[#475569]"
        >
          <Clock className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
          <span className="tabular-nums">
            {remainingSeconds > 0
              ? `You can close this in ${remainingSeconds}s`
              : 'You can now close this notice.'}
          </span>
        </div>

        <button
          type="button"
          disabled={!canClose}
          onClick={handleAcknowledge}
          className="mt-4 w-full min-h-[48px] rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          {acknowledging && (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          )}
          <span>{remainingSeconds > 0 ? `Close (${remainingSeconds}s)` : 'Close'}</span>
        </button>
      </div>
    </div>
  );
}
