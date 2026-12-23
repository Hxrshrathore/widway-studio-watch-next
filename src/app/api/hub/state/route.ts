import { NextResponse } from 'next/server';
import { getHubState } from '@/server/hub.ts';
import { requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;
  return NextResponse.json(await getHubState(caller.uid, caller.email));
}
