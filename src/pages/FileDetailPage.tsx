import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Download,
  Share2,
  Folder,
  RefreshCw,
  FileX2,
  Heart,
  ChevronRight,
} from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { mapDesignerProfile, mapFileDoc } from '../lib/designer';
import { logFileDownloadTransaction, openDownloadUrlSafely } from '../lib/downloads';
import { getAvatarById } from '../data/avatars';
import type { Category, DesignerProfile, PlpFile } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { PixelLabBadgeLogo } from '../components/BrandMark';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useToast } from '../context/ToastContext';

interface FileDetailPageProps {
  fileId: string;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export function FileDetailPage({ fileId, onBack, onNavigate }: FileDetailPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { showToast } = useToast();

  const [file, setFile] = useState<PlpFile | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [authorProfile, setAuthorProfile] = useState<DesignerProfile | null>(null);
  const [relatedFiles, setRelatedFiles] = useState<PlpFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!db || !fileId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    const filePath = `files/${fileId}`;
    const unsubscribe = onSnapshot(
      doc(db, 'files', fileId),
      (snap) => {
        if (!snap.exists()) {
          setFile(null);
          setNotFound(true);
          setLoading(false);
          return;
        }
        setFile(mapFileDoc(snap));
        setNotFound(false);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(getFriendlyFirestoreMessage(err));
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.GET, filePath);
        } catch {
          // Logged via structured handler
        }
      },
    );

    return () => unsubscribe();
  }, [fileId, retryTick]);

  // Load Category + Author Public Profile + Related Templates
  useEffect(() => {
    if (!db || !file) {
      setCategory(null);
      setAuthorProfile(null);
      setRelatedFiles([]);
      return;
    }

    let cancelled = false;
    const activeDb = db;
    const currentFile = file;

    if (currentFile.categoryId) {
      getDoc(doc(activeDb, 'categories', currentFile.categoryId))
        .then((snap) => {
          if (cancelled) return;
          if (snap.exists()) {
            const d = snap.data();
            setCategory({
              id: snap.id,
              name: String(d.name ?? ''),
              iconUrl: String(d.iconUrl ?? ''),
              createdAt: d.createdAt ?? null,
              updatedAt: d.updatedAt ?? null,
            });
          } else {
            setCategory(null);
          }
        })
        .catch(() => {
          if (!cancelled) setCategory(null);
        });
    } else {
      setCategory(null);
    }

    if (currentFile.authorId) {
      getDoc(doc(activeDb, 'designerProfiles', currentFile.authorId))
        .then((snap) => {
          if (cancelled) return;
          if (snap.exists()) {
            setAuthorProfile(mapDesignerProfile(snap.id, snap.data()));
          } else {
            setAuthorProfile(null);
          }
        })
        .catch(() => {
          if (!cancelled) setAuthorProfile(null);
        });
    } else {
      setAuthorProfile(null);
    }

    async function loadRelated() {
      try {
        let items: PlpFile[] = [];
        if (currentFile.categoryId) {
          try {
            const q = query(
              collection(activeDb, 'files'),
              where('categoryId', '==', currentFile.categoryId),
              orderBy('createdAt', 'desc'),
              limit(7),
            );
            const snap = await getDocs(q);
            items = snap.docs.map(mapFileDoc).filter((f) => f.id !== currentFile.id);
          } catch {
            const fallbackQ = query(
              collection(activeDb, 'files'),
              where('categoryId', '==', currentFile.categoryId),
              limit(12),
            );
            const snap = await getDocs(fallbackQ);
            items = snap.docs
              .map(mapFileDoc)
              .filter((f) => f.id !== currentFile.id)
              .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          }
        }

        if (items.length < 2) {
          const recentSnap = await getDocs(
            query(collection(activeDb, 'files'), orderBy('createdAt', 'desc'), limit(8)),
          );
          const extra = recentSnap.docs
            .map(mapFileDoc)
            .filter((f) => f.id !== currentFile.id && !items.some((e) => e.id === f.id));
          items = [...items, ...extra];
        }

        if (!cancelled) {
          setRelatedFiles(items.slice(0, 4));
        }
      } catch {
        if (!cancelled) setRelatedFiles([]);
      }
    }

    void loadRelated();

    return () => {
      cancelled = true;
    };
  }, [file?.id, file?.categoryId, file?.authorId]);

  const handleShare = async () => {
    if (!file) return;
    const shareUrl = `${window.location.origin}/file/${file.id}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: file.title,
          text: `Check out "${file.title}" on Plifify`,
          url: shareUrl,
        });
        showToast('Link shared!', 'success');
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copied to clipboard!', 'success');
    } catch {
      showToast('Could not copy link automatically.', 'error');
    }
  };

  const handleDownload = async () => {
    if (!file || !firebaseUser || downloading) return;

    // Call directly inside the click handler so mobile popup blockers allow it
    openDownloadUrlSafely(file.downloadUrl);

    setDownloading(true);
    try {
      await logFileDownloadTransaction(
        firebaseUser.uid,
        {
          id: file.id,
          title: file.title,
          previewImageUrl: file.previewImageUrl,
          aspect: file.aspect,
        },
        profile ? { name: profile.name, avatarId: profile.avatarId } : undefined,
      );
      showToast('Download started and saved to My Download.', 'success');
    } catch {
      showToast('Opened download link, but could not update history.', 'info');
    } finally {
      setDownloading(false);
    }
  };

  const saved = file ? isFavorite(file.id) : false;
  const isOfficial = file ? file.postType === 'official' || file.authorRole === 'admin' : true;
  const resolvedAuthorName = authorProfile?.name || file?.authorName || 'Plifify Official';
  const resolvedAvatar = getAvatarById(authorProfile?.avatarId || file?.authorAvatarId || 'avatar-1');
  const isBlueVerified = !isOfficial && (authorProfile?.blueVerified ?? file?.authorVerified ?? false);

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#F7F9FC]">
      <header className="shrink-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-3 py-2 flex items-center justify-between gap-2 pt-safe">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F7F9FC] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <h1 className="text-base font-bold text-[#0F172A] truncate">Project Details</h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => file && void toggleFavorite(file)}
            disabled={!file}
            aria-label={saved ? 'Remove from Favorites' : 'Save to Favorites'}
            aria-pressed={saved}
            className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 ${
              saved ? 'text-[#DC2626] bg-[#FEF2F2]' : 'text-[#475569] hover:bg-[#F7F9FC]'
            }`}
          >
            <Heart className={`w-5 h-5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={!file}
            aria-label="Share PLP link"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#2563EB] hover:bg-[#EFF6FF] transition-colors disabled:opacity-40"
          >
            <Share2 className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto frame-scroll p-4 pb-8">
        {loading ? (
          <div className="space-y-4">
            <div className="w-full aspect-square rounded-2xl bg-[#E5EAF2] animate-pulse" />
            <div className="h-6 w-3/4 rounded bg-[#E5EAF2] animate-pulse" />
            <div className="h-4 w-1/2 rounded bg-[#E5EAF2] animate-pulse" />
            <div className="h-24 w-full rounded-2xl bg-[#E5EAF2] animate-pulse" />
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center mt-6">
            <p className="text-sm font-bold text-[#0F172A]">Could not load project</p>
            <p className="mt-1.5 text-xs text-[#64748B]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setRetryTick((n) => n + 1)}
              className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : notFound || !file ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-6">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto mb-3">
              <FileX2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#0F172A]">File not found</h2>
            <p className="mt-1.5 text-xs text-[#64748B]">
              This PLP file may have been removed or the link is invalid.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
            >
              Browse All Files
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-[#E5EAF2] p-3 shadow-2xs">
              <RatioImage
                src={file.previewImageUrl}
                alt={file.title}
                aspect={file.aspect}
                priority
                className="rounded-xl border border-[#E5EAF2]/70"
              />
            </div>

            {/* Creator / Official Attribution Card */}
            {file.authorId ? (
              <button
                type="button"
                onClick={() => onNavigate(`/creator/${file.authorId}`)}
                className="w-full bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#E5EAF2] hover:border-[#BFDBFE] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                    {resolvedAvatar.render()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-[#0F172A] truncate">
                        {resolvedAuthorName}
                      </span>
                      {isOfficial ? (
                        <VerifiedBadge variant="red-animated" size={16} />
                      ) : isBlueVerified ? (
                        <VerifiedBadge variant="blue" size={16} />
                      ) : null}
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {isOfficial ? 'Official Post' : 'Designer Post'}
                      {authorProfile
                        ? ` · ${authorProfile.followerCount} followers · ${authorProfile.postCount} posts`
                        : ' · View creator profile'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E5EAF2] px-4 py-3 flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                  {resolvedAvatar.render()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-[#0F172A] truncate">
                      Plifify Official
                    </span>
                    <VerifiedBadge variant="red-animated" size={16} />
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">Official Post · Admin Curated</p>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-[#E5EAF2] p-4 shadow-2xs">
              <h2 className="text-lg font-bold text-[#0F172A] leading-snug">{file.title}</h2>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[#64748B]">
                {category && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/category/${category.id}`)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:underline min-h-[28px]"
                  >
                    <Folder className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{category.name}</span>
                  </button>
                )}
                {category && <span aria-hidden="true">·</span>}
                <span className="tabular-nums font-medium text-[#0F172A]">
                  {file.downloadCount.toLocaleString()} downloads
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{file.aspect.label}</span>
              </div>

              {file.description && (
                <p className="mt-3.5 pt-3.5 border-t border-[#E5EAF2] text-sm text-[#475569] leading-relaxed whitespace-pre-line">
                  {file.description}
                </p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#E5EAF2] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Supported In</p>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <PixelLabBadgeLogo size={28} />
                    <span className="text-sm font-bold text-[#0F172A]">PixelLab</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(file)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      saved
                        ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                        : 'border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-[#0F172A]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                    <span>{saved ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-xs font-semibold text-[#2563EB] flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={downloading}
                onClick={handleDownload}
                className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2.5 shadow-sm shadow-[#2563EB]/25 transition-all disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                {downloading ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{downloading ? 'Preparing Download...' : 'Download'}</span>
              </button>
            </div>

            {/* Related Templates */}
            {relatedFiles.length > 0 && (
              <section aria-label="Related Templates" className="pt-2">
                <div className="flex items-center justify-between mb-3 px-0.5">
                  <h3 className="text-sm font-bold text-[#0F172A]">Related Templates</h3>
                  {category && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/category/${category.id}`)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      See all
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 items-start">
                  {relatedFiles.map((rel) => {
                    const relSaved = isFavorite(rel.id);
                    const relIsAdmin = rel.postType === 'official' || rel.authorRole === 'admin';
                    return (
                      <div
                        key={rel.id}
                        className="relative bg-white rounded-2xl border border-[#E5EAF2] p-2.5 shadow-2xs hover:border-[#BFDBFE] transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate(`/file/${rel.id}`)}
                          className="w-full text-left active:scale-[0.985] transition-transform rounded-xl"
                        >
                          <RatioImage
                            src={rel.previewImageUrl}
                            alt={rel.title}
                            aspect={rel.aspect}
                            className="rounded-xl border border-[#E5EAF2]/80"
                          />
                          <div className="mt-2 px-0.5">
                            <p className="text-[12.5px] font-semibold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.4em]">
                              {rel.title}
                            </p>
                            <div className="mt-1 flex items-center gap-1 min-w-0">
                              <span className="text-[10.5px] text-[#64748B] truncate">
                                {rel.authorName}
                              </span>
                              {relIsAdmin ? (
                                <VerifiedBadge variant="red-animated" size={12} />
                              ) : rel.authorVerified ? (
                                <VerifiedBadge variant="blue" size={12} />
                              ) : null}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleFavorite(rel);
                          }}
                          aria-label={relSaved ? `Remove ${rel.title} from saved` : `Save ${rel.title}`}
                          className={`absolute top-3.5 right-3.5 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm border ${
                            relSaved
                              ? 'bg-[#FEF2F2]/95 border-[#FECACA] text-[#DC2626]'
                              : 'bg-white/90 border-[#E5EAF2] text-[#64748B]'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${relSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
