export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

declare global {
  interface Window {
    __plififyInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

type Listener = () => void;

const listeners = new Set<Listener>();

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

let deferredPrompt: BeforeInstallPromptEvent | null =
  typeof window !== 'undefined' ? (window.__plififyInstallPrompt ?? null) : null;
let installed = checkStandalone();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

if (typeof window !== 'undefined') {
  const syncFromWindow = () => {
    if (window.__plififyInstallPrompt) {
      deferredPrompt = window.__plififyInstallPrompt;
      notify();
    }
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    window.__plififyInstallPrompt = promptEvent;
    deferredPrompt = promptEvent;
    notify();
  });

  window.addEventListener('plifify:install-prompt-ready', syncFromWindow);

  const markInstalled = () => {
    installed = true;
    deferredPrompt = null;
    window.__plififyInstallPrompt = null;
    notify();
  };

  window.addEventListener('appinstalled', markInstalled);
  window.addEventListener('plifify:app-installed', markInstalled);
}

export function subscribePWAInstall(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPWAInstallSnapshot() {
  const prompt =
    deferredPrompt ?? (typeof window !== 'undefined' ? (window.__plififyInstallPrompt ?? null) : null);
  return {
    isInstallable: Boolean(prompt),
    isInstalled: installed || checkStandalone(),
  };
}

export async function triggerPWAInstall(): Promise<InstallOutcome> {
  const prompt =
    deferredPrompt ?? (typeof window !== 'undefined' ? (window.__plififyInstallPrompt ?? null) : null);
  if (!prompt) {
    return 'unavailable';
  }

  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    deferredPrompt = null;
    if (typeof window !== 'undefined') {
      window.__plififyInstallPrompt = null;
    }
    if (outcome === 'accepted') {
      installed = true;
      notify();
      return 'accepted';
    }
    notify();
    return 'dismissed';
  } catch {
    return 'unavailable';
  }
}
