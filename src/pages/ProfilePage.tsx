import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Check,
  ChevronRight,
  Clock,
  Edit3,
  Heart,
  LogOut,
  Palette,
  ShieldCheck,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { mapDesignerProfile } from '../lib/designer';
import { PRESET_AVATARS, getAvatarById } from '../data/avatars';
import type { DesignerProfile } from '../types/models';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DesignerJoinModal } from '../components/DesignerJoinModal';
import { PWAInstallProfileButton } from '../components/PWAInstallPrompt';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { DesignerStudioPage } from './DesignerStudioPage';

export function ProfilePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { profile, firebaseUser, signOut } = useAuth();
  const { favorites } = useFavorites();
  const { showToast } = useToast();

  const [designerProfile, setDesignerProfile] = useState<DesignerProfile | null>(null);
  const [checkedDesigner, setCheckedDesigner] = useState(false);

  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [savingAvatarId, setSavingAvatarId] = useState<string | null>(null);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!db || !firebaseUser) {
      setCheckedDesigner(true);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'designerProfiles', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setDesignerProfile(mapDesignerProfile(snap.id, snap.data()));
        } else {
          setDesignerProfile(null);
        }
        setCheckedDesigner(true);
      },
      () => {
        setDesignerProfile(null);
        setCheckedDesigner(true);
      },
    );
    return () => unsub();
  }, [firebaseUser]);

  if (!profile || !firebaseUser) return null;

  // Approved Designers get a completely distinct YT-Studio Creator Profile workspace
  if (designerProfile?.status === 'approved') {
    return (
      <DesignerStudioPage
        embeddedInProfile
        onBack={() => onNavigate('/')}
        onNavigate={onNavigate}
      />
    );
  }

  const currentAvatar = getAvatarById(profile.avatarId);

  const openEditSheet = () => {
    setNameInput(profile.name);
    setEditSheetOpen(true);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || savingName) return;
    const trimmed = nameInput.trim();
    if (trimmed.length < 1 || trimmed.length > 80) {
      showToast('Name must be between 1 and 80 characters.', 'error');
      return;
    }

    setSavingName(true);
    const userPath = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        name: trimmed,
        lastLoginAt: serverTimestamp(),
      });
      setEditSheetOpen(false);
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast('Could not update display name.', 'error');
      try {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setSavingName(false);
    }
  };

  const handleSelectAvatar = async (avatarId: string) => {
    if (!db || savingAvatarId || avatarId === profile.avatarId) return;
    setSavingAvatarId(avatarId);
    const userPath = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        avatarId,
        lastLoginAt: serverTimestamp(),
      });
      showToast('Avatar updated.', 'success');
    } catch (err) {
      showToast('Could not save avatar.', 'error');
      try {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setSavingAvatarId(null);
    }
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
      setLogoutOpen(false);
    } catch {
      showToast('Could not log out. Please try again.', 'error');
    } finally {
      setLoggingOut(false);
    }
  };

  const hasPendingOrRejected =
    designerProfile?.status === 'pending' || designerProfile?.status === 'rejected';

  const handleDesignerEntry = () => {
    if (hasPendingOrRejected) {
      onNavigate('/designer');
    } else {
      setJoinModalOpen(true);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-6">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-4 py-3.5 pt-safe flex items-center justify-between">
        <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">Profile</h1>
        <button
          type="button"
          onClick={openEditSheet}
          className="min-h-[36px] px-3 rounded-xl bg-[#F7F9FC] border border-[#E5EAF2] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 transition-colors"
        >
          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Edit</span>
        </button>
      </header>

      <main className="p-4 space-y-4 animate-fade-in">
        {/* Clean Minimal Identity Card */}
        <section className="bg-white rounded-2xl border border-[#E5EAF2] p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={openEditSheet}
              aria-label="Edit avatar and name"
              className="relative w-16 h-16 rounded-2xl overflow-hidden border border-[#E5EAF2] shrink-0 active:scale-95 transition-transform"
            >
              {currentAvatar.render()}
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-base font-bold text-[#0F172A] truncate">{profile.name}</h2>
                {profile.role === 'admin' && (
                  <VerifiedBadge variant="red-animated" size={18} showText />
                )}
              </div>
              <p className="text-xs text-[#64748B] truncate mt-0.5">{profile.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3.5 border-t border-[#F1F5F9]">
            <button
              type="button"
              onClick={() => onNavigate('/downloads')}
              className="rounded-xl bg-[#F7F9FC] hover:bg-[#EFF6FF] py-2.5 px-3 text-left transition-colors"
            >
              <p className="text-lg font-bold text-[#0F172A] tabular-nums leading-none">
                {profile.downloadCount}
              </p>
              <p className="text-[11px] font-medium text-[#64748B] mt-1">Downloaded</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/saved')}
              className="rounded-xl bg-[#F7F9FC] hover:bg-[#EFF6FF] py-2.5 px-3 text-left transition-colors"
            >
              <p className="text-lg font-bold text-[#0F172A] tabular-nums leading-none">
                {favorites.length}
              </p>
              <p className="text-[11px] font-medium text-[#64748B] mt-1">Saved</p>
            </button>
          </div>
        </section>

        {/* Grouped Menu List */}
        <section className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden shadow-2xs">
          {profile.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('/adminplifify')}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FEF2F2]/60 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-[#0F172A]">Admin Panel</p>
                    <VerifiedBadge variant="red-animated" size={14} />
                  </div>
                  <p className="text-xs text-[#64748B] truncate">
                    Files, designer approvals &amp; notices
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('/saved')}
            className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                <Heart className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0F172A]">Saved Templates</p>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {favorites.length} bookmarked {favorites.length === 1 ? 'file' : 'files'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
          </button>

          {checkedDesigner && (
            <button
              type="button"
              onClick={handleDesignerEntry}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#EFF6FF]/60 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    designerProfile?.status === 'pending'
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-[#EFF6FF] text-[#2563EB]'
                  }`}
                >
                  {designerProfile?.status === 'pending' ? (
                    <Clock className="w-4.5 h-4.5" aria-hidden="true" />
                  ) : (
                    <Palette className="w-4.5 h-4.5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A]">
                    {designerProfile?.status === 'pending'
                      ? 'Designer Application Pending'
                      : designerProfile?.status === 'rejected'
                        ? 'Designer Application'
                        : 'Join as Designer'}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">
                    {designerProfile?.status === 'pending'
                      ? 'Admin অনুমোদনের অপেক্ষায় আছে'
                      : designerProfile?.status === 'rejected'
                        ? 'তথ্য সংশোধন করে পুনরায় আবেদন করুন'
                        : 'নিজের তৈরি .plp ফাইল শেয়ার করুন'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
            </button>
          )}
        </section>

        <PWAInstallProfileButton />

        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="w-full min-h-[48px] bg-white hover:bg-[#FEF2F2] border border-[#E5EAF2] hover:border-[#FECACA] rounded-2xl px-4 flex items-center justify-center gap-2 text-sm font-semibold text-[#DC2626] transition-colors"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Log Out</span>
        </button>
      </main>

      {/* Clean Slide-Up Modal Sheet for Display Name + Avatar Selection */}
      {editSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-sheet-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/50 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
          onClick={() => setEditSheetOpen(false)}
        >
          <div
            className="w-full max-w-[400px] bg-white rounded-3xl border border-[#E5EAF2] shadow-xl overflow-hidden animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between">
              <h2 id="edit-profile-sheet-title" className="text-base font-bold text-[#0F172A]">
                Edit Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditSheetOpen(false)}
                aria-label="Close"
                className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#64748B] hover:bg-[#F7F9FC]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#0F172A]">Choose Avatar</span>
                  <span className="text-[11px] text-[#64748B]">{currentAvatar.label}</span>
                </div>
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Preset avatars">
                  {PRESET_AVATARS.map((avatar) => {
                    const selected = profile.avatarId === avatar.id;
                    const isSavingThis = savingAvatarId === avatar.id;
                    return (
                      <button
                        key={avatar.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={avatar.label}
                        disabled={Boolean(savingAvatarId)}
                        onClick={() => handleSelectAvatar(avatar.id)}
                        className={`relative aspect-square rounded-xl p-1 border-2 transition-all ${
                          selected
                            ? 'border-[#2563EB] bg-[#EFF6FF]'
                            : 'border-transparent hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="w-full h-full rounded-lg overflow-hidden">
                          {avatar.render()}
                        </div>
                        {selected && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#2563EB] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" aria-hidden="true" />
                          </span>
                        )}
                        {isSavingThis && (
                          <span className="absolute inset-0 rounded-xl bg-white/60 flex items-center justify-center">
                            <span className="w-4 h-4 border-2 border-[#2563EB]/25 border-t-[#2563EB] rounded-full animate-spin" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleSaveName} className="space-y-3 pt-2 border-t border-[#F1F5F9]">
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-semibold text-[#0F172A] mb-1"
                  >
                    Display Name
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={80}
                    required
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingName}
                    onClick={() => setEditSheetOpen(false)}
                    className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF2] bg-white text-xs font-semibold text-[#64748B]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingName}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    {savingName && (
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    <span>Save Name</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <DesignerJoinModal
        open={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        onProceed={() => {
          setJoinModalOpen(false);
          onNavigate('/designer');
        }}
      />

      <ConfirmDialog
        open={logoutOpen}
        title="Log out of Plifify?"
        message="You will need to sign in again to download PLP files and view your download history."
        confirmLabel="Log Out"
        destructive
        loading={loggingOut}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
