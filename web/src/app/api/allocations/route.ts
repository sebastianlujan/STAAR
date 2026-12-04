import { allocationRequestSchema } from '../../../infrastructure/analytics/schema';
import { compareAllocations } from '../../../infrastructure/analytics/server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > 4096) {
    return Response.json({ status: 'invalid', reason: 'Request too large.' }, { status: 413 });
  }
  let raw: unknown;
  try {
    const reader = request.body?.getReader();
    let bytes = 0, text = '';
    const decoder = new TextDecoder();
    if (reader) while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) { await reader.cancel(); return Response.json({ status: 'invalid', reason: 'Request too large.' }, { status: 413 }); }
      text += decoder.decode(value, { stream: true });
    }
    raw = JSON.parse(text + decoder.decode());
  } catch { return Response.json({ status: 'invalid', reason: 'Invalid JSON request.' }, { status: 400 }); }
  const parsed = allocationRequestSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ status: 'invalid', reason: 'Invalid basket, amount, concentration cap or cost inputs.' }, { status: 400 });
  const snapshot = await compareAllocations(parsed.data);
  const status = snapshot.status === 'unavailable' ? 503 : snapshot.status === 'invalid' ? 422 : 200;
  return Response.json(snapshot, { status, headers: { 'cache-control': 'no-store' } });
}
