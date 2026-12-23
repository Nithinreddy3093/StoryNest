import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { StoryNestLogo } from './StoryNestLogo';
import {
  X,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Feather,
  Bookmark,
  Mail,
} from 'lucide-react';

interface AuthModalProps {
  navigate?: (route: string) => void;
}

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: 'bg-slate-700' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-400' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-400' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-emerald-400' };
  return { score: 4, label: 'Strong', color: 'bg-emerald-400' };
}

export const AuthModal: React.FC<AuthModalProps> = ({ navigate }) => {
  const {
    showAuthModal,
    setShowAuthModal,
    authModalMode,
    setAuthModalMode,
    authErrorCode,
    setAuthErrorCode,
    authErrorMessage,
    setAuthErrorMessage,
    pendingGoogleLinkEmail,
    login,
    signInWithGoogle,
    signup,
    resetPassword,
  } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'reader' | 'author'>('reader');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMismatch = authModalMode === 'signup' && confirmPassword.length > 0 && password !== confirmPassword;
  const passwordsMatch = authModalMode === 'signup' && confirmPassword.length > 0 && password === confirmPassword;

  // Pre-fill email if pending Google credential link triggered
  useEffect(() => {
    if (pendingGoogleLinkEmail && !email) {
      setEmail(pendingGoogleLinkEmail);
    }
  }, [pendingGoogleLinkEmail, email]);

  // Cooldown timer for password reset resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  // Lock body scroll & focus first field when modal opens
  useEffect(() => {
    if (!showAuthModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => {
      firstInputRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showAuthModal]);

  if (!showAuthModal) return null;

  const clearErrors = () => {
    setAuthErrorCode(null);
    setAuthErrorMessage(null);
  };

  const handleClose = () => {
    clearErrors();
    setResetSent(false);
    setShowAuthModal(false);
  };

  const switchMode = (next: 'login' | 'signup' | 'forgot') => {
    clearErrors();
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setAuthModalMode(next);
  };

  const handleLegalNav = (route: string) => {
    handleClose();
    if (navigate) {
      navigate(route);
    } else {
      const cleanPath = route.startsWith('/') ? route : `/${route}`;
      window.history.pushState(null, '', cleanPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleGoogleClick = async () => {
    clearErrors();
    setIsGoogleLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const cleanEmail = email.trim().toLowerCase();

    if (authModalMode === 'login') {
      setIsSubmitting(true);
      try {
        await login(cleanEmail, password);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (authModalMode === 'signup') {
      if (password !== confirmPassword) {
        setAuthErrorMessage('Passwords do not match. Please double-check both fields.');
        return;
      }
      setIsSubmitting(true);
      try {
        await signup(name.trim(), cleanEmail, password, role);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (authModalMode === 'forgot') {
      setIsSubmitting(true);
      try {
        const res = await resetPassword(cleanEmail);
        if (res.success) {
          setResetSent(true);
          setResendCooldown(30);
        }
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await resetPassword(email.trim().toLowerCase());
      if (res.success) {
        setResendCooldown(30);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBusy = isSubmitting || isGoogleLoading;
  const headingId = 'storynest-auth-title';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end md:items-center justify-center bg-[#04070d]/80 backdrop-blur-md md:p-6 animate-[fadeIn_160ms_ease-out]"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
    >
      <div
        ref={dialogRef}
        className="relative w-full md:max-w-[920px] max-h-[100dvh] md:max-h-[90vh] overflow-y-auto bg-[#0b111d] md:rounded-2xl rounded-t-3xl border border-slate-800/90 shadow-[0_32px_90px_rgba(0,0,0,0.75)] grid grid-cols-1 md:grid-cols-12 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:pt-0 md:pb-0"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* LEFT EDITORIAL BRAND PANEL (Desktop >= 768px) */}
        <div className="hidden md:flex md:col-span-5 flex-col justify-between p-9 bg-gradient-to-b from-[#0f1728] via-[#0b1220] to-[#080d18] border-r border-slate-800/80 relative overflow-hidden">
          <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 right-0 w-56 h-56 rounded-full bg-amber-400/5 blur-3xl pointer-events-none" />

          <div className="relative z-10">
            <StoryNestLogo size="md" />
          </div>

          <div className="relative z-10 space-y-6 my-auto py-8">
            <div className="space-y-3">
              <h2 className="font-serif-heading text-3xl font-semibold text-slate-50 leading-tight tracking-tight">
                Where every story finds a reader.
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                A quiet, warm corner for heartfelt fiction, serialized episodes, and distraction-free reading.
              </p>
            </div>

            <ul className="space-y-3.5 pt-2 text-sm text-slate-300">
              <li className="flex items-start gap-3">
                <BookOpen className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Sync reading progress seamlessly across phone and desktop</span>
              </li>
              <li className="flex items-start gap-3">
                <Bookmark className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Bookmark stories, save offline, and share favorite quotes</span>
              </li>
              <li className="flex items-start gap-3">
                <Feather className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Publish chapters or PDFs and connect directly with readers</span>
              </li>
            </ul>
          </div>

          <p className="relative z-10 text-xs text-slate-500">
            StoryNest · Stories that stay with you
          </p>
        </div>

        {/* RIGHT FORM PANEL */}
        <div className="md:col-span-7 px-6 sm:px-9 py-7 sm:py-9 flex flex-col justify-center">
          {/* Mobile Brand Mark */}
          <div className="md:hidden mb-6 pr-10">
            <StoryNestLogo size="sm" />
          </div>

          {authModalMode === 'forgot' ? (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Sign In
              </button>

              <div>
                <h1 id={headingId} className="font-serif-heading text-2xl font-semibold text-white tracking-tight">
                  {resetSent ? 'Check your inbox' : 'Reset your password'}
                </h1>
                <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                  {resetSent
                    ? `We sent a password reset link to ${email.trim().toLowerCase()}. Open it to set a new password.`
                    : 'Enter your email and we will send you a link to set or reset your StoryNest password.'}
                </p>
              </div>

              {resetSent ? (
                <div className="space-y-5 pt-1">
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-3.5 flex items-start gap-3">
                    <Mail className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-sm text-emerald-100/90 leading-relaxed">
                      Don&apos;t see it? Check your spam or promotions folder. It usually arrives within a minute.
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resendCooldown > 0 || isSubmitting}
                      className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-slate-200 font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="flex-1 min-h-[46px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {authErrorMessage && (
                    <div
                      role="alert"
                      className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-3 flex items-start gap-2.5 text-sm text-amber-100"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{authErrorMessage}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-reset-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email address
                    </label>
                    <input
                      ref={firstInputRef}
                      id="auth-reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={isBusy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070b14] border border-slate-700/90 text-slate-100 placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60 transition"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Send reset link
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Heading */}
              <div className="pr-8">
                <h1 id={headingId} className="font-serif-heading text-2xl font-semibold text-white tracking-tight">
                  {authModalMode === 'login' ? 'Welcome back' : 'Create your account'}
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  {authModalMode === 'login'
                    ? 'Sign in to pick up right where you left off.'
                    : 'Join readers and writers sharing stories that stay.'}
                </p>
              </div>

              {/* Segmented Switcher */}
              <div
                className="grid grid-cols-2 p-1 rounded-xl bg-[#070b14] border border-slate-800"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authModalMode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`min-h-[42px] rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    authModalMode === 'login'
                      ? 'bg-slate-800/95 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authModalMode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`min-h-[42px] rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    authModalMode === 'signup'
                      ? 'bg-slate-800/95 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {/* Google Primary Button */}
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={isBusy}
                className="w-full min-h-[48px] px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isGoogleLoading ? <Loader2 className="w-4 h-4 animate-spin text-slate-700" /> : <GoogleMark />}
                Continue with Google
              </button>

              {/* Hairline Divider */}
              <div className="relative flex items-center">
                <div className="flex-grow border-t border-slate-800" />
                <span className="shrink-0 mx-3 text-xs text-slate-500">or continue with email</span>
                <div className="flex-grow border-t border-slate-800" />
              </div>

              {/* Single Calm Inline Alert */}
              {authErrorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-3 flex items-start gap-2.5 text-sm text-amber-100/95 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p>{authErrorMessage}</p>
                    {authErrorCode === 'auth/email-already-in-use' && authModalMode === 'signup' && (
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="text-amber-300 hover:text-amber-200 font-medium underline underline-offset-2 text-xs cursor-pointer"
                      >
                        Switch to Sign In
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {authModalMode === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Full name
                      </label>
                      <input
                        ref={firstInputRef}
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        required
                        disabled={isBusy}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name or pen name"
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070b14] border border-slate-700/90 text-slate-100 placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60 transition"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-300 mb-1.5">I&apos;m here to:</span>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setRole('reader')}
                          disabled={isBusy}
                          className={`min-h-[44px] px-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                            role === 'reader'
                              ? 'bg-amber-500/12 border-amber-500/50 text-amber-200'
                              : 'bg-[#070b14] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          Read stories
                        </button>
                        <button
                          type="button"
                          onClick={() => setRole('author')}
                          disabled={isBusy}
                          className={`min-h-[44px] px-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                            role === 'author'
                              ? 'bg-amber-500/12 border-amber-500/50 text-amber-200'
                              : 'bg-[#070b14] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          <Feather className="w-4 h-4 shrink-0" />
                          Write &amp; publish
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Email address
                  </label>
                  <input
                    ref={authModalMode === 'login' ? firstInputRef : undefined}
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={isBusy}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070b14] border border-slate-700/90 text-slate-100 placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60 transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {authModalMode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs text-amber-400/90 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authModalMode === 'login' ? 'current-password' : 'new-password'}
                      required
                      disabled={isBusy}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authModalMode === 'login' ? 'Enter your password' : 'At least 6 characters'}
                      className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-[#070b14] border border-slate-700/90 text-slate-100 placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {authModalMode === 'signup' && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={`h-1 rounded-full transition-colors ${
                              level <= strength.score ? strength.color : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Password strength: <span className="text-slate-200 font-medium">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </div>

                {authModalMode === 'signup' && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        disabled={isBusy}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-[#070b14] border border-slate-700/90 text-slate-100 placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 disabled:opacity-60 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {passwordsMismatch && (
                      <p className="mt-1.5 text-xs text-rose-400">Passwords do not match yet.</p>
                    )}
                    {passwordsMatch && (
                      <p className="mt-1.5 text-xs text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Passwords match
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isBusy || passwordsMismatch}
                  className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer mt-1"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {authModalMode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>

              {/* Legal Links */}
              <p className="text-[11px] text-slate-500 text-center leading-relaxed pt-1">
                By continuing, you agree to StoryNest&apos;s{' '}
                <button
                  type="button"
                  onClick={() => handleLegalNav('terms')}
                  className="text-slate-400 hover:text-amber-300 underline underline-offset-2 cursor-pointer"
                >
                  Terms of Service
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => handleLegalNav('privacy')}
                  className="text-slate-400 hover:text-amber-300 underline underline-offset-2 cursor-pointer"
                >
                  Privacy Policy
                </button>
                .
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
