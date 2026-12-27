/**
 * app/api/state/route.js
 * ------------------------------------------------------------
 * Unified state endpoint powering both the 55555 Phone Simulator
 * and the Ward Officer Desk in real time.
 */

import { applyAction, loadStore } from '../../../lib/serverStore';

export const dynamic = 'force-dynamic';

/**
 * Helper to return JSON with caching disabled so live polling always reflects updates.
 */
function jsonNoStore(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/**
 * GET /api/state
 * Purpose: Returns current ward state (`closed`, `notice`, `projects`, `cases`, `smsInbox`).
 */
export function GET() {
  try {
    return jsonNoStore(loadStore(), 200);
  } catch (error) {
    return jsonNoStore({ error: 'Failed to load store.', details: error.message }, 500);
  }
}

/**
 * POST /api/state
 * Purpose: Applies an IVR, AI Voice, or Ward Officer action atomically and
 *   returns the updated state plus the generated SMS receipt.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonNoStore({ error: 'Invalid JSON request body.' }, 400);
  }

  const result = applyAction(body);
  if (!result.ok) {
    return jsonNoStore({ error: result.error }, result.status || 400);
  }

  return jsonNoStore({
    ...result.state,
    selected: result.selected,
    merged: Boolean(result.merged),
    reportCount: result.reportCount ?? null,
    priority: result.priority ?? null,
    smsDelivered: result.smsDelivered,
  });
}
