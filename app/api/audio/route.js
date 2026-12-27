/**
 * app/api/audio/route.js
 * ------------------------------------------------------------
 * Accepts recorded citizen voice messages from the 55555 Phone
 * Simulator (or AI Voice mode) and stores them safely under `.ivr-audio/`.
 */

import { saveAudioBuffer } from '../../../lib/serverStore';

export const dynamic = 'force-dynamic';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB cap

/**
 * detectAudioExtension(mimeType, fileName)
 * Purpose: Maps a browser MediaRecorder MIME type or filename to a safe audio extension.
 */
function detectAudioExtension(mimeType = '', fileName = '') {
  const lowerMime = String(mimeType).toLowerCase();
  if (lowerMime.includes('wav')) return 'wav';
  if (lowerMime.includes('ogg')) return 'ogg';
  if (lowerMime.includes('mpeg') || lowerMime.includes('mp3')) return 'mp3';
  if (lowerMime.includes('mp4') || lowerMime.includes('m4a')) return 'm4a';
  if (lowerMime.includes('webm')) return 'webm';

  const extMatch = String(fileName).toLowerCase().match(/\.(webm|ogg|wav|m4a|mp3|mp4)$/);
  return extMatch ? extMatch[1] : 'webm';
}

/**
 * POST /api/audio
 * Purpose: Uploads `multipart/form-data` field `audio` and returns `{ file, url }`.
 */
export async function POST(request) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get('audio');

    if (!audioFile || typeof audioFile === 'string') {
      return Response.json({ error: 'Missing audio file field.' }, { status: 400 });
    }

    if (audioFile.size === 0 || audioFile.size > MAX_AUDIO_BYTES) {
      return Response.json(
        { error: 'Audio recording must be between 1 byte and 10 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await audioFile.arrayBuffer());
    const extension = detectAudioExtension(audioFile.type, audioFile.name);
    const saved = saveAudioBuffer(buffer, extension);

    return Response.json(saved, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: 'Failed to store audio recording.', details: error.message },
      { status: 500 }
    );
  }
}
