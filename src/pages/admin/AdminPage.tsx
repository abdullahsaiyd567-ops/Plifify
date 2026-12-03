import React, { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  Folder,
  FolderOpen,
  Palette,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { AuthScreen } from '../AuthScreen';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { AdminCategoriesTab } from './AdminCategoriesTab';
import { AdminDesignersTab } from './AdminDesignersTab';
import { AdminFilesTab } from './AdminFilesTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminWarningsTab } from './AdminWarningsTab';

type AdminSection = 'files' | 'designers' | 'categories' | 'users' | 'warnings';

const ADMIN_TABS: {
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'designers', label: 'Designers', icon: Palette },
  { id: 'categories', label: 'Categories', icon: Folder },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'warnings', label: 'Warnings', icon: Bell },
];

export function AdminPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { firebaseUser, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminSection>('files');
  const [pendingTotal, setPendingTotal] = useState(0);

  const handleCountsChange = useCallback(
    (counts: { pendingDesigners: number; pendingPosts: number }) => {
      setPendingTotal(counts.pendingDesigners + counts.pendingPosts);
    },
    [],
  );

  useEffect(() => {
    if (!db || profile?.role !== 'admin') return;
    let cancelled = false;
    Promise.all([
      getDocs(query(collection(db, 'designerApplications'), where('status', '==', 'pending'))),
      getDocs(query(collection(db, 'designerPosts'), where('status', '==', 'pending'))),
    ])
      .then(([appsSnap, postsSnap]) => {
        if (!cancelled) {
          setPendingTotal(appsSnap.size + postsSnap.size);
        }
      })
      .catch(() => {
        // Non-fatal badge count
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.role]);

  if (!firebaseUser) {
    return (
      <AuthScreen subtitle="Sign in with an administrator account to access the Plifify Admin Panel." />
    );
  }

  if (profile?.role !== 'admin') {
    return (
      <div className="flex-1 bg-[#F7F9FC] flex items-center justify-center p-6">
        <div className="w-full bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-base font-bold text-[#0F172A]">
            Unauthorized – You don&apos;t have permission to access this page
          </h1>
          <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
            Admin access requires <span className="font-mono-nums">role: &quot;admin&quot;</span> on
            your user document in Cloud Firestore.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to App</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#F7F9FC]">
      <header className="shrink-0 bg-white border-b border-[#E5EAF2] pt-safe">
        <div className="px-3 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            aria-label="Back to App"
            className="min-h-[44px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to App</span>
          </button>
          <div className="flex items-center gap-1.5 pr-2">
            <VerifiedBadge variant="red-animated" size={16} />
            <h1 className="text-sm font-bold text-[#0F172A]">Admin Panel</h1>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Admin sections"
          className="flex items-center gap-1.5 px-3 pb-2.5 overflow-x-auto no-scrollbar"
        >
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const showCount = tab.id === 'designers' && pendingTotal > 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[44px] min-w-[74px] flex-1 rounded-xl px-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors shrink-0 ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'bg-[#F7F9FC] text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {showCount && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ${
                        active
                          ? 'bg-white text-[#2563EB]'
                          : 'bg-[#DC2626] text-white'
                      }`}
                    >
                      {pendingTotal > 9 ? '9+' : pendingTotal}
                    </span>
                  )}
                </div>
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto frame-scroll p-4 pb-8">
        {activeTab === 'categories' && <AdminCategoriesTab />}
        {activeTab === 'files' && <AdminFilesTab />}
        {activeTab === 'designers' && (
          <AdminDesignersTab onCountsChange={handleCountsChange} />
        )}
        {activeTab === 'users' && <AdminUsersTab />}
        {activeTab === 'warnings' && <AdminWarningsTab />}
      </div>
    </div>
  );
}
