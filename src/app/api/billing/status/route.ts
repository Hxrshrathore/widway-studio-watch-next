import { NextResponse } from 'next/server';
import { getBillingStatus } from '@/server/storage/billing.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getBillingStatus());
}
