import { NextResponse } from 'next/server';
import { deleteOwnerProject } from '@/server/hub.ts';
import { requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, context: { params: Promise<{ projectId: string }> }) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { projectId } = await context.params;
  const ok = await deleteOwnerProject(auth.caller.uid, String(projectId));
  if (!ok) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
