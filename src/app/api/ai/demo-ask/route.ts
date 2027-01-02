import { NextResponse } from 'next/server';
import { askWidwayAi } from '@/server/ai.ts';
import { enforceRateLimit, parseJsonBody } from '@/server/http.ts';
import { SAMPLE_SNAPSHOTS } from '@/src/shared/demoProjects.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'demo-ai', limit: 6, windowSeconds: 60 });
  if (limited) return limited;

  try {
    const body = await parseJsonBody<{ question?: unknown }>(req);
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 240) : '';
    if (!question) {
      return NextResponse.json({ error: 'A question is required.' }, { status: 400 });
    }
    const result = await askWidwayAi(question, SAMPLE_SNAPSHOTS.slice(0, 2));
    return NextResponse.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'next-depwatcher AI demo query failed.';
    return NextResponse.json({ error: message }, { status: message.includes('GEMINI_API_KEY') ? 503 : 502 });
  }
}
