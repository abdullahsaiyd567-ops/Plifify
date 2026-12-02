import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  firebaseConfigMissingFields,
  firebaseInitError,
  isFirebaseConfigured,
} from './lib/firebase';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MobileFrame } from './components/MobileFrame';
import { ConfigMissingScreen } from './components/ConfigMissingScreen';
import { SplashScreen } from './components/SplashScreen';
import { BottomNav, type MainTab } from './components/BottomNav';
import { MandatoryWarningModal } from './components/MandatoryWarningModal';
import { PWAInstallBanner } from './components/PWAInstallPrompt';
import { AuthScreen } from './pages/AuthScreen';
import { FilesPage } from './pages/FilesPage';
import { FileDetailPage } from './pages/FileDetailPage';
import { CategoryPage } from './pages/CategoryPage';
import { CategoryFilesPage } from './pages/CategoryFilesPage';
import { MyDownloadsPage } from './pages/MyDownloadsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminPage } from './pages/admin/AdminPage';

type RouteMatch =
  | { name: 'files' }
  | { name: 'category' }
  | { name: 'categoryDetail'; id: string }
  | { name: 'downloads' }
  | { name: 'profile' }
  | { name: 'fileDetail'; id: string }
  | { name: 'admin' };

function matchRoute(pathname: string): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';

  if (clean === '/adminplifify') return { name: 'admin' };
  if (clean === '/category') return { name: 'category' };
  if (clean === '/downloads') return { name: 'downloads' };
  if (clean === '/profile') return { name: 'profile' };

  const catMatch = clean.match(/^\/category\/([^/]+)$/);
  if (catMatch) return { name: 'categoryDetail', id: decodeURIComponent(catMatch[1]) };

  const fileMatch = clean.match(/^\/file\/([^/]+)$/);
  if (fileMatch) return { name: 'fileDetail', id: decodeURIComponent(fileMatch[1]) };

  return { name: 'files' };
}

function AppRouter() {
  const { firebaseUser, loading, profileError, retryProfile } = useAuth();
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [hasBlockingWarning, setHasBlockingWarning] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      if (hasBlockingWarning) return;
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [hasBlockingWarning]);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname === nextPath) return;
    window.history.pushState({}, '', nextPath);
    setPathname(nextPath);
  }, []);

  const goBack = useCallback(
    (fallbackPath: string) => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        navigate(fallbackPath);
      }
    },
    [navigate],
  );

  const route = useMemo(() => matchRoute(pathname), [pathname]);

  if (loading) {
    return <SplashScreen />;
  }

  // Admin route handles its own unauthenticated/unauthorized UI
  if (route.name === 'admin') {
    if (firebaseUser && profileError) {
      return (
        <div className="flex-1 bg-[#F7F9FC] flex items-center justify-center p-6">
          <div className="w-full bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
            <p className="text-sm font-bold text-[#0F172A]">Account load failed</p>
            <p className="mt-1.5 text-xs text-[#64748B]">{profileError}</p>
            <button
              type="button"
              onClick={retryProfile}
              className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      );
    }
    return <AdminPage onNavigate={navigate} />;
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  if (profileError) {
    return (
      <div className="flex-1 bg-[#F7F9FC] flex items-center justify-center p-6">
        <div className="w-full bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
          <p className="text-sm font-bold text-[#0F172A]">Profile unavailable</p>
          <p className="mt-1.5 text-xs text-[#64748B]">{profileError}</p>
          <button
            type="button"
            onClick={retryProfile}
            className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const activeMainTab: MainTab | null =
    route.name === 'files'
      ? 'files'
      : route.name === 'category' || route.name === 'categoryDetail'
        ? 'category'
        : route.name === 'downloads'
          ? 'downloads'
          : route.name === 'profile'
            ? 'profile'
            : null;

  return (
    <>
      {route.name === 'files' && <FilesPage onNavigate={navigate} />}
      {route.name === 'category' && <CategoryPage onNavigate={navigate} />}
      {route.name === 'categoryDetail' && (
        <CategoryFilesPage
          categoryId={route.id}
          onBack={() => goBack('/category')}
          onNavigate={navigate}
        />
      )}
      {route.name === 'downloads' && <MyDownloadsPage onNavigate={navigate} />}
      {route.name === 'profile' && <ProfilePage onNavigate={navigate} />}
      {route.name === 'fileDetail' && (
        <FileDetailPage
          fileId={route.id}
          onBack={() => goBack('/')}
          onNavigate={navigate}
        />
      )}

      {activeMainTab && (
        <>
          <PWAInstallBanner hidden={hasBlockingWarning} />
          <BottomNav
            activeTab={activeMainTab}
            onNavigate={navigate}
            hidden={hasBlockingWarning}
          />
        </>
      )}

      <MandatoryWarningModal
        uid={firebaseUser.uid}
        onActiveChange={setHasBlockingWarning}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MobileFrame>
        {!isFirebaseConfigured || firebaseInitError ? (
          <ConfigMissingScreen
            missingFields={firebaseConfigMissingFields}
            initError={firebaseInitError}
          />
        ) : (
          <ToastProvider>
            <AuthProvider>
              <AppRouter />
            </AuthProvider>
          </ToastProvider>
        )}
      </MobileFrame>
    </ErrorBoundary>
  );
}
