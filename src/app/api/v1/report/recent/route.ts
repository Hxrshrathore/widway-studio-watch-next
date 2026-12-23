import { NextResponse } from 'next/server';
import { getUserPlan } from '@/server/hub.ts';
import { requireCaller } from '@/server/http.ts';
import { getDailyReportCount, getRecentReports } from '@/server/reporting.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;
  const plan = await getUserPlan(caller.uid);
  const [dailyCount, reports] = await Promise.all([
    getDailyReportCount(caller.uid, plan.tier),
    getRecentReports(caller.uid, plan.tier),
  ]);
  return NextResponse.json({ plan, dailyCount, reports });
}
