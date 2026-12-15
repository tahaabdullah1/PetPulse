import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

/**
 * Exact-origin CORS allow-list.
 *
 * Configure with:
 *   CLIENT_URL=https://app.example.com                 (single origin, legacy)
 *   CLIENT_URLS=https://app.example.com,https://petpulse-git-feature.vercel.app
 *                                                     (comma-separated list)
 *
 * Add each Vercel preview origin to CLIENT_URLS to allow login from previews;
 * no code change is needed. Origins must match exactly (scheme + host + port,
 * no trailing slash, no wildcards) because credentials/cookies are enabled.
 */
export function getAllowedOrigins(env = process.env) {
  const fromEnv = [env.CLIENT_URLS, env.CLIENT_URL]
    .filter(Boolean)
    .flatMap((value) => value.split(','))
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const origins = new Set(fromEnv);
  if (env.NODE_ENV !== 'production') {
    for (const origin of DEV_ORIGINS) origins.add(origin);
  }
  if (origins.size === 0) {
    for (const origin of DEV_ORIGINS) origins.add(origin);
  }
  return [...origins];
}

export function corsOptions(env = process.env) {
  const allowedOrigins = getAllowedOrigins(env);
  return {
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-PetPulse-Request'],
    origin(origin, callback) {
      // Non-browser clients (curl, webhooks, health checks) send no Origin.
      if (!origin) return callback(null, true);
      return callback(null, allowedOrigins.includes(origin.replace(/\/+$/, '')));
    },
  };
}

/** Helmet tuned for a JSON API consumed cross-origin by the Vercel frontend. */
export const securityHeaders = helmet({
  // This service serves JSON only; a CSP here would not protect the frontend
  // (served by Vercel) and can break API consumers, so it is disabled.
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

/** Brute-force protection for login/register/Google sign-in attempts. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  // Successful requests (e.g. /me checks, logins) do not consume the budget,
  // so normal use is unaffected; repeated failures get throttled.
  skipSuccessfulRequests: true,
  message: { error: 'Too many authentication attempts. Please try again in a few minutes.' },
});

/** Symptom guidance calls an AI/n8n workflow, so cap it more tightly. */
export const guidanceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many guidance requests. Please try again in a few minutes.' },
});

/** Registration is counted even when it succeeds to slow account farming. */
export const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Please try again in a few minutes.' },
});

/** AI summary generation can consume paid/quota-limited upstream capacity. */
export const summaryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many summary generation requests. Please try again in a few minutes.' },
});

/** Manual reminder sweeps can send email/WhatsApp, so keep them rare. */
export const reminderSweepLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Reminder sweep was run recently. Please wait before running it again.' },
});

function isPlaceholder(value) {
  if (!value) return true;
  const normalized = String(value).trim().toLowerCase();
  return (
    normalized.includes('change_me') ||
    normalized.includes('replace_me') ||
    normalized.startsWith('your_') ||
    normalized.includes('<') ||
    normalized.includes('>') ||
    ['secret', 'password', 'petpulse_secret', 'dev_secret'].includes(normalized)
  );
}

function requireSecret(errors, env, name, minLength) {
  const value = env[name];
  if (isPlaceholder(value) || String(value).length < minLength) {
    errors.push(`${name} must be set to a non-placeholder value of at least ${minLength} characters`);
  }
}

/**
 * Fail closed in production when critical configuration is missing or still
 * contains documentation placeholders. Optional integrations are validated
 * only when their URL/credentials indicate that the feature is enabled.
 */
export function getProductionConfigErrors(env = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  const errors = [];

  if (isPlaceholder(env.MONGO_URI) || !/^mongodb(\+srv)?:\/\//.test(env.MONGO_URI || '')) {
    errors.push('MONGO_URI must be a real mongodb:// or mongodb+srv:// connection string');
  }
  requireSecret(errors, env, 'SESSION_SECRET', 32);

  try {
    const clientUrl = new URL(env.CLIENT_URL);
    if (clientUrl.protocol !== 'https:' || clientUrl.pathname !== '/') {
      errors.push('CLIENT_URL must be an exact https origin with no path');
    }
  } catch {
    errors.push('CLIENT_URL must be an exact https origin');
  }

  if (env.N8N_SUMMARY_WEBHOOK_URL || env.N8N_GUIDANCE_WEBHOOK_URL || env.CHATWOOT_N8N_WEBHOOK_URL) {
    requireSecret(errors, env, 'N8N_WEBHOOK_SECRET', 16);
  }
  if (env.CHATWOOT_N8N_WEBHOOK_URL || env.CHATWOOT_BOT_N8N_WEBHOOK_URL || env.WHATSAPP_N8N_WEBHOOK_URL) {
    requireSecret(errors, env, 'CHATWOOT_WEBHOOK_SECRET', 16);
  }
  if (env.WAHA_API_URL) requireSecret(errors, env, 'WAHA_API_KEY', 16);
  if (env.GOOGLE_CLIENT_ID && !env.GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com')) {
    errors.push('GOOGLE_CLIENT_ID does not look like a Google OAuth web client ID');
  }
  if (env.GEMINI_API_KEY && (isPlaceholder(env.GEMINI_API_KEY) || env.GEMINI_API_KEY.length < 20)) {
    errors.push('GEMINI_API_KEY is set but looks like a placeholder; unset it or provide a real key');
  }
  if ((env.BREVO_SMTP_USER || env.BREVO_SMTP_PASS) && (isPlaceholder(env.BREVO_SMTP_USER) || isPlaceholder(env.BREVO_SMTP_PASS))) {
    errors.push('BREVO_SMTP_USER and BREVO_SMTP_PASS must both be real values or both be unset');
  }
  return errors;
}

export function getProductionConfigWarnings(env = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  const warnings = [];
  const origins = getAllowedOrigins(env);
  if (origins.some((origin) => /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(origin))) {
    warnings.push('CLIENT_URL/CLIENT_URLS contains a localhost origin in production; remove it outside local tunnel demos');
  }
  return warnings;
}


const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defense for cookie-authenticated mutations. Browsers cannot add the
 * custom header cross-origin without a CORS preflight, and when Origin is
 * present it must exactly match the CORS allow-list. Secret-authenticated
 * integration webhooks are exempt because they do not use the session cookie.
 */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.path.startsWith('/integrations/')) return next();

  const origin = req.get('origin');
  if (origin && !getAllowedOrigins().includes(origin.replace(/\/+$/, ''))) {
    return res.status(403).json({ error: 'Forbidden origin' });
  }
  if (!req.get('x-petpulse-request')) {
    return res.status(403).json({ error: 'Missing required request header' });
  }
  return next();
}

/** Provider webhooks are secret-verified; this caps abuse and retry storms. */
export const webhookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many webhook requests' },
});
