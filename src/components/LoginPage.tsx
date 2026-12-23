import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Terminal,
} from 'lucide-react';
import { auth } from '../firebase/config';
import { useTheme } from '../lib/theme';
import {
  isEmailAlreadyInUseError,
  isValidEmail,
  loadLastLoginMethod,
  mapFirebaseAuthError,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  resolveEmailFlow,
  saveLastLoginMethod,
  validatePasswordInput,
  validateSignupInput,
  type LoginMethod,
} from '../lib/loginState';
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

type EmailStep = 'email' | 'login' | 'signup';

const LastUsedBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center rounded-full border border-[#0071E3]/25 bg-[#EDF5FF] px-2 py-0.5 text-[10px] font-semibold tracking-[0.01em] text-[#0071E3] shadow-xs dark:border-[#0A84FF]/35 dark:bg-[#0E243D] dark:text-[#66B2FF] ${className}`}
  >
    Last used
  </span>
);

export const LoginPage: React.FC<LoginPageProps> = ({
  cliCode,
  onBackToLanding,
  onEnterPreview,
  onSignedIn,
  onGitHubSignedIn,
}) => {
  const { theme, setTheme } = useTheme();
  const [lastMethod, setLastMethod] = useState<LoginMethod | null>(() => loadLastLoginMethod());

  const [step, setStep] = useState<EmailStep>('email');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (step === 'login') {
        passwordInputRef.current?.focus();
      } else if (step === 'signup') {
        nameInputRef.current?.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 120);
    return () => window.clearTimeout(id);
  }, [step]);

  const recordLoginMethod = (method: LoginMethod) => {
    saveLastLoginMethod(method);
    setLastMethod(method);
  };

  const resetMessages = () => {
    setError(null);
    setInfo(null);
  };

  const handleChangeEmail = () => {
    resetMessages();
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setStep('email');
  };

  const handleEmailContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) {
      setError('Please enter a valid email address.');
      return;
    }

    setEmail(normalized);
    setLoading(true);
    try {
      const methods = await fetchSignInMethodsForEmail(auth, normalized);
      const resolution = resolveEmailFlow(methods);
      if (resolution === 'login') {
        setStep('login');
      } else if (resolution === 'github_only') {
        setInfo('This email is linked with GitHub. Use "Login with GitHub" above to sign in.');
      } else {
        setStep('signup');
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (err && typeof err === 'object' && 'code' in err && err.code === 'auth/operation-not-allowed') {
        setError(mapped);
      } else {
        // Gracefully proceed to inline sign-up when enumeration lookup is restricted
        setStep('signup');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const validationError = validatePasswordInput(password);
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
      recordLoginMethod('email');
      onSignedIn();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const validationError = validateSignupInput({ name, password, confirmPassword });
    if (validationError) {
      setError(validationError);
      return;
    }

    const normalized = normalizeEmail(email);
    setLoading(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, normalized, password);
      const trimmedName = name.trim();
      if (trimmedName) {
        await updateProfile(credential.user, { displayName: trimmedName }).catch(() => undefined);
      }
      // Non-blocking verification email so profile syncs cleanly once confirmed
      sendEmailVerification(credential.user).catch(() => undefined);
      recordLoginMethod('email');
      onSignedIn();
    } catch (err) {
      if (isEmailAlreadyInUseError(err)) {
        // Smoothly switch to password login on the same page
        setConfirmPassword('');
        setStep('login');
        setInfo('An account with this email already exists — enter your password to sign in.');
      } else {
        setError(mapFirebaseAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    resetMessages();
    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) {
      setError('Enter a valid email address first to receive a reset link.');
      return;
    }

    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, normalized);
      setInfo(`Password reset link sent to ${normalized}. Check your inbox and spam folder.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setResetLoading(false);
    }
  };

  const heading =
    step === 'login'
      ? 'Welcome back'
      : step === 'signup'
        ? 'Create your account'
        : 'Sign in to next-watch';

  const subtitle =
    step === 'login'
      ? 'Enter your password to unlock your Next.js workspace.'
      : step === 'signup'
        ? 'No account found for this email yet — finish setting it up right here.'
        : 'One unified dashboard for your Next.js repos, API keys, phantom imports, and live alerts.';

  const inputClass =
    'w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15 dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-[#F5F5F7] dark:placeholder:text-[#86868B] dark:focus:border-[#4DA3FF] dark:focus:ring-[#4DA3FF]/20';

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] text-[#1D1D1F] transition-colors dark:bg-[#0D0E11] dark:text-[#F5F5F7]">
      <header className="flex h-14 items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to next-watch
        </button>
        <span className="inline-flex items-center gap-2 font-display text-[17px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white">
          <BrandLogo size={22} title="next-watch logo" />
          next-watch
        </span>
        <div className="flex w-20 justify-end sm:w-24">
          <AnimatedThemeToggler
            theme={theme}
            onThemeChange={setTheme}
            duration={450}
            variant="circle"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5] dark:hover:bg-[#252932]"
          />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-6 sm:py-12">
        <div className="w-full max-w-[428px]">
          {cliCode && (
            <div className="mb-4 flex items-start gap-3 rounded-[20px] border border-[#0071E3]/20 bg-[#EDF5FF] px-4 py-3.5 text-xs text-[#004A99] dark:border-[#0A84FF]/30 dark:bg-[#0E223A] dark:text-[#B8D8FF]">
              <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3] dark:text-[#66B2FF]" />
              <div>
                <p className="font-semibold text-[#1D1D1F] dark:text-white">Authorize CLI Device</p>
                <p className="mt-0.5 leading-relaxed">
                  Sign in to approve terminal code{' '}
                  <span className="font-mono font-semibold text-[#0071E3] dark:text-[#66B2FF]">
                    {cliCode}
                  </span>{' '}
                  and link your Next.js repo to your single developer hub.
                </p>
              </div>
            </div>
          )}

          <div className="apple-card rounded-[28px] p-7 sm:p-9">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#1D1D1F] dark:bg-[#22252E] dark:text-white">
                <BrandLogo size={36} title="next-watch logo" />
              </div>
              <h1 className="mt-5 font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F] dark:text-white">
                {heading}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6]">
                {subtitle}
              </p>
            </div>

            <AnimatePresence initial={false} mode="popLayout">
              {error && (
                <motion.div
                  key="auth-error"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="alert"
                  className="mt-5 flex items-start gap-2 rounded-xl border border-[#D70015]/20 bg-[#FFF2F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#B30012] dark:border-[#FF453A]/30 dark:bg-[#311416] dark:text-[#FF9E96]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015] dark:text-[#FF6961]" />
                  <span>{error}</span>
                </motion.div>
              )}

              {info && !error && (
                <motion.div
                  key="auth-info"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="status"
                  className="mt-5 flex items-start gap-2 rounded-xl border border-[#0071E3]/20 bg-[#EDF5FF] px-3.5 py-2.5 text-xs leading-relaxed text-[#004A99] dark:border-[#0A84FF]/30 dark:bg-[#0E223A] dark:text-[#B8D8FF]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3] dark:text-[#66B2FF]" />
                  <span>{info}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-7 space-y-5">
              {/* GitHub OAuth */}
              <div className="relative">
                <GitHubConnectButton
                  label="Login with GitHub"
                  variant="dark"
                  className="w-full py-3"
                  onConnected={() => {
                    recordLoginMethod('github');
                    onGitHubSignedIn();
                  }}
                  onError={(msg) => {
                    setInfo(null);
                    setError(msg);
                  }}
                />
                {lastMethod === 'github' && (
                  <LastUsedBadge className="pointer-events-none absolute -top-2.5 right-4" />
                )}
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.1]" />
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#86868B] dark:text-[#8E8E93]">
                  or continue with email
                </span>
                <div className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.1]" />
              </div>

              {/* Unified Single-Field Email Flow */}
              <AnimatePresence mode="wait" initial={false}>
                {step === 'email' && (
                  <motion.form
                    key="step-email"
                    onSubmit={handleEmailContinue}
                    noValidate
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="space-y-3"
                  >
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label
                          htmlFor="login-email"
                          className="text-[12px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA]"
                        >
                          Email address
                        </label>
                        {lastMethod === 'email' && <LastUsedBadge />}
                      </div>
                      <input
                        ref={emailInputRef}
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        placeholder="you@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 py-3 text-[14px] font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Checking email…
                        </>
                      ) : (
                        <>
                          Continue
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </motion.form>
                )}

                {step === 'login' && (
                  <motion.form
                    key="step-login"
                    onSubmit={handleEmailLogin}
                    noValidate
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 dark:border-white/[0.1] dark:bg-[#1C1F26]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-mono text-[12px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {email}
                        </span>
                        {lastMethod === 'email' && <LastUsedBadge className="shrink-0" />}
                      </div>
                      <button
                        type="button"
                        onClick={handleChangeEmail}
                        className="shrink-0 text-[12px] font-medium text-[#0071E3] transition-opacity hover:opacity-80 dark:text-[#66B2FF]"
                      >
                        Change
                      </button>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="text-[12px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA]"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          disabled={resetLoading}
                          onClick={handleForgotPassword}
                          className="text-[12px] font-medium text-[#0071E3] transition-opacity hover:opacity-80 disabled:opacity-50 dark:text-[#66B2FF]"
                        >
                          {resetLoading ? 'Sending…' : 'Forgot password?'}
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          ref={passwordInputRef}
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder="Enter your password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={`${inputClass} pr-10`}
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-white"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 py-3 text-[14px] font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Signing in…
                        </>
                      ) : (
                        'Sign in'
                      )}
                    </button>

                    <p className="text-center text-[12px] text-[#6E6E73] dark:text-[#A1A1A6]">
                      New to next-watch?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setStep('signup');
                        }}
                        className="font-medium text-[#0071E3] transition-opacity hover:opacity-80 dark:text-[#66B2FF]"
                      >
                        Create an account
                      </button>
                    </p>
                  </motion.form>
                )}

                {step === 'signup' && (
                  <motion.form
                    key="step-signup"
                    onSubmit={handleEmailSignup}
                    noValidate
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 dark:border-white/[0.1] dark:bg-[#1C1F26]">
                      <span className="truncate font-mono text-[12px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {email}
                      </span>
                      <button
                        type="button"
                        onClick={handleChangeEmail}
                        className="shrink-0 text-[12px] font-medium text-[#0071E3] transition-opacity hover:opacity-80 dark:text-[#66B2FF]"
                      >
                        Change
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-name"
                        className="mb-1.5 block text-[12px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA]"
                      >
                        Full name
                      </label>
                      <input
                        ref={nameInputRef}
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Aarav Verma"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="signup-password"
                        className="mb-1.5 block text-[12px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA]"
                      >
                        Create password
                      </label>
                      <div className="relative">
                        <input
                          id="signup-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={`${inputClass} pr-10`}
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-white"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-confirm-password"
                        className="mb-1.5 block text-[12px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA]"
                      >
                        Confirm password
                      </label>
                      <input
                        id="signup-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 py-3 text-[14px] font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Creating account…
                        </>
                      ) : (
                        'Create account'
                      )}
                    </button>

                    <p className="text-center text-[12px] text-[#6E6E73] dark:text-[#A1A1A6]">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          resetMessages();
                          setConfirmPassword('');
                          setStep('login');
                        }}
                        className="font-medium text-[#0071E3] transition-opacity hover:opacity-80 dark:text-[#66B2FF]"
                      >
                        Sign in instead
                      </button>
                    </p>
                  </motion.form>
                )}
              </AnimatePresence>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onEnterPreview}
                  className="w-full rounded-full border border-black/[0.12] bg-white px-5 py-2.5 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-transparent dark:text-[#E5E5EA] dark:hover:bg-[#1C1F26]"
                >
                  Continue to Preview Workspace
                </button>
              </div>
            </div>

            <p className="mt-6 text-center text-[11px] leading-relaxed text-[#86868B] dark:text-[#8E8E93]">
              Built by{' '}
              <a
                href="https://wideway-studio.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#1D1D1F] underline decoration-black/20 underline-offset-2 transition-colors hover:text-[#0071E3] dark:text-[#D1D1D6] dark:decoration-white/25 dark:hover:text-[#66B2FF]"
              >
                Wideway Studio
              </a>
              , Ranchi. Sign in with GitHub to sync repositories, or use email to manage projects, API keys, and alerts.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
