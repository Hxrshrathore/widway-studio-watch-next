import { consumeSseTicket, registerSseListener, verifyCaller, type VerifiedCaller } from '@/server/hub.ts';
import { buildGitHubCaller, buildNextAuthCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ticketParam = url.searchParams.get('ticket') || undefined;
  const queryPreview = url.searchParams.get('preview') || undefined;

  let caller: VerifiedCaller | null = ticketParam ? await consumeSseTicket(ticketParam) : null;
  if (!caller) {
    caller = await verifyCaller(req.headers.get('authorization') || undefined, queryPreview);
  }
  if (!caller) {
    caller = await buildNextAuthCaller();
  }
  if (!caller) {
    caller = await buildGitHubCaller(req);
  }
  if (!caller) {
    return new Response(null, { status: 401 });
  }

  const encoder = new TextEncoder();
  const uid = caller.uid;

  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ ok: true, uid })}\n\n`);

      const unregister = registerSseListener(uid, (event, payload) => {
        send(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        send(': ping\n\n');
      }, 25000);

      cleanup = () => {
        clearInterval(heartbeat);
        unregister();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      req.signal.addEventListener('abort', cleanup, { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
