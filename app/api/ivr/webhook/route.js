/**
 * app/api/ivr/webhook/route.js
 * ------------------------------------------------------------
 * Real telecom webhook endpoint compatible with Twilio TwiML (`text/xml`)
 * and Asterisk / SIP JSON gateways (`application/json`).
 * Also powers the interactive "Telecom Webhook" inspector tab in the UI.
 */

import { buildTwimlResponse } from '../../../../lib/ivrMachine';
import { loadStore } from '../../../../lib/serverStore';

export const dynamic = 'force-dynamic';

/**
 * getBaseOrigin(request)
 * Purpose: Builds the absolute origin URL for Twilio `<Play>` and `<Gather action>`.
 */
function getBaseOrigin(request) {
  try {
    const url = new URL(request.url);
    return url.origin;
  } catch {
    return '';
  }
}

/**
 * formatResponse(payload, wantJson)
 * Purpose: Returns TwiML XML by default, or JSON if requested by the inspector/SIP client.
 */
function formatResponse(payload, wantJson) {
  if (wantJson) {
    return Response.json(payload.json, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  return new Response(payload.twiml, {
    status: 200,
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * GET /api/ivr/webhook?digits=2&format=json
 * Purpose: Quick health/preview endpoint for testing the telecom IVR menu.
 */
export function GET(request) {
  const url = new URL(request.url);
  const digits = url.searchParams.get('digits') || url.searchParams.get('Digits') || '';
  const wantJson =
    url.searchParams.get('format') === 'json' ||
    (request.headers.get('accept') || '').includes('application/json');

  const payload = buildTwimlResponse({
    digits,
    baseUrl: getBaseOrigin(request),
    state: loadStore(),
  });
  return formatResponse(payload, wantJson);
}

/**
 * POST /api/ivr/webhook
 * Purpose: Accepts either Twilio `application/x-www-form-urlencoded` (`Digits=...`)
 *   or JSON (`{ digits, format }`) and responds with live TwiML or JSON.
 */
export async function POST(request) {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  let digits = '';
  let format = '';

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const rawForm = await request.text();
    const params = new URLSearchParams(rawForm);
    digits = params.get('Digits') || params.get('digits') || '';
    format = params.get('format') || '';
  } else if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    digits = String(formData.get('Digits') || formData.get('digits') || '');
    format = String(formData.get('format') || '');
  } else {
    try {
      const body = await request.json();
      digits = String(body?.digits ?? body?.Digits ?? '');
      format = String(body?.format || '');
    } catch {
      digits = '';
    }
  }

  const url = new URL(request.url);
  const wantJson =
    format === 'json' ||
    url.searchParams.get('format') === 'json' ||
    (request.headers.get('accept') || '').includes('application/json');

  const payload = buildTwimlResponse({
    digits,
    baseUrl: getBaseOrigin(request),
    state: loadStore(),
  });

  if (wantJson) {
    return Response.json(
      { ...payload.json, twiml: payload.twiml },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return formatResponse(payload, false);
}
