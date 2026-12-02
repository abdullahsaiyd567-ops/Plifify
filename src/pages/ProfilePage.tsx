import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check, Edit3, LogOut, ShieldCheck, ChevronRight } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { PRESET_AVATARS, getAvatarById } from '../data/avatars';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PWAInstallProfileButton } from '../components/PWAInstallPrompt';

export function ProfilePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { profile, firebaseUser, signOut } = useAuth();
  const { showToast } = useToast();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [savingAvatarId, setSavingAvatarId] = useState<string | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (!profile || !firebaseUser) return null;

  const currentAvatar = getAvatarById(profile.avatarId);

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
      setEditingName(false);
      showToast('Display name updated.', 'success');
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

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-6">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-4 py-3.5 pt-safe">
        <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">Profile</h1>
      </header>

      <main className="p-4 space-y-4">
        {/* Identity Card */}
        <section className="bg-white rounded-2xl border border-[#E5EAF2] p-4 shadow-2xs">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#E5EAF2] shrink-0">
              {currentAvatar.render()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#0F172A] truncate">{profile.name}</h2>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide shrink-0 ${
                    profile.role === 'admin'
                      ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                      : 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  {profile.role}
                </span>
              </div>
              <p className="text-xs text-[#64748B] truncate mt-0.5">{profile.email}</p>
              <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                {profile.downloadCount} unique {profile.downloadCount === 1 ? 'file' : 'files'}{' '}
                downloaded
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#E5EAF2]">
            {!editingName ? (
              <button
                type="button"
                onClick={() => {
                  setNameInput(profile.name);
                  setEditingName(true);
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] hover:bg-[#EFF6FF] text-xs font-semibold text-[#0F172A] flex items-center justify-between transition-colors"
              >
                <span>Edit Display Name</span>
                <Edit3 className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              </button>
            ) : (
              <form onSubmit={handleSaveName} className="space-y-2.5">
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Display Name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={80}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#2563EB] bg-white text-sm text-[#0F172A] focus:outline-none"
                  autoFocus
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingName}
                    onClick={() => setEditingName(false)}
                    className="flex-1 min-h-[44px] rounded-xl border border-[#E5EAF2] bg-white text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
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
            )}
          </div>
        </section>

        {/* Admin Panel Shortcut */}
        {profile.role === 'admin' && (
          <button
            type="button"
            onClick={() => onNavigate('/adminplifify')}
            className="w-full min-h-[56px] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#0F172A]">Admin Panel</p>
                <p className="text-xs text-[#1E40AF]">Manage files, categories, users &amp; notices</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
          </button>
        )}

        <PWAInstallProfileButton />

        {/* Avatar Picker */}
        <section className="bg-white rounded-2xl border border-[#E5EAF2] p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">Choose Avatar</h2>
            <span className="text-xs text-[#64748B]">{currentAvatar.label}</span>
          </div>
          <div className="grid grid-cols-4 gap-2.5" role="radiogroup" aria-label="Preset avatars">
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
                  className={`relative aspect-square rounded-2xl p-1 border-2 transition-all focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                    selected
                      ? 'border-[#2563EB] bg-[#EFF6FF] scale-[0.98]'
                      : 'border-transparent hover:border-[#CBD5E1]'
                  }`}
                >
                  <div className="w-full h-full rounded-xl overflow-hidden">{avatar.render()}</div>
                  {selected && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                  )}
                  {isSavingThis && (
                    <span className="absolute inset-0 rounded-2xl bg-white/60 flex items-center justify-center">
                      <span className="w-4 h-4 border-2 border-[#2563EB]/25 border-t-[#2563EB] rounded-full animate-spin" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Logout */}
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="w-full min-h-[48px] bg-white hover:bg-[#FEF2F2] border border-[#E5EAF2] hover:border-[#FECACA] rounded-2xl px-4 flex items-center justify-center gap-2 text-sm font-semibold text-[#DC2626] transition-colors"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Log Out</span>
        </button>
      </main>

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
