import React, { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { ArrowLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../../lib/firebase';
import { normalizeAspect } from '../../lib/aspect';
import { DEFAULT_AVATAR_ID, getAvatarById } from '../../data/avatars';
import type { UserDownload, UserProfile } from '../../types/models';
import { RatioImage } from '../../components/RatioImage';
import { VerifiedBadge } from '../../components/VerifiedBadge';

export function AdminUsersTab() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [userDownloads, setUserDownloads] = useState<UserDownload[]>([]);
  const [downloadsLoading, setDownloadsLoading] = useState(false);
  const [downloadsError, setDownloadsError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc')));
      setUsers(
        snap.docs.map((d) => {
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
        handleFirestoreError(err, OperationType.LIST, 'users');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openUserDownloads = async (user: UserProfile) => {
    if (!db) return;
    setSelectedUser(user);
    setDownloadsLoading(true);
    setDownloadsError(null);
    const path = `users/${user.uid}/downloads`;
    try {
      const snap = await getDocs(
        query(collection(db, 'users', user.uid, 'downloads'), orderBy('downloadedAt', 'desc')),
      );
      setUserDownloads(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            fileId: String(data.fileId ?? d.id),
            title: String(data.title ?? 'Untitled'),
            previewImageUrl: String(data.previewImageUrl ?? ''),
            aspect: normalizeAspect(data.aspect),
            downloadedAt: data.downloadedAt ?? null,
            times: typeof data.times === 'number' ? data.times : 1,
          };
        }),
      );
    } catch (err) {
      setDownloadsError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setDownloadsLoading(false);
    }
  };

  if (selectedUser) {
    const avatar = getAvatarById(selectedUser.avatarId);
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedUser(null)}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-2 -ml-2 text-xs font-semibold text-[#2563EB] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>All Users</span>
        </button>

        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-4 flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border border-[#E5EAF2] shrink-0">
            {avatar.render()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-[#0F172A] truncate">{selectedUser.name}</h2>
              {selectedUser.role === 'admin' && (
                <VerifiedBadge variant="red-animated" size={15} showText />
              )}
            </div>
            <p className="text-xs text-[#64748B] truncate">{selectedUser.email}</p>
            <p className="text-[11px] font-medium text-[#2563EB] tabular-nums mt-0.5">
              {selectedUser.downloadCount} unique files downloaded
            </p>
          </div>
        </div>

        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] px-1">
          Download History
        </h3>

        {downloadsLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-20 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
            ))}
          </div>
        ) : downloadsError ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 text-center">
            <p className="text-xs font-semibold text-[#DC2626]">{downloadsError}</p>
          </div>
        ) : userDownloads.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
            <p className="text-sm font-semibold text-[#0F172A]">No downloads recorded</p>
            <p className="mt-1 text-xs text-[#64748B]">This user hasn&apos;t downloaded any PLP files yet.</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden animate-fade-in">
            {userDownloads.map((item) => {
              const dateStr =
                item.downloadedAt && typeof item.downloadedAt.toDate === 'function'
                  ? item.downloadedAt.toDate().toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Recent';
              return (
                <div key={item.fileId} className="p-3 flex items-center gap-3">
                  <div className="w-16 shrink-0">
                    <RatioImage
                      src={item.previewImageUrl}
                      alt={item.title}
                      aspect={item.aspect}
                      className="rounded-xl border border-[#E5EAF2]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] truncate">{item.title}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">{dateStr}</p>
                    <p className="text-xs font-semibold text-[#2563EB] tabular-nums mt-0.5">
                      {item.times} {item.times === 1 ? 'time' : 'times'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-[#0F172A]">Users &amp; Download Logs</h2>
        <p className="text-xs text-[#64748B]">Tap any user to inspect their downloaded files.</p>
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search users by name or email..."
          aria-label="Search users"
          className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-white text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-18 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">{errorMsg}</p>
          <button
            type="button"
            onClick={loadUsers}
            className="mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">No users match</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden animate-fade-in">
          {filteredUsers.map((user) => {
            const avatar = getAvatarById(user.avatarId);
            return (
              <button
                key={user.uid}
                type="button"
                onClick={() => openUserDownloads(user)}
                className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                  {avatar.render()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-[#0F172A] truncate">{user.name}</p>
                    {user.role === 'admin' ? (
                      <VerifiedBadge variant="red-animated" size={14} showText />
                    ) : (
                      <span className="text-[11px] font-medium text-[#64748B]">· User</span>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] truncate">{user.email}</p>
                  <p className="text-[11px] font-medium text-[#2563EB] tabular-nums mt-0.5">
                    {user.downloadCount} downloaded
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
