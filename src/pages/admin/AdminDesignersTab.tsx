import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BadgeCheck,
  Check,
  ExternalLink,
  Phone,
  RefreshCw,
  Search,
  ShieldX,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  deleteDesignerPostAndPublishedFile,
  mapDesignerApplication,
  mapDesignerPost,
  mapDesignerProfile,
} from '../../lib/designer';
import { getAvatarById } from '../../data/avatars';
import type {
  Category,
  DesignerApplication,
  DesignerPost,
  DesignerProfile,
  DesignerStatus,
} from '../../types/models';
import { RatioImage } from '../../components/RatioImage';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';

type SubTab = 'designers' | 'posts';
type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

interface MergedDesigner {
  uid: string;
  app: DesignerApplication;
  profile: DesignerProfile | null;
}

interface AdminDesignersTabProps {
  onCountsChange?: (counts: { pendingDesigners: number; pendingPosts: number }) => void;
}

export function AdminDesignersTab({ onCountsChange }: AdminDesignersTabProps) {
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<SubTab>('designers');
  const [designerFilter, setDesignerFilter] = useState<StatusFilter>('pending');
  const [postFilter, setPostFilter] = useState<StatusFilter>('pending');
  const [searchTerm, setSearchTerm] = useState('');

  const [applications, setApplications] = useState<DesignerApplication[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, DesignerProfile>>({});
  const [posts, setPosts] = useState<DesignerPost[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<{
    type: 'designer' | 'post';
    id: string;
    label: string;
  } | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const [deletePostTarget, setDeletePostTarget] = useState<DesignerPost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  const loadAll = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [appsSnap, profilesSnap, postsSnap, catsSnap] = await Promise.all([
        getDocs(query(collection(db, 'designerApplications'), orderBy('createdAt', 'desc'))),
        getDocs(collection(db, 'designerProfiles')),
        getDocs(query(collection(db, 'designerPosts'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'categories'), orderBy('name', 'asc'))),
      ]);

      const mappedApps = appsSnap.docs.map((d) => mapDesignerApplication(d.id, d.data()));
      const pMap: Record<string, DesignerProfile> = {};
      for (const d of profilesSnap.docs) {
        pMap[d.id] = mapDesignerProfile(d.id, d.data());
      }
      const mappedPosts = postsSnap.docs.map(mapDesignerPost);
      const mappedCats: Category[] = catsSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          iconUrl: String(data.iconUrl ?? ''),
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        };
      });

      setApplications(mappedApps);
      setProfilesMap(pMap);
      setPosts(mappedPosts);
      setCategories(mappedCats);

      if (onCountsChange) {
        onCountsChange({
          pendingDesigners: mappedApps.filter((a) => a.status === 'pending').length,
          pendingPosts: mappedPosts.filter((p) => p.status === 'pending').length,
        });
      }
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, 'designerApplications');
      } catch {
        // Structured log
      }
    } finally {
      setLoading(false);
    }
  }, [onCountsChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const mergedDesigners = useMemo<MergedDesigner[]>(() => {
    return applications.map((app) => ({
      uid: app.uid,
      app,
      profile: profilesMap[app.uid] ?? null,
    }));
  }, [applications, profilesMap]);

  const pendingDesignerCount = useMemo(
    () => applications.filter((a) => a.status === 'pending').length,
    [applications],
  );
  const pendingPostCount = useMemo(
    () => posts.filter((p) => p.status === 'pending').length,
    [posts],
  );

  const filteredDesigners = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mergedDesigners.filter((item) => {
      const matchesStatus =
        designerFilter === 'all' || item.app.status === designerFilter;
      const matchesQuery =
        !q ||
        item.app.name.toLowerCase().includes(q) ||
        item.app.email.toLowerCase().includes(q) ||
        item.app.mobileNumber.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [mergedDesigners, designerFilter, searchTerm]);

  const filteredPosts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesStatus = postFilter === 'all' || post.status === postFilter;
      const matchesQuery =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.authorName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [posts, postFilter, searchTerm]);

  const updateDesignerStatus = async (
    uid: string,
    status: DesignerStatus,
    reviewNote = '',
  ) => {
    if (!db || busyId) return;
    setBusyId(uid);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'designerApplications', uid), {
        status,
        reviewNote: reviewNote.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      if (profilesMap[uid]) {
        batch.update(doc(db, 'designerProfiles', uid), {
          status,
          ...(status !== 'approved' ? { blueVerified: false } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      if (status !== 'approved') {
        try {
          const filesSnap = await getDocs(
            query(
              collection(db, 'files'),
              where('authorId', '==', uid),
              where('postType', '==', 'designer'),
            ),
          );
          if (!filesSnap.empty) {
            const fileBatch = writeBatch(db);
            for (const fDoc of filesSnap.docs) {
              if (categoryNameMap[String(fDoc.data().categoryId ?? '')]) {
                fileBatch.update(fDoc.ref, {
                  authorVerified: false,
                  updatedAt: serverTimestamp(),
                });
              }
            }
            await fileBatch.commit();
          }
        } catch {
          // Non-fatal
        }
      }

      showToast(
        status === 'approved'
          ? 'Designer account approved!'
          : 'Designer application rejected.',
        'success',
      );
      setRejectTarget(null);
      setRejectNote('');
      await loadAll();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `designerApplications/${uid}`);
      } catch {
        // Logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const toggleBlueVerify = async (item: MergedDesigner) => {
    if (!db || busyId || !item.profile) return;
    const nextVerified = !item.profile.blueVerified;
    setBusyId(item.uid);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'designerProfiles', item.uid), {
        blueVerified: nextVerified,
        updatedAt: serverTimestamp(),
      });

      const filesSnap = await getDocs(
        query(
          collection(db, 'files'),
          where('authorId', '==', item.uid),
          where('postType', '==', 'designer'),
        ),
      );
      for (const fDoc of filesSnap.docs) {
        const catId = String(fDoc.data().categoryId ?? '');
        if (categoryNameMap[catId]) {
          batch.update(fDoc.ref, {
            authorVerified: nextVerified,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      showToast(
        nextVerified
          ? `${item.app.name} now has Blue Verify.`
          : `Blue Verify removed from ${item.app.name}.`,
        'success',
      );
      await loadAll();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `designerProfiles/${item.uid}`);
      } catch {
        // Logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const approvePost = async (post: DesignerPost) => {
    if (!db || busyId) return;
    if (!categoryNameMap[post.categoryId]) {
      showToast('Post category no longer exists. Reject or delete this post.', 'error');
      return;
    }

    setBusyId(post.id);
    try {
      const authorProfile = profilesMap[post.authorId];
      if (!authorProfile || authorProfile.status !== 'approved') {
        showToast('Approve the designer account before publishing their post.', 'error');
        setBusyId(null);
        return;
      }

      const targetFileId = post.publishedFileId || post.id;
      const existingFileSnap = await getDoc(doc(db, 'files', targetFileId));
      const alreadyPublished = existingFileSnap.exists();

      const batch = writeBatch(db);
      if (alreadyPublished) {
        batch.update(doc(db, 'files', targetFileId), {
          title: post.title,
          description: post.description,
          categoryId: post.categoryId,
          previewImageUrl: post.previewImageUrl,
          downloadUrl: post.downloadUrl,
          aspect: post.aspect,
          postType: 'designer',
          authorId: post.authorId,
          authorName: authorProfile.name || post.authorName,
          authorAvatarId: authorProfile.avatarId || post.authorAvatarId,
          authorVerified: Boolean(authorProfile.blueVerified),
          authorRole: 'designer',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'files', targetFileId), {
          title: post.title,
          description: post.description,
          categoryId: post.categoryId,
          previewImageUrl: post.previewImageUrl,
          downloadUrl: post.downloadUrl,
          aspect: post.aspect,
          downloadCount: 0,
          postType: 'designer',
          authorId: post.authorId,
          authorName: authorProfile.name || post.authorName,
          authorAvatarId: authorProfile.avatarId || post.authorAvatarId,
          authorVerified: Boolean(authorProfile.blueVerified),
          authorRole: 'designer',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'designerProfiles', post.authorId), {
          postCount: authorProfile.postCount + 1,
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'designerPosts', post.id), {
        status: 'approved',
        reviewNote: '',
        publishedFileId: targetFileId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      showToast('Designer PLP post approved & published!', 'success');
      await loadAll();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.WRITE, `designerPosts/${post.id}`);
      } catch {
        // Logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const rejectPost = async (post: DesignerPost, note: string) => {
    if (!db || busyId) return;
    setBusyId(post.id);
    try {
      const batch = writeBatch(db);
      const publishedId = post.publishedFileId;
      if (publishedId) {
        const pubSnap = await getDoc(doc(db, 'files', publishedId));
        if (pubSnap.exists()) {
          batch.delete(pubSnap.ref);
          const authorProfile = profilesMap[post.authorId];
          if (authorProfile && authorProfile.postCount > 0) {
            batch.update(doc(db, 'designerProfiles', post.authorId), {
              postCount: authorProfile.postCount - 1,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      batch.update(doc(db, 'designerPosts', post.id), {
        status: 'rejected',
        reviewNote: note.trim().slice(0, 300),
        publishedFileId: '',
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      showToast('Post rejected.', 'success');
      setRejectTarget(null);
      setRejectNote('');
      await loadAll();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `designerPosts/${post.id}`);
      } catch {
        // Logged
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectTarget.type === 'designer') {
      await updateDesignerStatus(rejectTarget.id, 'rejected', rejectNote);
    } else {
      const targetPost = posts.find((p) => p.id === rejectTarget.id);
      if (targetPost) {
        await rejectPost(targetPost, rejectNote);
      }
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!deletePostTarget || deletingPost) return;
    setDeletingPost(true);
    try {
      await deleteDesignerPostAndPublishedFile({
        postId: deletePostTarget.id,
        authorId: deletePostTarget.authorId,
        publishedFileId: deletePostTarget.publishedFileId,
      });
      showToast('Designer post permanently removed.', 'success');
      setDeletePostTarget(null);
      await loadAll();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    } finally {
      setDeletingPost(false);
    }
  };

  return (
    <div className="space-y-3.5 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">Designers &amp; Posts</h2>
          <p className="text-xs text-[#64748B]">
            Verify accounts, approve submissions, or remove posts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          aria-label="Refresh designer data"
          className="min-w-[38px] min-h-[38px] rounded-xl bg-white border border-[#E5EAF2] flex items-center justify-center text-[#2563EB]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* Compact Sub-tabs */}
      <div
        role="tablist"
        aria-label="Designer management sections"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EEF2F7] border border-[#E5EAF2]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'designers'}
          onClick={() => setSubTab('designers')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
            subTab === 'designers'
              ? 'bg-white text-[#2563EB] shadow-xs'
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <span>Accounts</span>
          {pendingDesignerCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold tabular-nums">
              {pendingDesignerCount}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'posts'}
          onClick={() => setSubTab('posts')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
            subTab === 'posts'
              ? 'bg-white text-[#2563EB] shadow-xs'
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <span>PLP Posts</span>
          {pendingPostCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold tabular-nums">
              {pendingPostCount}
            </span>
          )}
        </button>
      </div>

      {/* Filter + Search */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['pending', 'approved', 'rejected', 'all'] as StatusFilter[]).map((st) => {
            const active = (subTab === 'designers' ? designerFilter : postFilter) === st;
            const label =
              st === 'pending'
                ? 'Pending'
                : st === 'approved'
                  ? 'Approved'
                  : st === 'rejected'
                    ? 'Rejected'
                    : 'All';
            return (
              <button
                key={st}
                type="button"
                onClick={() =>
                  subTab === 'designers' ? setDesignerFilter(st) : setPostFilter(st)
                }
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#64748B] border-[#E5EAF2] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            );
          })}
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
            placeholder={
              subTab === 'designers'
                ? 'Search name, mobile or email...'
                : 'Search post title or author...'
            }
            className="w-full min-h-[40px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-white text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Reject Note Form */}
      {rejectTarget && (
        <form
          onSubmit={handleConfirmReject}
          className="bg-white rounded-2xl border border-[#FECACA] p-4 space-y-3 shadow-xs animate-sheet-up"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#DC2626] truncate">
              Reject &ldquo;{rejectTarget.label}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectNote('');
              }}
              aria-label="Close rejection note"
              className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#64748B]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            maxLength={300}
            placeholder="Reason / feedback for designer (optional)..."
            className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] text-sm focus:bg-white focus:border-[#DC2626] focus:outline-none"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectNote('');
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#E5EAF2] text-xs font-semibold text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === rejectTarget.id}
              className="min-h-[38px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold disabled:opacity-60"
            >
              Confirm Reject
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-32 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">{errorMsg}</p>
          <button
            type="button"
            onClick={loadAll}
            className="mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : subTab === 'designers' ? (
        filteredDesigners.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
            <p className="text-sm font-semibold text-[#0F172A]">No designer accounts here</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Try switching status filters or refreshing.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden">
            {filteredDesigners.map((item) => {
              const avatar = getAvatarById(item.app.avatarId);
              const isBusy = busyId === item.uid;
              const isApproved = item.app.status === 'approved';
              const blueVerified = Boolean(item.profile?.blueVerified);

              return (
                <div key={item.uid} className="p-3.5 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                      {avatar.render()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-bold text-[#0F172A] truncate">
                          {item.app.name}
                        </p>
                        {blueVerified && <VerifiedBadge variant="blue" size={15} />}
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            item.app.status === 'approved'
                              ? 'text-[#059669]'
                              : item.app.status === 'rejected'
                                ? 'text-[#DC2626]'
                                : 'text-[#D97706]'
                          }`}
                        >
                          · {item.app.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] truncate">{item.app.email}</p>
                      <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1 mt-0.5 font-mono-nums">
                        <Phone className="w-3 h-3 text-[#2563EB]" aria-hidden="true" />
                        <span>{item.app.mobileNumber}</span>
                      </p>
                    </div>
                  </div>

                  {item.app.socialUrl && (
                    <a
                      href={item.app.socialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline break-all"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{item.app.socialUrl}</span>
                    </a>
                  )}

                  {item.app.bio && (
                    <p className="text-xs text-[#475569] leading-relaxed">{item.app.bio}</p>
                  )}

                  {item.profile && isApproved && (
                    <p className="text-[11px] font-medium text-[#64748B] tabular-nums">
                      {item.profile.postCount} posts · {item.profile.followerCount} followers ·{' '}
                      {item.profile.totalDownloads} downloads · {item.profile.profileViewCount} views
                    </p>
                  )}

                  {item.app.reviewNote && item.app.status === 'rejected' && (
                    <p className="text-[11px] text-[#DC2626]">
                      Note: {item.app.reviewNote}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {!isApproved && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateDesignerStatus(item.uid, 'approved', '')}
                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                    )}

                    {isApproved && item.profile && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => toggleBlueVerify(item)}
                        className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors disabled:opacity-60 ${
                          blueVerified
                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                            : 'bg-white border-[#E5EAF2] text-[#0F172A] hover:border-[#2563EB]'
                        }`}
                      >
                        <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{blueVerified ? 'Blue Verified ✓' : 'Blue Verify'}</span>
                      </button>
                    )}

                    {item.app.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectTarget({
                            type: 'designer',
                            id: item.uid,
                            label: item.app.name,
                          });
                          setRejectNote('');
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <ShieldX className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isApproved ? 'Revoke' : 'Reject'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredPosts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">No designer PLP posts here</p>
          <p className="mt-1 text-xs text-[#64748B]">
            Submitted templates from designers will appear here for review.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden">
          {filteredPosts.map((post) => {
            const isBusy = busyId === post.id;
            const authorProfile = profilesMap[post.authorId];
            return (
              <div key={post.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="w-20 shrink-0">
                    <RatioImage
                      src={post.previewImageUrl}
                      alt={post.title}
                      aspect={post.aspect}
                      className="rounded-xl border border-[#E5EAF2]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] leading-snug">
                      {post.title}
                    </p>
                    <div className="flex items-center gap-1 mt-1 text-xs text-[#475569]">
                      <span className="truncate font-semibold">{post.authorName}</span>
                      {authorProfile?.blueVerified && (
                        <VerifiedBadge variant="blue" size={13} />
                      )}
                      <span
                        className={`text-[11px] font-semibold capitalize ${
                          post.status === 'approved'
                            ? 'text-[#059669]'
                            : post.status === 'rejected'
                              ? 'text-[#DC2626]'
                              : 'text-[#D97706]'
                        }`}
                      >
                        · {post.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {categoryNameMap[post.categoryId] ?? 'Unknown category'} · {post.aspect.label}
                    </p>
                    <a
                      href={post.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Inspect PLP Link</span>
                    </a>
                  </div>
                </div>

                {post.description && (
                  <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                    {post.description}
                  </p>
                )}

                {post.reviewNote && post.status === 'rejected' && (
                  <p className="text-[11px] text-[#DC2626]">Note: {post.reviewNote}</p>
                )}

                <div className="flex items-center gap-2 pt-0.5">
                  {post.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => approvePost(post)}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                  )}

                  {post.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectTarget({
                          type: 'post',
                          id: post.id,
                          label: post.title,
                        });
                        setRejectNote('');
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#DC2626] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{post.status === 'approved' ? 'Unpublish' : 'Reject'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeletePostTarget(post)}
                    aria-label={`Remove ${post.title}`}
                    className="min-w-[38px] min-h-[38px] px-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletePostTarget)}
        title={`Remove "${deletePostTarget?.title ?? ''}"?`}
        message="This will permanently delete the designer submission and remove it from Plifify if published."
        confirmLabel="Remove Post"
        destructive
        loading={deletingPost}
        onCancel={() => setDeletePostTarget(null)}
        onConfirm={handleConfirmDeletePost}
      />
    </div>
  );
}
