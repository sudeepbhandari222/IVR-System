/**
 * app/api/audio/[file]/route.js
 * ------------------------------------------------------------
 * Serves stored citizen voice recordings back to the Live Web Mirror
 * and Ward Officer Desk HTML5 audio players.
 */

import { readAudioFile } from '../../../../lib/serverStore';

export const dynamic = 'force-dynamic';

/**
 * GET /api/audio/[file]
 * Purpose: Reads a UUID-validated voice clip from `.ivr-audio/`.
 *   Awaits `context.params` for Next.js 15 compatibility.
 */
export async function GET(request, context) {
  const { file } = await context.params;
  const audio = readAudioFile(file);

  if (!audio) {
    return Response.json({ error: 'Voice recording not found.' }, { status: 404 });
  }

  return new Response(audio.buffer, {
    status: 200,
    headers: {
      'Content-Type': audio.contentType,
      'Content-Length': String(audio.buffer.length),
      'Cache-Control': 'no-store',
    },
  });
}
