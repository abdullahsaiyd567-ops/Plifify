import React, { useState } from 'react';
import {
  WifiOff,
  RefreshCw,
  Download,
  Smartphone,
  Share,
  CheckCircle2,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PlififyLogo } from './BrandMark';

interface OfflineNoticeOverlayProps {
  onOnlineRestored: () => void;
  onContinueOffline: () => void;
}

function BengaliInstallGuideModal({
  open,
  isIOS,
  onClose,
}: {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-pwa-guide-title"
      className="absolute inset-0 z-[95] bg-[#0F172A]/55 backdrop-blur-[2px] flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[350px] bg-white rounded-[22px] border border-[#E5EAF2] p-5 shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-3">
            <PlififyLogo size={42} />
            <div>
              <h3
                id="offline-pwa-guide-title"
                className="text-base font-bold text-[#0F172A] leading-tight"
              >
                ফোনে Plifify অ্যাপ ইনস্টল করুন
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">হোম স্ক্রিনে সরাসরি যুক্ত করুন</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-2.5 text-xs text-[#334155] leading-relaxed bg-[#F7F9FC] border border-[#E5EAF2] rounded-2xl p-4">
            <li className="flex items-start gap-2.5">
              <span className="font-bold text-[#2563EB] shrink-0">১.</span>
              <span>
                Safari ব্রাউজারের নিচের বা উপরের{' '}
                <strong className="inline-flex items-center gap-1 text-[#0F172A]">
                  Share <Share className="w-3.5 h-3.5" aria-hidden="true" />
                </strong>{' '}
                বাটনে ট্যাপ করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-bold text-[#2563EB] shrink-0">২.</span>
              <span>
                নিচে স্ক্রল করে <strong className="text-[#0F172A]">Add to Home Screen</strong> অপশনটি সিলেক্ট করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-bold text-[#2563EB] shrink-0">৩.</span>
              <span>
                উপরের <strong className="text-[#0F172A]">Add</strong> বাটনে ট্যাপ করলেই অ্যাপ ইনস্টল হয়ে যাবে।
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-xs text-[#334155] leading-relaxed bg-[#F7F9FC] border border-[#E5EAF2] rounded-2xl p-4">
            <li className="flex items-start gap-2.5">
              <span className="font-bold text-[#2563EB] shrink-0">১.</span>
              <span>
                ব্রাউজারের উপরের ডানদিকে মেনু আইকনে (<strong className="text-[#0F172A]">⋮</strong> অথবা{' '}
                <strong className="text-[#0F172A]">≡</strong>) ট্যাপ করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-bold text-[#2563EB] shrink-0">২.</span>
              <span>
                <strong className="text-[#0F172A]">Install app</strong> বা{' '}
                <strong className="text-[#0F172A]">Add to Home screen</strong> অপশনে ট্যাপ করুন।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-bold text-[#2563EB] shrink-0">৩.</span>
              <span>
                কনফার্ম করলে সরাসরি আপনার ফোনে Plifify অ্যাপটি ইনস্টল হয়ে যাবে।
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
        >
          বুঝেছি
        </button>
      </div>
    </div>
  );
}

export function OfflineNoticeOverlay({
  onOnlineRestored,
  onContinueOffline,
}: OfflineNoticeOverlayProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [checking, setChecking] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<string | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  const handleRetry = async () => {
    if (checking) return;
    setChecking(true);
    setRetryFeedback(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await new Promise((r) => setTimeout(r, 350));
      setChecking(false);
      setRetryFeedback('এখনো ইন্টারনেট পাওয়া যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3500);

    try {
      await fetch('https://www.gstatic.com/generate_204', {
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      setChecking(false);
      onOnlineRestored();
    } catch {
      window.clearTimeout(timeoutId);
      setChecking(false);
      setRetryFeedback('এখনো ইন্টারনেট পাওয়া যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
    }
  };

  const handleDownloadApp = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowInstallGuide(true);
      }
      return;
    }
    setShowInstallGuide(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-notice-title"
      className="absolute inset-0 z-[90] bg-[#F7F9FC] flex flex-col justify-between overflow-y-auto frame-scroll pt-safe pb-safe"
    >
      {/* Top minimal brand header */}
      <div className="px-5 pt-4 pb-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <PlififyLogo size={28} />
          <span className="text-sm font-bold text-[#0F172A] tracking-tight">Plifify</span>
        </div>
        <span className="text-[11px] font-semibold text-[#DC2626] flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
          অফলাইন
        </span>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col justify-center px-5 py-4 gap-4 animate-fade-in">
        {/* Primary Offline Notice Card */}
        <div className="bg-white rounded-[22px] border border-[#E5EAF2] p-6 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.08)] text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB] mb-4">
            <WifiOff className="w-8 h-8" strokeWidth={1.9} aria-hidden="true" />
          </div>

          <p className="text-[11px] font-bold tracking-wide text-[#2563EB] mb-1">
            সংযোগ বিচ্ছিন্ন · নেটওয়ার্ক নোটিশ
          </p>

          <h2
            id="offline-notice-title"
            className="text-[22px] font-bold text-[#0F172A] leading-snug"
          >
            ইন্টারনেট সংযোগ নেই
          </h2>

          <p className="mt-2 text-[13.5px] text-[#475569] leading-relaxed">
            Plifify ওয়েবসাইট ব্যবহার করতে সক্রিয় ইন্টারনেট সংযোগ প্রয়োজন। আপনার মোবাইল ডেটা বা Wi-Fi চালু করে আবার চেষ্টা করুন।
          </p>

          <div className="mt-4 pt-4 border-t border-[#F1F5F9] space-y-2 text-left">
            <div className="flex items-center gap-2.5 text-xs text-[#475569]">
              <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
              <span>মোবাইল ডেটা অথবা Wi-Fi চালু আছে কি না দেখুন</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-[#475569]">
              <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
              <span>এরোপ্লেন মোড বন্ধ করে সিগন্যাল চেক করুন</span>
            </div>
          </div>

          {retryFeedback && (
            <div
              role="status"
              className="mt-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              {retryFeedback}
            </div>
          )}

          <button
            type="button"
            onClick={handleRetry}
            disabled={checking}
            className="mt-5 w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-70 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-[0_6px_16px_-4px_rgba(37,99,235,0.4)] transition-all"
          >
            <RefreshCw
              className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{checking ? 'সংযোগ পরীক্ষা করা হচ্ছে...' : 'পুনরায় চেষ্টা করুন'}</span>
          </button>
        </div>

        {/* App Download Recommendation Card */}
        {!isInstalled && (
          <div
            role="region"
            aria-label="অ্যাপ ডাউনলোড সুপারিশ"
            className="rounded-[20px] bg-gradient-to-br from-[#EFF6FF] via-[#F8FBFF] to-white border border-[#BFDBFE] p-4 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.18)]"
          >
            <p className="text-[11px] font-bold tracking-wide text-[#2563EB] mb-2">
              সুপারিশকৃত · Plifify App
            </p>

            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white border border-[#DBEAFE] flex items-center justify-center shrink-0 shadow-xs">
                <Smartphone className="w-5 h-5 text-[#2563EB]" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-[15px] font-bold text-[#0F172A] leading-snug">
                  অ্যাপ ডাউনলোড করে ব্যবহার করুন
                </h3>
                <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                  ফোনে Plifify অ্যাপ ডাউনলোড করলে দ্রুত ওপেন হবে এবং এক ট্যাপেই হোম স্ক্রিন থেকে ব্যবহার করতে পারবেন।
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadApp}
              className="mt-3.5 w-full min-h-[44px] rounded-xl bg-white hover:bg-[#EFF6FF] border border-[#93C5FD] text-[#1D4ED8] text-[13px] font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>অ্যাপ ডাউনলোড করুন</span>
            </button>
          </div>
        )}
      </div>

      {/* Non-trapping footer action */}
      <div className="px-5 pb-5 pt-1 text-center shrink-0">
        <button
          type="button"
          onClick={onContinueOffline}
          className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#0F172A] hover:bg-white/70 transition-colors"
        >
          অফলাইনে চালিয়ে যান
        </button>
      </div>

      <BengaliInstallGuideModal
        open={showInstallGuide}
        isIOS={isIOS}
        onClose={() => setShowInstallGuide(false)}
      />
    </div>
  );
}
