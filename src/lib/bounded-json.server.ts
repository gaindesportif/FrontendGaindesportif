import type { NextRequest } from 'next/server';

export async function readBoundedBody(request: NextRequest) {
  if (Number(request.headers.get('content-length') || 0) > 32768) return { status: 413 as const };
  const reader = request.body?.getReader();
  if (!reader) return { status: 400 as const };
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > 32768) {
        await reader.cancel();
        return { status: 413 as const };
      }
      chunks.push(part.value);
    }
    const joined = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      data: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(joined)) as unknown,
    };
  } catch {
    return { status: 400 as const };
  } finally {
    reader.releaseLock();
  }
}
