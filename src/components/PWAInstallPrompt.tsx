import React, { useState } from 'react';
import { Download, Smartphone, X, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PlififyLogo } from './BrandMark';

const DISMISS_KEY = 'plifify_pwa_banner_dismissed';

function InstallGuideModal({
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
      aria-labelledby="pwa-guide-title"
      className="absolute inset-0 z-[75] bg-[#0F172A]/50 backdrop-blur-[2px] flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] bg-white rounded-2xl border border-[#E5EAF2] p-5 shadow-xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-3">
          <PlififyLogo size={40} />
          <div>
            <h2 id="pwa-guide-title" className="text-base font-bold text-[#0F172A]">
              Install Plifify on Phone
            </h2>
            <p className="text-xs text-[#64748B]">Add to your home screen</p>
          </div>
        </div>

        {isIOS ? (
          <ol className="space-y-2 text-xs text-[#475569] leading-relaxed bg-[#F7F9FC] border border-[#E5EAF2] rounded-xl p-3.5">
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#2563EB]">1.</span>
              <span>
                Tap the <strong className="inline-flex items-center gap-1 text-[#0F172A]">Share <Share className="w-3.5 h-3.5" aria-hidden="true" /></strong> button in Safari&apos;s toolbar.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#2563EB]">2.</span>
              <span>
                Scroll down and tap <strong className="text-[#0F172A]">Add to Home Screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#2563EB]">3.</span>
              <span>
                Tap <strong className="text-[#0F172A]">Add</strong> to install Plifify.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-2 text-xs text-[#475569] leading-relaxed bg-[#F7F9FC] border border-[#E5EAF2] rounded-xl p-3.5">
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#2563EB]">1.</span>
              <span>
                Open your browser menu (<strong className="text-[#0F172A]">⋮</strong> or{' '}
                <strong className="text-[#0F172A]">≡</strong>) at the top or bottom bar.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#2563EB]">2.</span>
              <span>
                Tap <strong className="text-[#0F172A]">Install app</strong> or{' '}
                <strong className="text-[#0F172A]">Add to Home screen</strong>.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export function PWAInstallBanner({ hidden = false }: { hidden?: boolean }) {
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  if (hidden || isInstalled || dismissed) {
    return null;
  }

  if (!isMobile && !isInstallable) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleInstallClick = async () => {
    const outcome = await install();
    if (outcome === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Install Plifify App"
        className="shrink-0 mx-3 mb-2 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2.5 flex items-center gap-2.5 shadow-xs animate-fade-in"
      >
        <PlififyLogo size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-[#0F172A] truncate">Download Plifify App</p>
          <p className="text-[11px] text-[#475569] truncate">Install on your phone home screen</p>
        </div>
        <button
          type="button"
          onClick={handleInstallClick}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <InstallGuideModal open={showGuide} isIOS={isIOS} onClose={() => setShowGuide(false)} />
    </>
  );
}

export function PWAInstallProfileButton() {
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS && !isMobile)) {
    return null;
  }

  const handleClick = async () => {
    const outcome = await install();
    if (outcome === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full min-h-[52px] bg-white hover:bg-[#EFF6FF] border border-[#E5EAF2] hover:border-[#BFDBFE] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0F172A]">Install Plifify App</p>
            <p className="text-xs text-[#64748B]">Download to your phone home screen</p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold shrink-0">
          Install
        </span>
      </button>

      <InstallGuideModal open={showGuide} isIOS={isIOS} onClose={() => setShowGuide(false)} />
    </>
  );
}
