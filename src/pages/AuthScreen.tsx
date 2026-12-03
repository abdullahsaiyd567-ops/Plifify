import React, { useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Mail, Lock, User as UserIcon, ArrowLeft, Eye, EyeOff, Palette, CheckCircle2 } from 'lucide-react';
import { auth } from '../lib/firebase';
import { getFriendlyAuthError } from '../lib/authErrors';
import { PENDING_DESIGNER_JOIN_KEY } from '../lib/designer';
import { PlififyLogo } from '../components/BrandMark';
import { DesignerJoinModal } from '../components/DesignerJoinModal';
import { useToast } from '../context/ToastContext';

type AuthStep = 'choices' | 'email' | 'reset';
type EmailMode = 'signin' | 'signup';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthScreen({ subtitle }: { subtitle?: string }) {
  const { showToast } = useToast();
  const [step, setStep] = useState<AuthStep>('choices');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');
  const [joinInfoOpen, setJoinInfoOpen] = useState(false);
  const [joiningDesigner, setJoiningDesigner] = useState(() => {
    try {
      return window.localStorage.getItem(PENDING_DESIGNER_JOIN_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const anyBusy = googleLoading || emailLoading || resetLoading;

  const setDesignerJoinIntent = (enabled: boolean) => {
    setJoiningDesigner(enabled);
    try {
      if (enabled) {
        window.localStorage.setItem(PENDING_DESIGNER_JOIN_KEY, '1');
      } else {
        window.localStorage.removeItem(PENDING_DESIGNER_JOIN_KEY);
      }
    } catch {
      // Ignore storage error
    }
  };

  const handleGoogleLogin = async () => {
    if (!auth || anyBusy) return;
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || anyBusy) return;
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (emailMode === 'signup' && trimmedName.length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (emailMode === 'signup' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setEmailLoading(true);
    try {
      if (emailMode === 'signin') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: trimmedName.slice(0, 80) });
      }
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err));
    } finally {
      setEmailLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || anyBusy) return;
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Enter a valid email address to reset your password.');
      return;
    }

    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      showToast('Password reset email sent. Check your inbox.', 'success');
      setStep('email');
      setEmailMode('signin');
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] flex flex-col justify-between p-6 pt-safe pb-safe">
      <div className="my-auto py-4">
        <div className="flex flex-col items-center text-center mb-7">
          <PlififyLogo size={56} />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0F172A]">
            {step === 'reset'
              ? 'Reset password'
              : joiningDesigner
                ? 'Join as Designer'
                : 'Sign in to Plifify'}
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B] max-w-[300px]">
            {subtitle ??
              (joiningDesigner
                ? 'সাইন ইন বা অ্যাকাউন্ট তৈরি করলেই Designer রেজিস্ট্রেশন ফর্ম ওপেন হবে।'
                : 'Browse, preview, and download PixelLab PLP project files.')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 shadow-xs animate-fade-in">
          {joiningDesigner && (
            <div className="mb-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-2.5 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 text-xs text-[#1E40AF] leading-relaxed">
                <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Designer মোড চালু আছে। সাইন ইন করলেই আবেদন ফর্ম ওপেন হবে।
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDesignerJoinIntent(false)}
                className="text-[11px] font-semibold text-[#2563EB] hover:underline shrink-0"
              >
                Cancel
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {step === 'choices' && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={anyBusy}
                onClick={handleGoogleLogin}
                className="w-full min-h-[48px] rounded-xl border border-[#E5EAF2] bg-white hover:bg-[#F7F9FC] text-[#0F172A] text-sm font-semibold px-4 flex items-center justify-center gap-3 transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                {googleLoading ? (
                  <span className="w-4 h-4 border-2 border-[#2563EB]/25 border-t-[#2563EB] rounded-full animate-spin" />
                ) : (
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.14 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.03 14.02c-.25-.73-.39-1.51-.39-2.32s.14-1.59.39-2.32V6.24H1.04C.38 7.56 0 9.05 0 11.7s.38 4.14 1.04 5.46l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.86 1.04 7.06l3.99 3.14c.98-2.94 3.73-5.45 6.97-5.45Z"
                    />
                  </svg>
                )}
                <span>{googleLoading ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <button
                type="button"
                disabled={anyBusy}
                onClick={() => {
                  setErrorMsg(null);
                  setStep('email');
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold px-4 flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Continue with Email</span>
              </button>

              {!joiningDesigner && !subtitle && (
                <div className="pt-2.5 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => setJoinInfoOpen(true)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E5EAF2] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[#0F172A] text-xs font-bold px-4 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Palette className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
                    <span>Join as Designer</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'email' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('choices');
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-2 -ml-2 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] rounded-lg"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>All sign-in options</span>
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Email authentication mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F7F9FC] border border-[#E5EAF2] mb-4"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={emailMode === 'signin'}
                  disabled={anyBusy}
                  onClick={() => {
                    setErrorMsg(null);
                    setEmailMode('signin');
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    emailMode === 'signin'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={emailMode === 'signup'}
                  disabled={anyBusy}
                  onClick={() => {
                    setErrorMsg(null);
                    setEmailMode('signup');
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    emailMode === 'signup'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3.5" noValidate>
                {emailMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Name
                    </label>
                    <div className="relative">
                      <UserIcon
                        className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your display name"
                        maxLength={80}
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
                        required
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      maxLength={160}
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {emailMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat your password"
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
                        required
                      />
                    </div>
                  </div>
                )}

                {emailMode === 'signin' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setStep('reset');
                      }}
                      className="min-h-[36px] px-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  {emailLoading && (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )}
                  <span>
                    {emailLoading
                      ? emailMode === 'signin'
                        ? 'Signing in...'
                        : 'Creating account...'
                      : emailMode === 'signin'
                        ? 'Sign In'
                        : 'Create Account'}
                  </span>
                </button>
              </form>
            </div>
          )}

          {step === 'reset' && (
            <div>
              <button
                type="button"
                disabled={anyBusy}
                onClick={() => {
                  setErrorMsg(null);
                  setStep('email');
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-2 -ml-2 mb-3 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] rounded-lg"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to sign in</span>
              </button>

              <form onSubmit={handlePasswordReset} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    Account Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {resetLoading && (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )}
                  <span>{resetLoading ? 'Sending link...' : 'Send Reset Link'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-[#64748B] pt-4">
        PixelLab PLP templates curated for mobile creators.
      </p>

      <DesignerJoinModal
        open={joinInfoOpen}
        onClose={() => setJoinInfoOpen(false)}
        proceedLabel="Continue to Sign Up"
        onProceed={() => {
          setJoinInfoOpen(false);
          setDesignerJoinIntent(true);
          setEmailMode('signup');
        }}
      />
    </div>
  );
}
