import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import {
  Search,
  X,
  FolderOpen,
  RefreshCw,
  Download,
  Heart,
  Palette,
  ChevronRight,
} from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { mapFileDoc } from '../lib/designer';
import type { PlpFile } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { DesignerJoinModal } from '../components/DesignerJoinModal';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';

type FeedTab = 'all' | 'official' | 'designer';

const PAGE_SIZE = 12;

let cachedFilesState: {
  files: PlpFile[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
} | null = null;

export function FilesPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { firebaseUser } = useAuth();
  const { favorites, isFavorite, toggleFavorite } = useFavorites();

  const [feedTab, setFeedTab] = useState<FeedTab>('all');
  const [files, setFiles] = useState<PlpFile[]>(() => cachedFilesState?.files ?? []);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(
    () => cachedFilesState?.lastDoc ?? null,
  );
  const [hasMore, setHasMore] = useState<boolean>(() => cachedFilesState?.hasMore ?? false);
  const [loading, setLoading] = useState<boolean>(() => cachedFilesState === null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [isApprovedDesigner, setIsApprovedDesigner] = useState(false);

  const [designerFiles, setDesignerFiles] = useState<PlpFile[] | null>(null);
  const [loadingDesignerTab, setLoadingDesignerTab] = useState(false);

  useEffect(() => {
    if (!db || !firebaseUser) return;
    let cancelled = false;
    getDoc(doc(db, 'designerProfiles', firebaseUser.uid))
      .then((snap) => {
        if (!cancelled && snap.exists() && snap.data().status === 'approved') {
          setIsApprovedDesigner(true);
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  const loadInitial = useCallback(async (silent = false) => {
    if (!db) return;
    if (!silent) setLoading(true);
    setErrorMsg(null);
    try {
      const q = query(
        collection(db, 'files'),
        orderBy('createdAt', 'desc'),
        limit(PAGE_SIZE + 1),
      );
      const snap = await getDocs(q);
      const hasNext = snap.docs.length > PAGE_SIZE;
      const pageDocs = hasNext ? snap.docs.slice(0, PAGE_SIZE) : snap.docs;
      const mapped = pageDocs.map(mapFileDoc);
      const nextLastDoc = pageDocs[pageDocs.length - 1] ?? null;
      cachedFilesState = { files: mapped, lastDoc: nextLastDoc, hasMore: hasNext };
      setFiles(mapped);
      setLastDoc(nextLastDoc);
      setHasMore(hasNext);
    } catch (err) {
      if (!cachedFilesState) {
        setErrorMsg(getFriendlyFirestoreMessage(err));
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'files');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial(cachedFilesState !== null);
  }, [loadInitial]);

  const loadDesignerPosts = useCallback(async () => {
    if (!db) return;
    setLoadingDesignerTab(true);
    try {
      try {
        const q = query(
          collection(db, 'files'),
          where('postType', '==', 'designer'),
          orderBy('createdAt', 'desc'),
          limit(30),
        );
        const snap = await getDocs(q);
        setDesignerFiles(snap.docs.map(mapFileDoc));
      } catch (innerErr) {
        const code = (innerErr as { code?: string })?.code ?? '';
        const msg = innerErr instanceof Error ? innerErr.message : '';
        if (code === 'failed-precondition' || msg.includes('requires an index')) {
          const fallbackQ = query(
            collection(db, 'files'),
            where('postType', '==', 'designer'),
          );
          const snap = await getDocs(fallbackQ);
          const sorted = snap.docs
            .map(mapFileDoc)
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setDesignerFiles(sorted);
        } else {
          throw innerErr;
        }
      }
    } catch {
      setDesignerFiles(files.filter((f) => f.postType === 'designer'));
    } finally {
      setLoadingDesignerTab(false);
    }
  }, [files]);

  useEffect(() => {
    if (feedTab === 'designer' && designerFiles === null) {
      void loadDesignerPosts();
    }
  }, [feedTab, designerFiles, loadDesignerPosts]);

  const handleLoadMore = async () => {
    if (!db || !lastDoc || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const q = query(
        collection(db, 'files'),
        orderBy('createdAt', 'desc'),
        startAfter(lastDoc),
        limit(PAGE_SIZE + 1),
      );
      const snap = await getDocs(q);
      const hasNext = snap.docs.length > PAGE_SIZE;
      const pageDocs = hasNext ? snap.docs.slice(0, PAGE_SIZE) : snap.docs;
      const nextFiles = [...files, ...pageDocs.map(mapFileDoc)];
      const nextLastDoc = pageDocs[pageDocs.length - 1] ?? null;
      cachedFilesState = { files: nextFiles, lastDoc: nextLastDoc, hasMore: hasNext };
      setFiles(nextFiles);
      setLastDoc(nextLastDoc);
      setHasMore(hasNext);
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, 'files');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const sourceFiles = useMemo(() => {
    if (feedTab === 'official') {
      return files.filter((file) => file.postType !== 'designer');
    }
    if (feedTab === 'designer') {
      return designerFiles ?? files.filter((file) => file.postType === 'designer');
    }
    return files;
  }, [feedTab, files, designerFiles]);

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sourceFiles;
    return sourceFiles.filter(
      (file) =>
        file.title.toLowerCase().includes(q) ||
        file.authorName.toLowerCase().includes(q),
    );
  }, [sourceFiles, searchTerm]);

  const showFeedLoading =
    loading || (feedTab === 'designer' && loadingDesignerTab && designerFiles === null);

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-4">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-4 pt-2.5 pb-2.5 pt-safe">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h1 className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
            Plifify
          </h1>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (!next) setSearchTerm('');
                  return next;
                });
              }}
              aria-label={searchOpen ? 'Close search' : 'Search templates'}
              aria-expanded={searchOpen}
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                searchOpen || searchTerm
                  ? 'bg-[#EFF6FF] text-[#2563EB]'
                  : 'text-[#475569] hover:bg-[#F7F9FC]'
              }`}
            >
              {searchOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Search className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/saved')}
              aria-label="Open saved favorites"
              className="relative min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors"
            >
              <Heart className="w-4 h-4" aria-hidden="true" />
              {favorites.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#DC2626]" />
              )}
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="relative mb-2 animate-fade-in">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search templates or designers..."
              aria-label="Search PLP files by title or creator"
              autoFocus
              className="w-full min-h-[40px] pl-10 pr-9 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#64748B]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div
          role="tablist"
          aria-label="Post type filter"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F1F5F9] border border-[#E5EAF2]"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'official', label: 'Official Post' },
              { id: 'designer', label: 'Designer Post' },
            ] as const
          ).map((tab) => {
            const active = feedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFeedTab(tab.id)}
                className={`min-h-[34px] rounded-lg px-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="p-4 space-y-3.5">
        {feedTab === 'designer' && (
          <button
            type="button"
            onClick={() =>
              isApprovedDesigner ? onNavigate('/designer') : setJoinModalOpen(true)
            }
            className="w-full min-h-[48px] rounded-2xl bg-white hover:bg-[#F8FAFC] border border-[#E5EAF2] hover:border-[#BFDBFE] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-all animate-fade-in"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Palette className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] truncate">
                  {isApprovedDesigner ? 'Open Designer Studio' : 'Join as Designer'}
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  {isApprovedDesigner
                    ? 'আপনার পোস্ট ও অ্যানালিটিক্স ম্যানেজ করুন'
                    : 'ক্লিক করে বিস্তারিত দেখুন ও আবেদন করুন'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
          </button>
        )}

        {showFeedLoading ? (
          <div className="grid grid-cols-2 gap-3" aria-label="Loading PLP files">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#E5EAF2] overflow-hidden p-2.5"
              >
                <div className="aspect-square w-full rounded-xl bg-[#EEF2F7] animate-pulse" />
                <div className="mt-2.5 h-3.5 w-4/5 rounded bg-[#EEF2F7] animate-pulse" />
                <div className="mt-1.5 h-3 w-1/2 rounded bg-[#EEF2F7] animate-pulse" />
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center mt-4">
            <p className="text-sm font-semibold text-[#0F172A]">Unable to load files</p>
            <p className="mt-1.5 text-xs text-[#64748B]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadInitial(false)}
              className="mt-4 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-2 animate-fade-in">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
              <FolderOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[#0F172A]">
              {searchTerm
                ? 'No matching PLP files'
                : feedTab === 'designer'
                  ? 'এখনো কোনো Designer Post নেই'
                  : 'No PLP files yet'}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              {searchTerm
                ? `No templates match "${searchTerm}". Try a different keyword.`
                : feedTab === 'designer'
                  ? 'অনুমোদিত Designer-দের পোস্ট এখানে দেখা যাবে।'
                  : 'New PixelLab PLP projects will appear here once published.'}
            </p>
            {searchTerm && hasMore && feedTab !== 'designer' && (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="mt-4 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF]"
              >
                {loadingMore ? 'Loading...' : 'Load more files to search'}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 items-start animate-fade-in">
              {filteredFiles.map((file, idx) => {
                const saved = isFavorite(file.id);
                const isAdminAuthor = file.postType === 'official' || file.authorRole === 'admin';
                return (
                  <div
                    key={file.id}
                    className="relative bg-white rounded-2xl border border-[#E5EAF2] p-2.5 shadow-2xs hover:border-[#BFDBFE] transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate(`/file/${file.id}`)}
                      className="w-full text-left active:scale-[0.985] transition-transform focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-xl"
                    >
                      <RatioImage
                        src={file.previewImageUrl}
                        alt={file.title}
                        aspect={file.aspect}
                        priority={idx < 4}
                        className="rounded-xl border border-[#E5EAF2]/80"
                      />
                      <div className="mt-2 px-0.5">
                        <h2 className="text-[13px] font-semibold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.4em]">
                          {file.title}
                        </h2>

                        <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[11px] text-[#64748B] min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="truncate font-medium text-[#475569]">
                              {file.authorName}
                            </span>
                            {isAdminAuthor ? (
                              <VerifiedBadge variant="red-animated" size={12} />
                            ) : file.authorVerified ? (
                              <VerifiedBadge variant="blue" size={12} />
                            ) : null}
                          </div>
                          <span className="inline-flex items-center gap-0.5 tabular-nums shrink-0 text-[10.5px]">
                            <Download className="w-2.5 h-2.5 text-[#2563EB]" aria-hidden="true" />
                            <span>{file.downloadCount.toLocaleString()}</span>
                          </span>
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
                      aria-pressed={saved}
                      className={`absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm border transition-all active:scale-90 ${
                        saved
                          ? 'bg-[#FEF2F2]/95 border-[#FECACA] text-[#DC2626]'
                          : 'bg-white/90 border-[#E5EAF2] text-[#64748B] hover:text-[#DC2626]'
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {hasMore && feedTab !== 'designer' && (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMore}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl border border-[#E5EAF2] bg-white text-sm font-semibold text-[#2563EB] hover:bg-[#EFF6FF] transition-colors disabled:opacity-60 flex items-center gap-2"
                >
                  {loadingMore && (
                    <span className="w-4 h-4 border-2 border-[#2563EB]/25 border-t-[#2563EB] rounded-full animate-spin" />
                  )}
                  <span>{loadingMore ? 'Loading...' : 'Load more'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <DesignerJoinModal
        open={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        onProceed={() => {
          setJoinModalOpen(false);
          onNavigate('/designer');
        }}
      />
    </div>
  );
}
