import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { Search, X, FolderOpen, RefreshCw, Download } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { normalizeAspect } from '../lib/aspect';
import type { PlpFile } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { PlififyLogo } from '../components/BrandMark';

const PAGE_SIZE = 12;

let cachedFilesState: {
  files: PlpFile[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
} | null = null;

function mapFileDoc(snap: QueryDocumentSnapshot<DocumentData>): PlpFile {
  const data = snap.data();
  return {
    id: snap.id,
    title: String(data.title ?? 'Untitled PLP'),
    description: String(data.description ?? ''),
    categoryId: String(data.categoryId ?? ''),
    previewImageUrl: String(data.previewImageUrl ?? ''),
    downloadUrl: String(data.downloadUrl ?? ''),
    aspect: normalizeAspect(data.aspect),
    downloadCount: typeof data.downloadCount === 'number' ? data.downloadCount : 0,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function FilesPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [files, setFiles] = useState<PlpFile[]>(() => cachedFilesState?.files ?? []);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(
    () => cachedFilesState?.lastDoc ?? null,
  );
  const [hasMore, setHasMore] = useState<boolean>(() => cachedFilesState?.hasMore ?? false);
  const [loading, setLoading] = useState<boolean>(() => cachedFilesState === null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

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

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return files;
    return files.filter((file) => file.title.toLowerCase().includes(q));
  }, [files, searchTerm]);

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-4">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-4 pt-3 pb-3 pt-safe">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <PlififyLogo size={32} />
            <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">Plifify</h1>
          </div>
          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            {files.length > 0 ? `${files.length} PLP files` : 'PLP Library'}
          </span>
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
            placeholder="Search PLP templates..."
            aria-label="Search PLP files by title"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <main className="p-4">
        {loading ? (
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
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
              <FolderOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[#0F172A]">
              {searchTerm ? 'No matching PLP files' : 'No PLP files yet'}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              {searchTerm
                ? `No templates match "${searchTerm}". Try a different keyword.`
                : 'New PixelLab PLP projects will appear here once published.'}
            </p>
            {searchTerm && hasMore && (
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
            <div className="grid grid-cols-2 gap-3 items-start">
              {filteredFiles.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => onNavigate(`/file/${file.id}`)}
                  className="group text-left bg-white rounded-2xl border border-[#E5EAF2] p-2.5 shadow-2xs hover:border-[#BFDBFE] active:scale-[0.985] transition-all focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  <RatioImage
                    src={file.previewImageUrl}
                    alt={file.title}
                    aspect={file.aspect}
                    className="rounded-xl border border-[#E5EAF2]/80"
                  />
                  <div className="mt-2.5 px-0.5">
                    <h2 className="text-[13px] font-semibold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.4em]">
                      {file.title}
                    </h2>
                    <div className="mt-1.5 flex items-center gap-1 text-[11px] text-[#64748B] tabular-nums">
                      <Download className="w-3 h-3 shrink-0 text-[#2563EB]" aria-hidden="true" />
                      <span>{file.downloadCount.toLocaleString()}</span>
                    </div>
                  </div>
                </button>
              ))}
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
