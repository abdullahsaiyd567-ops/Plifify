import React, { useCallback, useEffect, useState } from 'react';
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
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { ArrowLeft, Download, FolderOpen, Heart, RefreshCw } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { mapFileDoc } from '../lib/designer';
import type { PlpFile } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useFavorites } from '../context/FavoritesContext';

const PAGE_SIZE = 12;

interface CategoryFilesPageProps {
  categoryId: string;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export function CategoryFilesPage({ categoryId, onBack, onNavigate }: CategoryFilesPageProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const [categoryName, setCategoryName] = useState<string>('Category');
  const [files, setFiles] = useState<PlpFile[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usedFallbackSort, setUsedFallbackSort] = useState(false);

  const loadInitial = useCallback(async () => {
    if (!db || !categoryId) return;
    setLoading(true);
    setErrorMsg(null);
    setUsedFallbackSort(false);

    try {
      const catSnap = await getDoc(doc(db, 'categories', categoryId));
      if (catSnap.exists()) {
        setCategoryName(String(catSnap.data().name ?? 'Category'));
      } else {
        setCategoryName('Category');
      }

      try {
        const q = query(
          collection(db, 'files'),
          where('categoryId', '==', categoryId),
          orderBy('createdAt', 'desc'),
          limit(PAGE_SIZE + 1),
        );
        const snap = await getDocs(q);
        const hasNext = snap.docs.length > PAGE_SIZE;
        const pageDocs = hasNext ? snap.docs.slice(0, PAGE_SIZE) : snap.docs;
        setFiles(pageDocs.map(mapFileDoc));
        setLastDoc(pageDocs[pageDocs.length - 1] ?? null);
        setHasMore(hasNext);
      } catch (innerErr) {
        const code = (innerErr as { code?: string })?.code ?? '';
        const msg = innerErr instanceof Error ? innerErr.message : '';
        if (code === 'failed-precondition' || msg.includes('requires an index')) {
          const fallbackQ = query(
            collection(db, 'files'),
            where('categoryId', '==', categoryId),
          );
          const snap = await getDocs(fallbackQ);
          const sorted = snap.docs
            .map(mapFileDoc)
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setFiles(sorted);
          setLastDoc(null);
          setHasMore(false);
          setUsedFallbackSort(true);
        } else {
          throw innerErr;
        }
      }
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, 'files');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleLoadMore = async () => {
    if (!db || !lastDoc || loadingMore || !hasMore || usedFallbackSort) return;
    setLoadingMore(true);
    try {
      const q = query(
        collection(db, 'files'),
        where('categoryId', '==', categoryId),
        orderBy('createdAt', 'desc'),
        startAfter(lastDoc),
        limit(PAGE_SIZE + 1),
      );
      const snap = await getDocs(q);
      const hasNext = snap.docs.length > PAGE_SIZE;
      const pageDocs = hasNext ? snap.docs.slice(0, PAGE_SIZE) : snap.docs;
      setFiles((prev) => [...prev, ...pageDocs.map(mapFileDoc)]);
      setLastDoc(pageDocs[pageDocs.length - 1] ?? null);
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

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-4">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-3 py-2 flex items-center gap-2 pt-safe">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to categories"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F7F9FC] transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-bold text-[#0F172A] truncate">{categoryName}</h1>
        </div>
        <span className="text-xs font-medium text-[#64748B] tabular-nums pr-2 shrink-0">
          {files.length} files
        </span>
      </header>

      <main className="p-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3" aria-label="Loading category files">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#E5EAF2] p-2.5"
              >
                <div className="aspect-square w-full rounded-xl bg-[#EEF2F7] animate-pulse" />
                <div className="mt-2.5 h-3.5 w-4/5 rounded bg-[#EEF2F7] animate-pulse" />
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center mt-4">
            <p className="text-sm font-bold text-[#0F172A]">Unable to load files</p>
            <p className="mt-1.5 text-xs text-[#64748B]">{errorMsg}</p>
            <button
              type="button"
              onClick={loadInitial}
              className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : files.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
              <FolderOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[#0F172A]">No PLP files in {categoryName}</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Check back soon for new templates in this category.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 items-start animate-fade-in">
              {files.map((file) => {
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

            {hasMore && (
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
    </div>
  );
}
