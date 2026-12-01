import React, { useState } from 'react';
import { ArrowLeft, Bell, Folder, FolderOpen, ShieldAlert, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AuthScreen } from '../AuthScreen';
import { AdminCategoriesTab } from './AdminCategoriesTab';
import { AdminFilesTab } from './AdminFilesTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminWarningsTab } from './AdminWarningsTab';

type AdminSection = 'categories' | 'files' | 'users' | 'warnings';

const ADMIN_TABS: {
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'categories', label: 'Categories', icon: Folder },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'warnings', label: 'Warnings', icon: Bell },
];

export function AdminPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { firebaseUser, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminSection>('files');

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
          <h1 className="text-sm font-bold text-[#0F172A] pr-2">Admin Panel</h1>
        </div>

        <div
          role="tablist"
          aria-label="Admin sections"
          className="grid grid-cols-4 gap-1 px-3 pb-2.5"
        >
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'bg-[#F7F9FC] text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto frame-scroll p-4 pb-8">
        {activeTab === 'categories' && <AdminCategoriesTab />}
        {activeTab === 'files' && <AdminFilesTab />}
        {activeTab === 'users' && <AdminUsersTab />}
        {activeTab === 'warnings' && <AdminWarningsTab />}
      </div>
    </div>
  );
}
