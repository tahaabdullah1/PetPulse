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
