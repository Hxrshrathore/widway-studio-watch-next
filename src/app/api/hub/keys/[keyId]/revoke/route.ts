import { NextResponse } from 'next/server';
import { revokeApiKey } from '@/server/hub.ts';
import { requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, context: { params: Promise<{ keyId: string }> }) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { keyId } = await context.params;
  const ok = await revokeApiKey(auth.caller.uid, String(keyId));
  if (!ok) {
    return NextResponse.json({ error: 'API key not found.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
