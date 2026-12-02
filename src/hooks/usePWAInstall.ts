import { useCallback, useEffect, useState } from 'react';
import {
  getPWAInstallSnapshot,
  subscribePWAInstall,
  triggerPWAInstall,
  type InstallOutcome,
} from '../lib/pwaInstallStore';

export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState(() => getPWAInstallSnapshot());
  const [isIOS, setIsIOS] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setSnapshot(getPWAInstallSnapshot());
    const unsubscribe = subscribePWAInstall(() => {
      setSnapshot(getPWAInstallSnapshot());
    });

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    const mobile = ios || /android|mobile|webos|blackberry|iemobile|opera mini/.test(ua);
    setIsIOS(ios);
    setIsMobile(mobile);

    return unsubscribe;
  }, []);

  const install = useCallback(async (): Promise<InstallOutcome> => {
    return triggerPWAInstall();
  }, []);

  return {
    isInstallable: snapshot.isInstallable,
    isInstalled: snapshot.isInstalled,
    isIOS,
    isMobile,
    install,
  };
}
