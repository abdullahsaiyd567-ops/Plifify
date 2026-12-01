import React from 'react';

export interface PresetAvatar {
  id: string;
  label: string;
  bg: string;
  render: () => React.ReactNode;
}

export const DEFAULT_AVATAR_ID = 'avatar-01';

export const PRESET_AVATARS: PresetAvatar[] = [
  {
    id: 'avatar-01',
    label: 'Cobalt Studio',
    bg: '#DBEAFE',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#DBEAFE" />
        <circle cx="32" cy="25" r="11" fill="#2563EB" />
        <path d="M14 54c2-10 9-15 18-15s16 5 18 15" fill="#1D4ED8" />
        <circle cx="28.5" cy="24" r="1.6" fill="#FFFFFF" />
        <circle cx="35.5" cy="24" r="1.6" fill="#FFFFFF" />
        <path d="M28.5 28.5c2 1.8 5 1.8 7 0" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'avatar-02',
    label: 'Mint Fox',
    bg: '#DCFCE7',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#DCFCE7" />
        <path d="M16 18l10 10-8 8z" fill="#059669" />
        <path d="M48 18l-10 10 8 8z" fill="#059669" />
        <circle cx="32" cy="36" r="15" fill="#10B981" />
        <path d="M22 39c3 6 17 6 20 0l-10 11z" fill="#FFFFFF" />
        <circle cx="26.5" cy="33.5" r="2" fill="#064E3B" />
        <circle cx="37.5" cy="33.5" r="2" fill="#064E3B" />
        <circle cx="32" cy="40" r="2.2" fill="#064E3B" />
      </svg>
    ),
  },
  {
    id: 'avatar-03',
    label: 'Amber Bot',
    bg: '#FEF3C7',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#FEF3C7" />
        <line x1="32" y1="10" x2="32" y2="18" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="10" r="3" fill="#F59E0B" />
        <rect x="16" y="18" width="32" height="28" rx="9" fill="#F59E0B" />
        <rect x="21" y="25" width="22" height="10" rx="5" fill="#1E293B" />
        <circle cx="27" cy="30" r="2.2" fill="#38BDF8" />
        <circle cx="37" cy="30" r="2.2" fill="#38BDF8" />
        <line x1="25" y1="40" x2="39" y2="40" stroke="#FFFBEB" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'avatar-04',
    label: 'Slate Owl',
    bg: '#E2E8F0',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#E2E8F0" />
        <ellipse cx="32" cy="35" rx="16" ry="17" fill="#334155" />
        <circle cx="25" cy="30" r="6" fill="#FFFFFF" />
        <circle cx="39" cy="30" r="6" fill="#FFFFFF" />
        <circle cx="25" cy="30" r="2.6" fill="#0F172A" />
        <circle cx="39" cy="30" r="2.6" fill="#0F172A" />
        <path d="M29 36l3 4 3-4z" fill="#F59E0B" />
      </svg>
    ),
  },
  {
    id: 'avatar-05',
    label: 'Coral Cat',
    bg: '#FFE4E6',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#FFE4E6" />
        <path d="M16 20l6 14-10-2z" fill="#F43F5E" />
        <path d="M48 20l-6 14 10-2z" fill="#F43F5E" />
        <circle cx="32" cy="36" r="15" fill="#FB7185" />
        <circle cx="26.5" cy="34" r="2" fill="#FFFFFF" />
        <circle cx="37.5" cy="34" r="2" fill="#FFFFFF" />
        <path d="M29 40c1.5 1.5 4.5 1.5 6 0" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'avatar-06',
    label: 'Sky Panda',
    bg: '#E0F2FE',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#E0F2FE" />
        <circle cx="19" cy="21" r="6" fill="#0F172A" />
        <circle cx="45" cy="21" r="6" fill="#0F172A" />
        <circle cx="32" cy="35" r="16" fill="#FFFFFF" />
        <ellipse cx="25.5" cy="33" rx="4.2" ry="5" fill="#0F172A" />
        <ellipse cx="38.5" cy="33" rx="4.2" ry="5" fill="#0F172A" />
        <circle cx="25.5" cy="32.5" r="1.4" fill="#FFFFFF" />
        <circle cx="38.5" cy="32.5" r="1.4" fill="#FFFFFF" />
        <ellipse cx="32" cy="39" rx="2.6" ry="1.8" fill="#0F172A" />
      </svg>
    ),
  },
  {
    id: 'avatar-07',
    label: 'Indigo Prism',
    bg: '#E0E7FF',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#E0E7FF" />
        <polygon points="32,12 52,48 12,48" fill="#4F46E5" />
        <polygon points="32,12 52,48 32,48" fill="#6366F1" />
        <circle cx="32" cy="36" r="6" fill="#FFFFFF" />
        <circle cx="32" cy="36" r="2.5" fill="#312E81" />
      </svg>
    ),
  },
  {
    id: 'avatar-08',
    label: 'Teal Frog',
    bg: '#CCFBF1',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#CCFBF1" />
        <circle cx="22" cy="23" r="6.5" fill="#0D9488" />
        <circle cx="42" cy="23" r="6.5" fill="#0D9488" />
        <ellipse cx="32" cy="38" rx="17" ry="13" fill="#14B8A6" />
        <circle cx="22" cy="23" r="3.2" fill="#FFFFFF" />
        <circle cx="42" cy="23" r="3.2" fill="#FFFFFF" />
        <circle cx="22" cy="23" r="1.5" fill="#0F172A" />
        <circle cx="42" cy="23" r="1.5" fill="#0F172A" />
        <path d="M24 39c4 3.5 12 3.5 16 0" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'avatar-09',
    label: 'Citrus Bear',
    bg: '#FFEDD5',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#FFEDD5" />
        <circle cx="19" cy="22" r="6" fill="#EA580C" />
        <circle cx="45" cy="22" r="6" fill="#EA580C" />
        <circle cx="32" cy="35" r="16" fill="#F97316" />
        <ellipse cx="32" cy="39" rx="7" ry="5.5" fill="#FFEDD5" />
        <circle cx="25.5" cy="32" r="2" fill="#431407" />
        <circle cx="38.5" cy="32" r="2" fill="#431407" />
        <circle cx="32" cy="37.5" r="2.3" fill="#431407" />
      </svg>
    ),
  },
  {
    id: 'avatar-10',
    label: 'Pixel Pen',
    bg: '#EFF6FF',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#EFF6FF" />
        <path d="M32 13l14 22-6 15H24l-6-15z" fill="#2563EB" />
        <line x1="32" y1="13" x2="32" y2="33" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="32" cy="35" r="3.2" fill="#FFFFFF" />
        <rect x="23" y="48" width="18" height="4" rx="2" fill="#1E40AF" />
      </svg>
    ),
  },
  {
    id: 'avatar-11',
    label: 'Ocean Whale',
    bg: '#E0F2FE',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#E0F2FE" />
        <path d="M14 38c0-10 8-17 19-17s17 7 17 17c0 6-4 10-10 10H24c-6 0-10-4-10-10z" fill="#0284C7" />
        <path d="M22 44c5-4 15-4 20 0v4H22z" fill="#BAE6FD" />
        <circle cx="25" cy="34" r="2" fill="#FFFFFF" />
        <circle cx="39" cy="34" r="2" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'avatar-12',
    label: 'Cloud Bunny',
    bg: '#F1F5F9',
    render: () => (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill="#F1F5F9" />
        <rect x="21" y="10" width="7" height="19" rx="3.5" fill="#64748B" />
        <rect x="36" y="10" width="7" height="19" rx="3.5" fill="#64748B" />
        <circle cx="32" cy="39" r="14" fill="#475569" />
        <circle cx="27" cy="37" r="2" fill="#FFFFFF" />
        <circle cx="37" cy="37" r="2" fill="#FFFFFF" />
        <ellipse cx="32" cy="41.5" rx="2.5" ry="1.8" fill="#FB7185" />
      </svg>
    ),
  },
];

export function getAvatarById(avatarId?: string | null): PresetAvatar {
  const found = PRESET_AVATARS.find((item) => item.id === avatarId);
  return found ?? PRESET_AVATARS[0];
}
