import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FolderOpen,
  Heart,
  RefreshCw,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { db, getFriendlyFirestoreMessage } from '../lib/firebase';
import {
  mapDesignerProfile,
  mapFileDoc,
  recordDesignerProfileView,
  toggleFollowDesigner,
} from '../lib/designer';
import { getAvatarById } from '../data/avatars';
import type { DesignerProfile, PlpFile } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useToast } from '../context/ToastContext';

interface CreatorProfilePageProps {
  creatorUid: string;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export function CreatorProfilePage({
  creatorUid,
  onBack,
  onNavigate,
}: CreatorProfilePageProps) {
  const { firebaseUser, profile: currentUser } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { showToast } = useToast();

  const [creator, setCreator] = useState<DesignerProfile | null>(null);
  const [posts, setPosts] = useState<PlpFile[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    if (!db || !creatorUid) return;
    try {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'files'),
            where('authorId', '==', creatorUid),
            orderBy('createdAt', 'desc'),
          ),
        );
        setPosts(snap.docs.map(mapFileDoc));
      } catch (innerErr) {
        const code = (innerErr as { code?: string })?.code ?? '';
        const msg = innerErr instanceof Error ? innerErr.message : '';
        if (code === 'failed-precondition' || msg.includes('requires an index')) {
          const fallbackSnap = await getDocs(
            query(collection(db, 'files'), where('authorId', '==', creatorUid)),
          );
          setPosts(
            fallbackSnap.docs
              .map(mapFileDoc)
              .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
          );
        } else {
          throw innerErr;
        }
      }
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
    }
  }, [creatorUid]);

  useEffect(() => {
    if (!db || !creatorUid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    const unsubProfile = onSnapshot(
      doc(db, 'designerProfiles', creatorUid),
      (snap) => {
        if (snap.exists()) {
          setCreator(mapDesignerProfile(snap.id, snap.data()));
        } else {
          setCreator(null);
        }
        setLoading(false);
      },
      (err) => {
        setErrorMsg(getFriendlyFirestoreMessage(err));
        setLoading(false);
      },
    );

    void loadPosts();

    let unsubFollow = () => {};
    if (firebaseUser) {
      unsubFollow = onSnapshot(
        doc(db, 'designerProfiles', creatorUid, 'followers', firebaseUser.uid),
        (snap) => {
          setIsFollowing(snap.exists());
        },
        () => {
          setIsFollowing(false);
        },
      );
    }

    return () => {
      unsubProfile();
      unsubFollow();
    };
  }, [creatorUid, firebaseUser, loadPosts]);

  // Record profile view once per visit when viewing someone else's creator profile
  useEffect(() => {
    if (!db || !firebaseUser || !currentUser || !creatorUid) return;
    if (firebaseUser.uid === creatorUid) return;

    let cancelled = false;
    getDoc(doc(db, 'designerProfiles', creatorUid))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        void recordDesignerProfileView(creatorUid, {
          uid: firebaseUser.uid,
          name: currentUser.name,
          avatarId: currentUser.avatarId,
        });
      })
      .catch(() => {
        // Non-blocking analytics
      });

    return () => {
      cancelled = true;
    };
  }, [creatorUid, firebaseUser?.uid, currentUser?.name, currentUser?.avatarId]);

  const handleToggleFollow = async () => {
    if (!firebaseUser || !currentUser || !creator || followBusy) return;
    if (firebaseUser.uid === creatorUid) return;

    setFollowBusy(true);
    try {
      const nowFollowing = await toggleFollowDesigner(
        creatorUid,
        {
          uid: firebaseUser.uid,
          name: currentUser.name,
          avatarId: currentUser.avatarId,
        },
        isFollowing,
      );
      showToast(nowFollowing ? `Followed ${creator.name}` : `Unfollowed ${creator.name}`, 'success');
    } catch {
      showToast('Could not update follow status.', 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const fallbackFirstPost = posts[0];
  const displayName = creator?.name || fallbackFirstPost?.authorName || 'Plifify Creator';
  const displayAvatar = getAvatarById(
    creator?.avatarId || fallbackFirstPost?.authorAvatarId || 'avatar-1',
  );
  const isAdminCreator =
    creator?.isAdminBadge || fallbackFirstPost?.authorRole === 'admin';
  const isBlueVerified = !isAdminCreator && Boolean(creator?.blueVerified);
  const isOwnProfile = firebaseUser?.uid === creatorUid;

  const totalPostDownloads = posts.reduce((sum, p) => sum + p.downloadCount, 0);

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#F7F9FC]">
      <header className="shrink-0 z-20 bg-[#0F172A] text-white px-3 py-2 flex items-center justify-between gap-2 pt-safe">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-white hover:bg-white/10 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <h1 className="text-sm font-bold text-white truncate">Creator Channel</h1>
        <div className="w-[44px]" />
      </header>

      <div className="flex-1 overflow-y-auto frame-scroll pb-8">
        {loading ? (
          <div className="space-y-4">
            <div className="h-44 bg-[#0F172A]/10 animate-pulse" />
            <div className="px-4 grid grid-cols-2 gap-3">
              <div className="h-44 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
              <div className="h-44 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
            </div>
          </div>
        ) : errorMsg ? (
          <div className="m-4 bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
            <p className="text-sm font-bold text-[#0F172A]">Unable to load creator</p>
            <p className="mt-1.5 text-xs text-[#64748B]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadPosts()}
              className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div className="animate-fade-in">
            {/* Distinct Creator Channel Hero Card */}
            <section className="bg-white border-b border-[#E5EAF2]">
              <div className="h-14 bg-[#0F172A]" />
              <div className="px-4 pb-5 -mt-8 space-y-4">
                <div className="flex items-end gap-3.5">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-white shadow-md bg-white shrink-0">
                    {displayAvatar.render()}
                  </div>
                  <div className="flex-1 min-w-0 pt-8">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2 className="text-lg font-bold text-[#0F172A] truncate">{displayName}</h2>
                      {isAdminCreator ? (
                        <VerifiedBadge variant="red-animated" size={18} showText />
                      ) : isBlueVerified ? (
                        <VerifiedBadge variant="blue" size={18} showText />
                      ) : null}
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {isAdminCreator ? 'Official Plifify Admin' : 'Plifify Creator'}
                    </p>
                  </div>
                </div>

                {creator?.bio && (
                  <p className="text-xs text-[#475569] leading-relaxed">{creator.bio}</p>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#F7F9FC] py-2 px-2">
                    <p className="text-sm font-bold text-[#0F172A] tabular-nums">
                      {(creator?.followerCount ?? 0).toLocaleString()}
                    </p>
                    <p className="text-[10.5px] text-[#64748B]">Followers</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] py-2 px-2">
                    <p className="text-sm font-bold text-[#0F172A] tabular-nums">
                      {(posts.length || creator?.postCount || 0).toLocaleString()}
                    </p>
                    <p className="text-[10.5px] text-[#64748B]">Posts</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] py-2 px-2">
                    <p className="text-sm font-bold text-[#2563EB] tabular-nums">
                      {(creator?.totalDownloads ?? totalPostDownloads).toLocaleString()}
                    </p>
                    <p className="text-[10.5px] text-[#64748B]">Downloads</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {creator && !isOwnProfile && (
                    <button
                      type="button"
                      disabled={followBusy}
                      onClick={() => void handleToggleFollow()}
                      className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                        isFollowing
                          ? 'bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8]'
                          : 'bg-[#0F172A] hover:bg-[#1E293B] text-white'
                      }`}
                    >
                      {isFollowing ? (
                        <>
                          <UserCheck className="w-4 h-4" aria-hidden="true" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" aria-hidden="true" />
                          <span>Follow</span>
                        </>
                      )}
                    </button>
                  )}

                  {isOwnProfile && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/designer')}
                      className="flex-1 min-h-[42px] rounded-xl bg-[#0F172A] text-white text-xs font-semibold flex items-center justify-center gap-2"
                    >
                      <span>Open Plifify Studio</span>
                    </button>
                  )}

                  {creator?.socialUrl && (
                    <a
                      href={creator.socialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-xs font-semibold text-[#0F172A] flex items-center justify-center gap-1.5"
                    >
                      <span>Social</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </section>

            {/* Creator's Published Posts */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Published Templates
                </h3>
                <span className="text-xs font-medium text-[#64748B] tabular-nums">
                  {posts.length}
                </span>
              </div>

              {posts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center">
                  <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-2.5">
                    <FolderOpen className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">No published posts yet</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 items-start">
                  {posts.map((file) => {
                    const saved = isFavorite(file.id);
                    return (
                      <div
                        key={file.id}
                        className="relative bg-white rounded-2xl border border-[#E5EAF2] p-2.5 shadow-2xs hover:border-[#BFDBFE] transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate(`/file/${file.id}`)}
                          className="w-full text-left active:scale-[0.985] transition-transform rounded-xl"
                        >
                          <RatioImage
                            src={file.previewImageUrl}
                            alt={file.title}
                            aspect={file.aspect}
                            className="rounded-xl border border-[#E5EAF2]/80"
                          />
                          <div className="mt-2 px-0.5">
                            <h4 className="text-[13px] font-semibold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.4em]">
                              {file.title}
                            </h4>
                            <div className="mt-1.5 flex items-center gap-1 text-[10.5px] text-[#64748B] tabular-nums">
                              <Download className="w-2.5 h-2.5 shrink-0 text-[#2563EB]" aria-hidden="true" />
                              <span>{file.downloadCount.toLocaleString()}</span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleFavorite(file);
                          }}
                          aria-label={saved ? `Remove ${file.title} from saved` : `Save ${file.title}`}
                          className={`absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm border transition-all active:scale-90 ${
                            saved
                              ? 'bg-[#FEF2F2]/95 border-[#FECACA] text-[#DC2626]'
                              : 'bg-white/90 border-[#E5EAF2] text-[#64748B]'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
