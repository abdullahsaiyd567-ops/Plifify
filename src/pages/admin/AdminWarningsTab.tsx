import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Bell, Power, RefreshCw, Search, Send, Trash2, Check } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../../lib/firebase';
import { DEFAULT_AVATAR_ID, getAvatarById } from '../../data/avatars';
import type { UserProfile, WarningNotice, WarningTarget } from '../../types/models';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function AdminWarningsTab() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [warnings, setWarnings] = useState<WarningNotice[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<WarningTarget>('all');
  const [selectedUid, setSelectedUid] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [lockSeconds, setLockSeconds] = useState('10');
  const [sending, setSending] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WarningNotice | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [warnSnap, usersSnap] = await Promise.all([
        getDocs(query(collection(db, 'warnings'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'users'), orderBy('name', 'asc'))),
      ]);

      setWarnings(
        warnSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            message: String(data.message ?? ''),
            target: data.target === 'user' ? 'user' : 'all',
            targetUid: typeof data.targetUid === 'string' ? data.targetUid : null,
            lockSeconds: typeof data.lockSeconds === 'number' ? data.lockSeconds : 10,
            active: Boolean(data.active),
            createdAt: data.createdAt ?? null,
            createdBy: String(data.createdBy ?? ''),
          };
        }),
      );

      setUsers(
        usersSnap.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid ?? d.id),
            name: String(data.name ?? 'User'),
            email: String(data.email ?? ''),
            avatarId: String(data.avatarId ?? DEFAULT_AVATAR_ID),
            role: data.role === 'admin' ? 'admin' : 'user',
            downloadCount: typeof data.downloadCount === 'number' ? data.downloadCount : 0,
            createdAt: data.createdAt ?? null,
            lastLoginAt: data.lastLoginAt ?? null,
          };
        }),
      );
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, 'warnings');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const userLookup = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    for (const u of users) map[u.uid] = u;
    return map;
  }, [users]);

  const matchingUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users.slice(0, 8);
    return users
      .filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [users, userSearch]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !firebaseUser || sending) return;

    const trimmedTitle = title.trim();
    const trimmedMessage = message.trim();
    const parsedLock = Number(lockSeconds);

    if (!trimmedTitle || trimmedTitle.length > 120) {
      showToast('Title must be 1–120 characters.', 'error');
      return;
    }
    if (!trimmedMessage || trimmedMessage.length > 2000) {
      showToast('Message must be 1–2000 characters.', 'error');
      return;
    }
    if (target === 'user' && !selectedUid) {
      showToast('Please pick a target user.', 'error');
      return;
    }
    if (!Number.isInteger(parsedLock) || parsedLock < 1 || parsedLock > 3600) {
      showToast('Lock duration must be a whole number between 1 and 3600 seconds.', 'error');
      return;
    }

    setSending(true);
    try {
      await addDoc(collection(db, 'warnings'), {
        title: trimmedTitle,
        message: trimmedMessage,
        target,
        targetUid: target === 'user' ? selectedUid : '',
        lockSeconds: parsedLock,
        active: true,
        createdAt: serverTimestamp(),
        createdBy: firebaseUser.uid,
      });
      showToast('Warning notice sent.', 'success');
      setTitle('');
      setMessage('');
      setSelectedUid('');
      setUserSearch('');
      setLockSeconds('10');
      await loadData();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.CREATE, 'warnings');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setSending(false);
    }
  };

  const handleToggleActive = async (warning: WarningNotice) => {
    if (!db || togglingId) return;
    setTogglingId(warning.id);
    try {
      await updateDoc(doc(db, 'warnings', warning.id), {
        active: !warning.active,
      });
      showToast(warning.active ? 'Warning deactivated.' : 'Warning reactivated.', 'success');
      await loadData();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `warnings/${warning.id}`);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!db || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'warnings', deleteTarget.id));
      showToast('Warning deleted.', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.DELETE, `warnings/${deleteTarget.id}`);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-[#0F172A]">Warning &amp; Notice Sender</h2>
        <p className="text-xs text-[#64748B]">
          Send mandatory timed notices that users must wait to acknowledge.
        </p>
      </div>

      {/* Send Warning Form */}
      <form
        onSubmit={handleSend}
        className="bg-white rounded-2xl border border-[#E5EAF2] p-4 space-y-3.5 shadow-2xs"
      >
        <div>
          <label htmlFor="warn-title" className="block text-xs font-semibold text-[#0F172A] mb-1">
            Notice Title *
          </label>
          <input
            id="warn-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Important Community Update"
            maxLength={120}
            required
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
          />
        </div>

        <div>
          <label htmlFor="warn-msg" className="block text-xs font-semibold text-[#0F172A] mb-1">
            Message *
          </label>
          <textarea
            id="warn-msg"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write the message users must read..."
            maxLength={2000}
            required
            className="w-full p-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#0F172A] mb-1.5">Recipient</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTarget('all')}
              className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                target === 'all'
                  ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                  : 'bg-[#F7F9FC] border-[#E5EAF2] text-[#64748B]'
              }`}
            >
              All Users
            </button>
            <button
              type="button"
              onClick={() => setTarget('user')}
              className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                target === 'user'
                  ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                  : 'bg-[#F7F9FC] border-[#E5EAF2] text-[#64748B]'
              }`}
            >
              Specific User
            </button>
          </div>
        </div>

        {target === 'user' && (
          <div className="rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] p-3 space-y-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search user by name or email..."
                aria-label="Search recipient user"
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-[#E5EAF2] bg-white text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="max-h-[160px] overflow-y-auto frame-scroll space-y-1.5">
              {matchingUsers.length === 0 ? (
                <p className="text-xs text-[#64748B] text-center py-2">No users match</p>
              ) : (
                matchingUsers.map((u) => {
                  const isSelected = selectedUid === u.uid;
                  const avatar = getAvatarById(u.avatarId);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => setSelectedUid(u.uid)}
                      className={`w-full min-h-[44px] px-2.5 py-1.5 rounded-lg border flex items-center gap-2.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#EFF6FF] border-[#2563EB]'
                          : 'bg-white border-[#E5EAF2] hover:border-[#BFDBFE]'
                      }`}
                    >
                      <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0">
                        {avatar.render()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate">{u.name}</p>
                        <p className="text-[11px] text-[#64748B] truncate">{u.email}</p>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[#2563EB] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="warn-lock" className="block text-xs font-semibold text-[#0F172A] mb-1">
            Lock Duration (seconds, 1–3600) *
          </label>
          <input
            id="warn-lock"
            type="number"
            min={1}
            max={3600}
            value={lockSeconds}
            onChange={(e) => setLockSeconds(e.target.value)}
            required
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm font-mono-nums"
          />
        </div>

        <button
          type="submit"
          disabled={sending}
          className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
        >
          {sending ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Send className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{sending ? 'Sending Notice...' : 'Send Warning Notice'}</span>
        </button>
      </form>

      {/* Sent Warnings List */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] px-1">
          Sent Warnings
        </h3>

        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-24 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 text-center">
            <p className="text-sm font-semibold text-[#0F172A]">{errorMsg}</p>
            <button
              type="button"
              onClick={loadData}
              className="mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : warnings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
            <Bell className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#0F172A]">No warnings sent yet</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden animate-fade-in">
            {warnings.map((w) => {
              const targetUser = w.targetUid ? userLookup[w.targetUid] : null;
              const recipientLabel =
                w.target === 'all'
                  ? 'All Users'
                  : targetUser
                    ? `${targetUser.name} (${targetUser.email})`
                    : w.targetUid || 'Specific User';
              return (
                <div key={w.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#0F172A] leading-snug">{w.title}</h4>
                      <p className="text-xs text-[#64748B] mt-0.5 truncate">
                        To: {recipientLabel} · {w.lockSeconds}s lock
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        w.active ? 'text-[#15803D]' : 'text-[#64748B]'
                      }`}
                    >
                      {w.active ? '● Active' : 'Inactive'}
                    </span>
                  </div>

                  <p className="text-xs text-[#475569] leading-relaxed line-clamp-3">{w.message}</p>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={togglingId === w.id}
                      onClick={() => handleToggleActive(w)}
                      className="flex-1 min-h-[38px] px-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-xs font-semibold text-[#0F172A] flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Power className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                      <span>{w.active ? 'Deactivate' : 'Activate'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(w)}
                      aria-label={`Delete warning ${w.title}`}
                      className="min-w-[38px] min-h-[38px] px-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] flex items-center justify-center gap-1.5 hover:bg-[#FEE2E2]"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        message="This warning notice will be permanently deleted."
        confirmLabel="Delete Warning"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
