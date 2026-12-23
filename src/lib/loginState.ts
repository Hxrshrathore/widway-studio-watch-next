export type LoginMethod = 'github' | 'email';

export type EmailFlowResolution = 'login' | 'signup' | 'github_only';

export const LAST_LOGIN_METHOD_KEY = 'next_watch_last_login_method';

export const MIN_PASSWORD_LENGTH = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email);
}

export function resolveEmailFlow(signInMethods: readonly string[]): EmailFlowResolution {
  if (signInMethods.includes('password')) {
    return 'login';
  }
  if (signInMethods.includes('github.com')) {
    return 'github_only';
  }
  return 'signup';
}

export interface SignupValidationInput {
  name: string;
  password: string;
  confirmPassword: string;
}

export function validateSignupInput(input: SignupValidationInput): string | null {
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    return 'Please enter your name (at least 2 characters).';
  }
  if (trimmedName.length > 100) {
    return 'Name must be 100 characters or fewer.';
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (input.password !== input.confirmPassword) {
    return 'Passwords do not match. Please re-enter them.';
  }
  return null;
}

export function validatePasswordInput(password: string): string | null {
  if (!password) {
    return 'Please enter your password.';
  }
  return null;
}

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return '';
}

export function isEmailAlreadyInUseError(err: unknown): boolean {
  return getFirebaseErrorCode(err) === 'auth/email-already-in-use';
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Try again or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Enter your password to sign in.';
    case 'auth/weak-password':
      return `Please choose a stronger password (at least ${MIN_PASSWORD_LENGTH} characters).`;
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet. Turn it on in Firebase Console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support if you need help.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Unable to complete sign-in. Please try again.';
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage may be unavailable in restricted contexts
  }
  return null;
}

export function loadLastLoginMethod(storage: StorageLike | null = getDefaultStorage()): LoginMethod | null {
  if (!storage) return null;
  try {
    const value = storage.getItem(LAST_LOGIN_METHOD_KEY);
    if (value === 'github' || value === 'email') {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastLoginMethod(
  method: LoginMethod,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(LAST_LOGIN_METHOD_KEY, method);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
