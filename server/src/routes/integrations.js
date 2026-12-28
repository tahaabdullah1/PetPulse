import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { webhookLimiter } from '../middleware/security.js';
import { handleWhatsAppAppointmentMessage } from '../services/whatsappAppointmentService.js';

const router = Router();
router.use(webhookLimiter);

function secretMatches(provided, expected) {
  if (!provided || !expected || String(expected).length < 16 || String(expected).includes('CHANGE_ME')) {
    return false;
  }
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

function providedSecret(req) {
  return (
    req.params.secret ||
    req.get('x-chatwoot-secret') ||
    req.get('x-webhook-secret') ||
    req.get('x-petpulse-webhook-secret')
  );
}

function validConversationId(value) {
  return Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 2147483647;
}

function validateChatwootMessage(body, expectedType) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.event !== 'message_created' || body.private) return false;
  const isIncoming = body.message_type === 'incoming' || body.message_type === 0;
  const isOutgoing = body.message_type === 'outgoing' || body.message_type === 1;
  if (expectedType === 'incoming' && !isIncoming) return false;
  if (expectedType === 'outgoing' && !isOutgoing) return false;
  if (typeof body.content !== 'string' || !body.content.trim() || body.content.length > 4000) return false;
  if (!validConversationId(body.conversation?.id)) return false;
  if (body.account?.id !== undefined && !validConversationId(body.account.id)) return false;
  return true;
}

function validateWhatsAppEvent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.event === 'session.status') return true;
  if (body.event !== 'message') return false;
  const payload = body.payload || body;
  if (!payload || typeof payload !== 'object' || payload.fromMe) return false;
  const info = payload._data?.Info || {};
  if (info.IsGroup) return false;
  // WAHA GOWS may identify the sender with a privacy LID in payload.from;
  // the real phone JID is then in _data.Info.SenderAlt (@s.whatsapp.net).
  const candidates = [info.SenderAlt, payload.from, info.Chat, info.Sender];
  const from = candidates
    .map((value) => String(value || ''))
    .find((value) => value.endsWith('@c.us') || value.endsWith('@s.whatsapp.net'));
  if (!from) return false;
  const phone = from.split('@')[0].replace(/\D/g, '');
  const text = payload.body || payload.text || '';
  return /^\d{7,15}$/.test(phone) && typeof text === 'string' && text.trim().length > 0 && text.length <= 4000;
}

async function forwardToN8n(req, res, forwardUrl) {
  if (!forwardUrl || !process.env.N8N_WEBHOOK_SECRET || process.env.N8N_WEBHOOK_SECRET.length < 16) {
    return res.status(503).json({ error: 'Integration bridge is not configured', skipped: true });
  }
  try {
    const forwardRes = await fetch(forwardUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-n8n-secret': process.env.N8N_WEBHOOK_SECRET,
      },
      body: JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(10000),
    });
    if (!forwardRes.ok) {
      console.warn(`Integration bridge: n8n responded ${forwardRes.status}`);
      return res.status(502).json({ error: 'n8n workflow rejected the event', forwarded: false });
    }
    return res.status(202).json({ ok: true, forwarded: true });
  } catch (err) {
    console.warn('Integration bridge: forwarding to n8n failed:', err.message);
    return res.status(502).json({ error: 'Could not reach n8n workflow', forwarded: false });
  }
}

function bridgeHandler({ validate, forwardUrl }) {
  return async (req, res) => {
    if (!secretMatches(providedSecret(req), process.env.CHATWOOT_WEBHOOK_SECRET)) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }
    if (!validate(req.body)) {
      // Acknowledge irrelevant/malformed provider events without forwarding
      // them into workflows that can send messages or consume AI quota.
      return res.status(202).json({ ok: true, forwarded: false, ignored: true });
    }
    return forwardToN8n(req, res, forwardUrl());
  };
}

/**
 * Secret-verified bridges for providers that cannot set custom webhook
 * headers (Chatwoot UI) or should not call public n8n directly (WAHA).
 *
 * Chatwoot outgoing: POST /api/integrations/chatwoot/webhook/:secret
 * Chatwoot AI bot:   POST /api/integrations/chatwoot/bot/:secret
 * WAHA incoming:     POST /api/integrations/whatsapp/webhook/:secret
 *
 * :secret is CHATWOOT_WEBHOOK_SECRET. The bridge validates the event and
 * forwards to internal n8n with x-n8n-secret. Header-based calls to the
 * non-parameterized routes remain supported for callers that can set headers.
 * Treat bridge URLs as secrets and rotate CHATWOOT_WEBHOOK_SECRET if exposed.
 */
const outgoingHandler = bridgeHandler({
  validate: (body) => validateChatwootMessage(body, 'outgoing'),
  forwardUrl: () => process.env.CHATWOOT_N8N_WEBHOOK_URL || 'http://n8n:5678/webhook/chatwoot-outgoing',
});
router.post('/chatwoot/webhook', outgoingHandler);
router.post('/chatwoot/webhook/:secret', outgoingHandler);

const botHandler = bridgeHandler({
  validate: (body) => validateChatwootMessage(body, 'incoming'),
  forwardUrl: () => process.env.CHATWOOT_BOT_N8N_WEBHOOK_URL || 'http://n8n:5678/webhook/chatwoot-bot',
});
router.post('/chatwoot/bot', botHandler);
router.post('/chatwoot/bot/:secret', botHandler);

const whatsappHandler = bridgeHandler({
  validate: validateWhatsAppEvent,
  forwardUrl: () => process.env.WHATSAPP_N8N_WEBHOOK_URL || 'http://n8n:5678/webhook/whatsapp-incoming',
});
router.post('/whatsapp/webhook', whatsappHandler);
router.post('/whatsapp/webhook/:secret', whatsappHandler);

export default router;


/**
 * Internal endpoint called by the Chatwoot AI bot n8n workflow before Gemini.
 * It only handles appointment book/cancel/reschedule conversations; all
 * other messages return handled:false so the AI bot can answer normally.
 * Authenticated with the same secret the bridge sends to n8n.
 */
router.post('/whatsapp/appointments', async (req, res, next) => {
  try {
    if (!secretMatches(req.get('x-n8n-secret'), process.env.N8N_WEBHOOK_SECRET)) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }
    const phone = req.body?.phone;
    const text = req.body?.text;
    if (typeof phone !== 'string' || typeof text !== 'string' || text.length > 4000) {
      return res.status(400).json({ error: 'phone and text are required' });
    }
    const result = await handleWhatsAppAppointmentMessage({ phone, text });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});
