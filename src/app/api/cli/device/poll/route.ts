import { NextResponse } from 'next/server';
import { pollDeviceLogin } from '@/server/hub.ts';
import { enforceRateLimit } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'cli', limit: 30, windowSeconds: 60 });
  if (limited) return limited;

  const url = new URL(req.url);
  const deviceCode = url.searchParams.get('deviceCode') || '';
  if (!deviceCode) {
    return NextResponse.json({ status: 'not_found' }, { status: 400 });
  }
  return NextResponse.json(await pollDeviceLogin(deviceCode));
}
