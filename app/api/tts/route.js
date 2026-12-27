/**
 * app/api/tts/route.js
 * ------------------------------------------------------------
 * Dynamic Nepali TTS endpoint using the EXACT same `ne-NP-HemkalaNeural`
 * voice as the bundled MP3 clips, so even newly published officer notices
 * or newly created authority events sound 100% consistent.
 *
 * Caches generated MP3 files by SHA-256 hash inside `.ivr-tts-cache/`.
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);
const CACHE_DIR = join(process.cwd(), '.ivr-tts-cache');
const VOICE = 'ne-NP-HemkalaNeural';

/**
 * POST /api/tts
 * Body: `{ text: string }`
 * Returns: `audio/mpeg` bytes generated with `ne-NP-HemkalaNeural`.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const text = String(body?.text || '').trim().slice(0, 360);
  if (!text) {
    return Response.json({ error: 'Missing text to synthesize.' }, { status: 400 });
  }

  try {
    if (!existsSync(CACHE_DIR)) {
      mkdirSync(CACHE_DIR, { recursive: true });
    }

    const hash = createHash('sha256').update(`${VOICE}:${text}`).digest('hex').slice(0, 24);
    const cachePath = join(CACHE_DIR, `${hash}.mp3`);

    if (!existsSync(cachePath)) {
      await execFileAsync(
        'edge-tts',
        ['--voice', VOICE, '--text', text, '--write-media', cachePath],
        { timeout: 12000 }
      );
    }

    const buffer = readFileSync(cachePath);
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(buffer.length),
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    return Response.json(
      { error: 'Dynamic Nepali TTS unavailable right now.', details: error.message },
      { status: 503 }
    );
  }
}
