import React, { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Download, Share2, Folder, RefreshCw, FileX2 } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { normalizeAspect } from '../lib/aspect';
import { logFileDownloadTransaction, openDownloadUrlSafely } from '../lib/downloads';
import type { Category, PlpFile } from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { PixelLabBadgeLogo } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface FileDetailPageProps {
  fileId: string;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export function FileDetailPage({ fileId, onBack, onNavigate }: FileDetailPageProps) {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [file, setFile] = useState<PlpFile | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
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
        const data = snap.data();
        const mapped: PlpFile = {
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
        setFile(mapped);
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

  useEffect(() => {
    if (!db || !file?.categoryId) {
      setCategory(null);
      return;
    }

    let cancelled = false;
    const catRef = doc(db, 'categories', file.categoryId);
    getDoc(catRef)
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

    return () => {
      cancelled = true;
    };
  }, [file?.categoryId]);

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
      await logFileDownloadTransaction(firebaseUser.uid, {
        id: file.id,
        title: file.title,
        previewImageUrl: file.previewImageUrl,
        aspect: file.aspect,
      });
      showToast('Download started and saved to My Download.', 'success');
    } catch {
      showToast('Opened download link, but could not update history.', 'info');
    } finally {
      setDownloading(false);
    }
  };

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
        <button
          type="button"
          onClick={handleShare}
          disabled={!file}
          aria-label="Share PLP link"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#2563EB] hover:bg-[#EFF6FF] transition-colors disabled:opacity-40"
        >
          <Share2 className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto frame-scroll p-4 pb-6">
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

                <button
                  type="button"
                  onClick={handleShare}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-xs font-semibold text-[#2563EB] flex items-center gap-2 transition-colors"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span>Share Link</span>
                </button>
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
          </div>
        )}
      </div>
    </div>
  );
}
