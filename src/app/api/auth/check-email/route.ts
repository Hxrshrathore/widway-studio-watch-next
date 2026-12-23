import { NextResponse } from 'next/server';
import { isNeonConfigured } from '@/server/config.ts';
import { getLocalCredentialsUserByEmail } from '@/server/credentialsLocal.ts';
import { enforceRateLimit, parseJsonBody } from '@/server/http.ts';
import { neonCheckEmailProviders } from '@/server/storage/neon.ts';
import { isValidEmail, normalizeEmail, resolveEmailFlow } from '@/src/lib/loginState.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'auth', limit: 30, windowSeconds: 60 });
  if (limited) return limited;

  const body = await parseJsonBody<{ email?: unknown }>(req);
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  try {
    const methods = isNeonConfigured()
      ? await neonCheckEmailProviders(email)
      : getLocalCredentialsUserByEmail(email)
        ? ['password']
        : [];
    return NextResponse.json({
      methods,
      flow: resolveEmailFlow(methods),
    });
  } catch {
    return NextResponse.json({ methods: [], flow: 'signup' });
  }
}
