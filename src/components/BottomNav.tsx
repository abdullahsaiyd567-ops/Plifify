import React from 'react';
import { FolderOpen, LayoutGrid, Download, User } from 'lucide-react';

export type MainTab = 'files' | 'category' | 'downloads' | 'profile';

interface BottomNavProps {
  activeTab: MainTab;
  onNavigate: (path: string) => void;
  hidden?: boolean;
}

const NAV_ITEMS: { id: MainTab; label: string; path: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'files', label: 'Files', path: '/', icon: FolderOpen },
  { id: 'category', label: 'Category', path: '/category', icon: LayoutGrid },
  { id: 'downloads', label: 'My Download', path: '/downloads', icon: Download },
  { id: 'profile', label: 'Profile', path: '/profile', icon: User },
];

export function BottomNav({ activeTab, onNavigate, hidden = false }: BottomNavProps) {
  if (hidden) return null;

  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5EAF2] pb-safe"
    >
      <div className="grid grid-cols-4 h-[62px]">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.path)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#2563EB] ${
                isActive ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-xl transition-colors ${
                  isActive ? 'bg-[#EFF6FF]' : 'bg-transparent'
                }`}
              >
                <Icon className="w-[20px] h-[20px]" />
              </div>
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
