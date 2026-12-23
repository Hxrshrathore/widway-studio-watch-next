import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { isNeonConfigured, isSelfHostMode } from '@/server/config.ts';
import { createLocalCredentialsUser } from '@/server/credentialsLocal.ts';
import { enforceRateLimit, parseJsonBody } from '@/server/http.ts';
import { hashPassword } from '@/server/password.ts';
import { neonCreateCredentialsUser } from '@/server/storage/neon.ts';
import { isValidEmail, normalizeEmail, validateSignupInput } from '@/src/lib/loginState.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'auth', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const body = await parseJsonBody<{
    name?: unknown;
    email?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
  }>(req);

  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword =
    typeof body.confirmPassword === 'string' ? body.confirmPassword : password;

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  const validationError = validateSignupInput({ name, password, confirmPassword });
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const userId = `usr_${crypto.randomBytes(12).toString('hex')}`;
  const passwordHash = hashPassword(password);

  try {
    if (isNeonConfigured()) {
      const user = await neonCreateCredentialsUser({
        userId,
        email,
        displayName: name,
        passwordHash,
      });
      return NextResponse.json({ ok: true, user }, { status: 201 });
    }

    if (isSelfHostMode()) {
      const user = createLocalCredentialsUser({
        userId,
        email,
        displayName: name,
        passwordHash,
      });
      return NextResponse.json(
        { ok: true, user: { id: user.id, email: user.primaryEmail, displayName: user.displayName } },
        { status: 201 }
      );
    }

    return NextResponse.json(
      { error: 'Database is not configured yet. Set NEON_DATABASE_URL in server environment.' },
      { status: 503 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      return NextResponse.json(
        { code: 'EMAIL_EXISTS', error: 'An account with this email already exists. Enter your password to sign in.' },
        { status: 409 }
      );
    }
    console.error('Register error:', err);
    return NextResponse.json(
      { error: 'Unable to create your account right now. Please try again.' },
      { status: 500 }
    );
  }
}
