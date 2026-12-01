import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function MobileFrame({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div className="min-h-[100dvh] w-full bg-[#EEF2F7] sm:flex sm:items-center sm:justify-center sm:p-4">
      <div
        id="plifify-app-frame"
        className="relative w-full h-[100dvh] sm:max-w-[430px] sm:h-[min(92dvh,880px)] sm:rounded-[24px] sm:border sm:border-[#E5EAF2] sm:shadow-[0_20px_50px_-14px_rgba(15,23,42,0.16)] bg-white overflow-hidden flex flex-col"
      >
        {!isOnline && (
          <div
            role="alert"
            className="shrink-0 z-[60] bg-[#FEF2F2] border-b border-[#FECACA] text-[#991B1B] px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 pt-safe"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>You are offline. Some features may be unavailable.</span>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
