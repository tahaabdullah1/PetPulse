# PetPulse — Veterinary & Pet Care Management System (MERN)

PetPulse is a single-clinic veterinary management portal built with **MongoDB, Express, React (Vite), and Node.js**, featuring role-based portals for **Pet Owners**, **Vet / Staff**, and **Clinic Admins**, atomic appointment slot locking, Gemini AI visit summaries (with fallback), and automated reminders.

---

## Project Structure

```text
PetPulse/
├── client/     # React + Vite frontend (deploy on Vercel)
├── server/     # Node.js + Express + Mongoose backend
└── deploy/     # Docker Compose stack + n8n workflows (see deploy/README-DEPLOY.md)
```

---

## Quick Start (Local Development)

### 1. Backend Setup (`server/`)
```powershell
cd server
npm install
Copy-Item .env.example .env
```
Open `server/.env` and set:
- `MONGO_URI` — your MongoDB Atlas connection string
- `SESSION_SECRET` — any long random secret string
- *(Optional)* `GEMINI_API_KEY` — Google AI Studio key (falls back to a structured template if omitted)
- *(Optional)* `BREVO_SMTP_*` — Brevo SMTP credentials for email reminders
- *(Optional)* `CLIENT_URLS` — comma-separated exact frontend origins allowed by CORS
  (add Vercel production/preview URLs here; `CLIENT_URL` still works for a single origin)
- *(Optional)* `GOOGLE_CLIENT_ID` — Google Sign-In OAuth Web Client ID
- *(Optional)* `N8N_SUMMARY_WEBHOOK_URL`, `N8N_GUIDANCE_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` —
  route AI visit summaries / symptom guidance through n8n (Gemini/template fallback otherwise)
- *(Optional)* `WAHA_API_URL`, `WAHA_SESSION`, `WAHA_API_KEY` — WhatsApp reminders via WAHA
- *(Optional)* `CHATWOOT_WEBHOOK_SECRET`, `CHATWOOT_N8N_WEBHOOK_URL` — Chatwoot agent
  replies forwarded to n8n (`POST /api/integrations/chatwoot/webhook`) for WhatsApp delivery

See `server/.env.example` for the full annotated list.

Seed demo accounts & sample data:
```powershell
npm run seed
```
> Seeding is blocked when `NODE_ENV=production` unless `ALLOW_PRODUCTION_SEED=true`
> is set deliberately — demo accounts use a known password, so change them
> immediately after any production seed.
Start the backend:
```powershell
npm run dev
```

### 2. Frontend Setup (`client/`)
```powershell
cd client
npm install
npm run dev
```
Optional frontend env vars (see `client/.env.example`): `VITE_API_URL`,
`VITE_GOOGLE_CLIENT_ID`, and `VITE_CHATWOOT_BASE_URL` +
`VITE_CHATWOOT_WEBSITE_TOKEN` for the Chatwoot live-chat widget (the widget
loads only when both Chatwoot vars are set, and shows the logged-in user's
name/email to clinic staff).

Open **`http://localhost:5173`**.

---

## Demo Accounts (from `npm run seed`)
All seeded accounts use password **`Password123!`**:
- **Owner:** `owner@petpulse.local`
- **Vet / Staff:** `vet@petpulse.local`
- **Admin:** `admin@petpulse.local`

---

## Deployment (Vercel + VM with n8n / WAHA / Chatwoot)

- **Frontend:** Vercel, Root Directory `client`, env `VITE_API_URL`,
  `VITE_GOOGLE_CLIENT_ID`, optional `VITE_CHATWOOT_*`.
- **Backend + services:** any Linux VM with Docker — Oracle Always Free
  (ARM) or an x86 VPS (Contabo/Azure/Hetzner) — running the Compose stack in
  [`deploy/`](deploy/README-DEPLOY.md): PetPulse API, n8n, WAHA, Chatwoot,
  PostgreSQL, Redis, and Caddy (automatic HTTPS). Only Caddy publishes
  ports 80/443; WAHA stays on localhost for QR pairing via SSH tunnel.
- **n8n workflows:** importable JSON exports live in
  `deploy/n8n-workflows/` (visit summary, symptom guidance,
  WhatsApp → Chatwoot, Chatwoot → WhatsApp). Replace the `REPLACE_ME_*`
  placeholders after import, then activate.
- **Database:** MongoDB Atlas (`MONGO_URI`).

Full step-by-step guide: **[deploy/README-DEPLOY.md](deploy/README-DEPLOY.md)**.
