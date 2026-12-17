import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Link } from 'react-router-dom';
import { AquaPulseLogo } from '../components/AquaPulseLogo';
import { RefractiveBackdrop } from '../components/RefractiveBackdrop';
import { auth, googleProvider } from '../firebase';

interface LoginPageProps {
  onEnterDemo?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onEnterDemo }) => {
  const [email, setEmail] = useState('rajesh@sahyadriwaters.in');
  const [password, setPassword] = useState('AquaPulse#2026');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleSignIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);
    setInfoNotice(null);
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setErrorMessage(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in window was closed before completing authentication.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RefractiveBackdrop>
      <section
        aria-label="Sign in"
        className="relative z-10 w-full max-w-md rounded-panel bg-surface/90 backdrop-blur-2xl border border-on-deep-teal/50 p-8 shadow-2xl space-y-8"
      >
        <header className="space-y-4 text-center flex flex-col items-center">
          <Link to="/landing" className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-deep-teal rounded-md">
            <AquaPulseLogo />
          </Link>
          <div className="space-y-1">
            <h1 className="font-headline text-[32px] leading-[40px] tracking-[-0.5px] font-semibold text-deep-teal">
              Welcome back
            </h1>
            <p className="font-body text-[13px] leading-[20px] text-deep-teal">
              Sign in to your bottling plant &amp; GST workspace
            </p>
          </div>
        </header>

        <form onSubmit={handleGoogleSignIn} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block font-label text-sm font-medium text-deep-teal mb-1">
              Workspace Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.in"
              className="w-full rounded-md border border-border-strong bg-surface px-4 py-2.5 font-body text-[15px] text-on-surface focus:border-deep-teal focus:outline-none focus:ring-2 focus:ring-deep-teal/20"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block font-label text-sm font-medium text-deep-teal mb-1">
              Access Passphrase
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-4 py-2.5 pr-12 font-body text-[15px] text-on-surface focus:border-deep-teal focus:outline-none focus:ring-2 focus:ring-deep-teal/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 px-4 flex items-center text-deep-teal hover:opacity-80"
              >
                <span className="material-symbols-outlined text-xl" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-border-strong text-deep-teal focus:ring-deep-teal"
              />
              <span className="font-body text-[13px] text-on-surface">Remember me</span>
            </label>
            <button
              type="button"
              onClick={() =>
                setInfoNotice(
                  'AquaPulse authenticates via verified Google Workspace SSO. Click "Sign in with Google" below to access your plant.'
                )
              }
              className="font-label text-xs font-medium text-deep-teal hover:underline"
            >
              Forgot password?
            </button>
          </div>

          {infoNotice && (
            <div className="rounded-md bg-mist px-3.5 py-2.5 text-xs text-deep-teal" role="status">
              {infoNotice}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-md bg-error/10 border border-error/30 px-3.5 py-2.5 text-xs text-error" role="alert">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-8 py-3.5 font-label text-sm font-semibold hover:scale-[1.01] active:scale-[0.99] transition-transform duration-150 disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{submitting ? 'Connecting workspace...' : 'Sign in with Google'}</span>
          </button>

          {onEnterDemo && (
            <button
              type="button"
              onClick={onEnterDemo}
              className="w-full inline-flex items-center justify-center rounded-full border border-border-strong bg-surface text-deep-teal px-6 py-2.5 font-label text-xs font-medium hover:bg-mist transition-colors cursor-pointer"
            >
              Preview Sample Plant Workspace
            </button>
          )}
        </form>

        <footer className="space-y-4 border-t border-border-subtle pt-4">
          <div className="rounded-card bg-mist p-4 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-deep-teal text-lg shrink-0 mt-0.5" aria-hidden="true">
              admin_panel_settings
            </span>
            <p className="font-body text-[13px] leading-[20px] text-deep-teal">
              Admins and sub-brand owners use the same login and are redirected automatically by role.
            </p>
          </div>

          <p className="text-center font-body text-[13px] text-deep-teal">
            New bottling plant?
            <Link to="/register" className="font-label text-xs font-semibold text-deep-teal underline ml-1.5">
              Register your company
            </Link>
          </p>
        </footer>
      </section>
    </RefractiveBackdrop>
  );
};
