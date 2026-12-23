import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowLeft, AlertCircle, Loader2, Terminal } from 'lucide-react';
import { auth, googleProvider } from '../firebase/config';
import { useTheme } from '../lib/theme';
import { AnimatedThemeToggler } from './ui/animated-theme-toggler';
import { BrandLogo } from './BrandLogo';
import { GitHubConnectButton } from './GitHubConnectButton';

interface LoginPageProps {
  cliCode: string | null;
  onBackToLanding: () => void;
  onEnterPreview: () => void;
  onSignedIn: () => void;
  onGitHubSignedIn: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  cliCode,
  onBackToLanding,
  onEnterPreview,
  onSignedIn,
  onGitHubSignedIn,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { theme, setTheme } = useTheme();

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSignedIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in window was closed before finishing.');
      } else if (msg.includes('popup-blocked')) {
        setError('Your browser blocked the Google sign-in popup. Allow popups or use the Preview Workspace below.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] text-[#1D1D1F]">
      <header className="flex h-14 items-center justify-between px-6">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to next-watch
        </button>
        <span className="inline-flex items-center gap-2 font-display text-[17px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white">
          <BrandLogo size={22} title="next-watch logo" />
          next-watch
        </span>
        <div className="flex w-24 justify-end">
          <AnimatedThemeToggler
            theme={theme}
            onThemeChange={setTheme}
            duration={450}
            variant="circle"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5] dark:hover:bg-[#252932]"
          />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-[420px]">
          {cliCode && (
            <div className="mb-4 flex items-start gap-3 rounded-[20px] border border-[#0071E3]/20 bg-[#EDF5FF] px-4 py-3.5 text-xs text-[#004A99]">
              <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]" />
              <div>
                <p className="font-semibold text-[#1D1D1F]">Authorize CLI Device</p>
                <p className="mt-0.5 leading-relaxed">
                  Sign in to approve terminal code{' '}
                  <span className="font-mono font-semibold text-[#0071E3]">{cliCode}</span>{' '}
                  and link your Next.js repo to your single developer hub.
                </p>
              </div>
            </div>
          )}

          <div className="apple-card rounded-[28px] p-8 sm:p-9">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#1D1D1F] dark:bg-[#22252E] dark:text-white">
                <BrandLogo size={36} title="next-watch logo" />
              </div>
              <h1 className="mt-5 font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F]">
                Sign in to next-watch
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E73]">
                One unified dashboard for all your Next.js repos, API keys, hidden dependency scans, and live alerts. Built by{' '}
                <a
                  href="https://wideway-studio.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#1D1D1F] underline decoration-black/20 underline-offset-2 transition-colors hover:text-[#0071E3] dark:decoration-white/25"
                >
                  Wideway Studio
                </a>
                , Ranchi.
              </p>
            </div>

            {error && (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#D70015]/20 bg-[#FFF2F2] px-3.5 py-2.5 text-xs text-[#B30012]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015]" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-7 space-y-3">
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#0071E3] px-5 py-3 text-[14px] font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.8 10.2h-9.6v3.9h5.5c-.2 1.3-1.5 3.7-5.5 3.7-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C17.1 3.1 14.9 2.2 12.2 2.2 6.8 2.2 2.4 6.6 2.4 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.7-.1-1.3-.2-2z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              <GitHubConnectButton
                label="Login with GitHub"
                variant="dark"
                className="w-full py-3"
                onConnected={onGitHubSignedIn}
                onError={(msg) => setError(msg)}
              />

              <div className="relative py-2 text-center">
                <div className="absolute inset-x-0 top-1/2 border-t border-black/[0.06]" />
                <span className="relative bg-white px-3 text-[11px] text-[#86868B]">or</span>
              </div>

              <button
                type="button"
                onClick={onEnterPreview}
                className="w-full rounded-full border border-black/[0.12] bg-white px-5 py-2.5 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
              >
                Continue to Preview Workspace
              </button>
            </div>

            <p className="mt-6 text-center text-[11px] leading-relaxed text-[#86868B]">
              Sign in with GitHub to automatically sync all your repositories and let AI install the watcher on any branch. Google sign-in persists projects, alerts, and API key metadata to your cloud workspace.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
