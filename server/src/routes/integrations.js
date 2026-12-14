import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';

const router = Router();

function secretMatches(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * POST /api/integrations/chatwoot/webhook
 *
 * Bridge for Chatwoot outgoing-message events: verifies the shared secret
 * header, then forwards the payload unchanged to the n8n workflow that
 * delivers agent replies to WhatsApp via WAHA
 * (deploy/n8n-workflows/chatwoot-to-whatsapp.json).
 *
 * Required env:
 *   CHATWOOT_WEBHOOK_SECRET   shared secret the caller sends as
 *                             `x-chatwoot-secret` (or `x-webhook-secret`)
 *   CHATWOOT_N8N_WEBHOOK_URL  n8n webhook URL, e.g. inside Docker:
 *                             http://n8n:5678/webhook/chatwoot-outgoing
 * Optional:
 *   N8N_WEBHOOK_SECRET        forwarded to n8n as `x-n8n-secret`
 *
 * When not configured this returns 503 and does nothing, so deployments
 * without Chatwoot/n8n keep working. It never throws.
 */
router.post('/chatwoot/webhook', async (req, res) => {
  const expectedSecret = process.env.CHATWOOT_WEBHOOK_SECRET;
  const forwardUrl = process.env.CHATWOOT_N8N_WEBHOOK_URL;

  if (!expectedSecret || !forwardUrl) {
    return res.status(503).json({
      error: 'Chatwoot bridge is not configured (set CHATWOOT_WEBHOOK_SECRET and CHATWOOT_N8N_WEBHOOK_URL)',
      skipped: true,
    });
  }

  const providedSecret = req.get('x-chatwoot-secret') || req.get('x-webhook-secret');
  if (!secretMatches(providedSecret, expectedSecret)) {
    return res.status(401).json({ error: 'Invalid webhook secret' });
  }

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.N8N_WEBHOOK_SECRET) {
      headers['x-n8n-secret'] = process.env.N8N_WEBHOOK_SECRET;
    }

    const forwardRes = await fetch(forwardUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(10000),
    });

    if (!forwardRes.ok) {
      console.warn(`Chatwoot bridge: n8n responded ${forwardRes.status}`);
      return res.status(502).json({ error: 'n8n workflow rejected the event', forwarded: false });
    }

    return res.status(202).json({ ok: true, forwarded: true });
  } catch (err) {
    console.warn('Chatwoot bridge: forwarding to n8n failed:', err.message);
    return res.status(502).json({ error: 'Could not reach n8n workflow', forwarded: false });
  }
});

export default router;
