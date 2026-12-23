import { NextResponse } from 'next/server';
import { startDeviceLogin } from '@/server/hub.ts';
import { enforceRateLimit } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'cli', limit: 30, windowSeconds: 60 });
  if (limited) return limited;
  return NextResponse.json(await startDeviceLogin());
}
