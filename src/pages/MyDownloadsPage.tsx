import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Download, ExternalLink, Heart, RefreshCw, Trash2 } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { normalizeAspect } from '../lib/aspect';
import { logFileDownloadTransaction, openDownloadUrlSafely } from '../lib/downloads';
import type { UserDownload } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useToast } from '../context/ToastContext';

function formatShortDate(ts: UserDownload['downloadedAt']): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function MyDownloadsPage({
  onNavigate,
  initialTab = 'downloads',
}: {
  onNavigate: (path: string) => void;
  initialTab?: 'downloads' | 'saved';
}) {
  const { firebaseUser, profile } = useAuth();
  const { favorites, loadingFavorites, toggleFavorite } = useFavorites();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'downloads' | 'saved'>(initialTab);
  const [downloads, setDownloads] = useState<UserDownload[]>([]);
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDownloadId, setActiveDownloadId] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!db || !firebaseUser) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    const path = `users/${firebaseUser.uid}/downloads`;
    const q = query(collection(db, 'users', firebaseUser.uid, 'downloads'), orderBy('downloadedAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items: UserDownload[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            fileId: String(data.fileId ?? d.id),
            title: String(data.title ?? 'Untitled PLP'),
            previewImageUrl: String(data.previewImageUrl ?? ''),
            aspect: normalizeAspect(data.aspect),
            downloadedAt: data.downloadedAt ?? null,
            times: typeof data.times === 'number' ? data.times : 1,
          };
        });
        setDownloads(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(getFriendlyFirestoreMessage(err));
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Logged via structured handler
        }
      },
    );

    return () => unsubscribe();
  }, [firebaseUser, retryTick]);

  useEffect(() => {
    if (!db || downloads.length === 0) return;
    let cancelled = false;

    async function preloadUrls() {
      const entries = await Promise.all(
        downloads.map(async (item) => {
          if (fileUrls[item.fileId]) return [item.fileId, fileUrls[item.fileId]] as const;
          try {
            const snap = await getDoc(doc(db!, 'files', item.fileId));
            if (snap.exists() && typeof snap.data().downloadUrl === 'string') {
              return [item.fileId, snap.data().downloadUrl as string] as const;
            }
          } catch {
            // Ignore missing/deleted files here; handled on click
          }
          return [item.fileId, ''] as const;
        }),
      );
      if (cancelled) return;
      setFileUrls((prev) => {
        const next = { ...prev };
        for (const [id, url] of entries) {
          if (url) next[id] = url;
        }
        return next;
      });
    }

    void preloadUrls();

    return () => {
      cancelled = true;
    };
  }, [downloads]);

  const handleDownloadAgain = useCallback(
    async (item: UserDownload) => {
      if (!db || !firebaseUser || activeDownloadId) return;

      const cachedUrl = fileUrls[item.fileId];
      if (cachedUrl) {
        openDownloadUrlSafely(cachedUrl);
      }

      setActiveDownloadId(item.fileId);
      try {
        let targetUrl = cachedUrl;
        if (!targetUrl) {
          const snap = await getDoc(doc(db, 'files', item.fileId));
          if (!snap.exists()) {
            showToast('This PLP file is no longer available.', 'error');
            setActiveDownloadId(null);
            return;
          }
          targetUrl = String(snap.data().downloadUrl ?? '');
          if (targetUrl) {
            openDownloadUrlSafely(targetUrl);
            setFileUrls((prev) => ({ ...prev, [item.fileId]: targetUrl }));
          }
        }

        await logFileDownloadTransaction(
          firebaseUser.uid,
          {
            id: item.fileId,
            title: item.title,
            previewImageUrl: item.previewImageUrl,
            aspect: item.aspect,
          },
          profile ? { name: profile.name, avatarId: profile.avatarId } : undefined,
        );
        showToast('Download started!', 'success');
      } catch (err) {
        if (err instanceof Error && err.message === 'FILE_NOT_FOUND') {
          showToast('This PLP file is no longer available.', 'error');
        } else {
          showToast('Opened download link, but could not update history.', 'info');
        }
      } finally {
        setActiveDownloadId(null);
      }
    },
    [firebaseUser, profile, activeDownloadId, fileUrls, showToast],
  );

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-4 text-[#0F172A]">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-4 pt-3 pb-2.5 pt-safe">
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">
            {activeTab === 'downloads' ? 'My Download' : 'Saved PLP'}
          </h1>
          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            {activeTab === 'downloads'
              ? `${downloads.length} ${downloads.length === 1 ? 'file' : 'files'}`
              : `${favorites.length} saved`}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Library sections"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F5F9] border border-[#E5EAF2]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'downloads'}
            onClick={() => setActiveTab('downloads')}
            className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'downloads'
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Downloads ({downloads.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            onClick={() => setActiveTab('saved')}
            className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'saved'
                ? 'bg-white text-[#DC2626] shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Saved ({favorites.length})</span>
          </button>
        </div>
      </header>

      <main className="p-4">
        {activeTab === 'downloads' ? (
          loading ? (
            <div className="space-y-3" aria-label="Loading download history">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-[#E5EAF2] p-3.5 flex gap-3"
                >
                  <div className="w-20 h-20 rounded-xl bg-[#EEF2F7] animate-pulse shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 w-3/4 rounded bg-[#EEF2F7] animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-[#EEF2F7] animate-pulse" />
                    <div className="h-8 w-full rounded-xl bg-[#EEF2F7] animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorMsg ? (
            <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center mt-4">
              <p className="text-sm font-bold text-[#0F172A]">Could not load downloads</p>
              <p className="mt-1.5 text-xs text-[#64748B]">{errorMsg}</p>
              <button
                type="button"
                onClick={() => setRetryTick((n) => n + 1)}
                className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : downloads.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-4 animate-fade-in">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
                <Download className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-bold text-[#0F172A]">
                You haven&apos;t downloaded anything yet.
              </p>
              <p className="mt-1.5 text-xs text-[#64748B]">
                Templates you download from Plifify will appear here for quick access.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors"
              >
                Explore PLP Files
              </button>
            </div>
          ) : (
            <div className="space-y-3 animate-fade-in">
              {downloads.map((item) => {
                const isDownloading = activeDownloadId === item.fileId;
                return (
                  <article
                    key={item.fileId}
                    className="bg-white rounded-2xl border border-[#E5EAF2] p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-[76px] shrink-0">
                        <RatioImage
                          src={item.previewImageUrl}
                          alt={item.title}
                          aspect={item.aspect}
                          className="rounded-xl border border-[#E5EAF2]"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h2 className="text-sm font-bold text-[#0F172A] leading-snug line-clamp-2">
                          {item.title}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                          <span>{formatShortDate(item.downloadedAt)}</span>
                          {item.times > 1 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums font-medium text-[#2563EB]">
                                {item.times}× downloaded
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/file/${item.fileId}`)}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-xs font-semibold text-[#0F172A] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                        <span>Details</span>
                      </button>
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => handleDownloadAgain(item)}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        {isDownloading ? (
                          <span className="w-3.5 h-3.5 border-2 border-white/25 border-t-white rounded-full animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isDownloading ? 'Opening...' : 'Download'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : loadingFavorites ? (
          <div className="space-y-3" aria-label="Loading saved templates">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#E5EAF2] p-3.5 flex gap-3"
              >
                <div className="w-20 h-20 rounded-xl bg-[#EEF2F7] animate-pulse shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-3/4 rounded bg-[#EEF2F7] animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-[#EEF2F7] animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : favorites.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-4 animate-fade-in">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto mb-3">
              <Heart className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[#0F172A]">No saved PLP files yet</p>
            <p className="mt-1.5 text-xs text-[#64748B]">
              Tap the heart icon on any PLP template to save it here for later.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors"
            >
              Browse Templates
            </button>
          </div>
        ) : (
          <div className="space-y-3 animate-fade-in">
            {favorites.map((fav) => (
              <article
                key={fav.fileId}
                className="bg-white rounded-2xl border border-[#E5EAF2] p-3.5 shadow-2xs"
              >
                <div className="flex items-start gap-3">
                  <div className="w-[76px] shrink-0">
                    <RatioImage
                      src={fav.previewImageUrl}
                      alt={fav.title}
                      aspect={fav.aspect}
                      className="rounded-xl border border-[#E5EAF2]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-sm font-bold text-[#0F172A] leading-snug line-clamp-2">
                      {fav.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-[#64748B]">
                      Saved {formatShortDate(fav.savedAt)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/file/${fav.fileId}`)}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void toggleFavorite({
                        id: fav.fileId,
                        title: fav.title,
                        previewImageUrl: fav.previewImageUrl,
                        aspect: fav.aspect,
                      })
                    }
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-semibold text-[#DC2626] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
