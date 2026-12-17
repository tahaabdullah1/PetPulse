# PetPulse Deployment Kit
## Vercel (frontend) + Linux VM (backend, n8n, WAHA, Chatwoot)

Works on **Oracle Always Free (ARM)** or any **x86 VPS** (Contabo, Azure,
Hetzner, …). The only architecture-specific setting is `WAHA_IMAGE` in
`deploy/.env`: `devlikeapro/waha:gows` for x86 (default),
`devlikeapro/waha:gows-arm` for Oracle Ampere ARM.

This kit now lives in the repo under `deploy/` (branch
`feature/chatwoot-n8n-deployment`), together with importable n8n workflow
exports in `deploy/n8n-workflows/`.

> Status: code-complete and config-checked, but **not yet deployed**.
> Deployment still needs your own accounts: Vercel, a VM (Oracle Cloud or
> x86 VPS), MongoDB Atlas, a domain, Google Cloud (optional), Chatwoot
> admin setup, and a WhatsApp number for WAHA.
> Never share passwords, SSH private keys, or `.env` files in chat.

---

## 1. What the project already has (good news)

- `client/` — React 19 + Vite + react-router-dom. `client/vercel.json`
  already rewrites all routes to `/index.html` (SPA routing on Vercel).
- `client/src/api.js` reads `VITE_API_URL` and sends
  `credentials: 'include'`, so session cookies work cross-origin.
- `client/src/components/GoogleSignInButton.jsx` reads
  `VITE_GOOGLE_CLIENT_ID`; the server verifies the token at
  `POST /api/auth/google` using `GOOGLE_CLIENT_ID`.
- `server/` — Express 4 + Mongoose 8 + express-session stored in MongoDB
  (`connect-mongo`). In production (`NODE_ENV=production`) it already sets
  `trust proxy`, cookie `sameSite: 'none'`, `secure: true`, and CORS with
  `credentials: true` for exactly one origin: `CLIENT_URL`.
- Roles: `owner`, `staff`, `admin`. Pages: owner pets/timeline, book
  appointment, reminders, symptom guidance (`/owner/symptoms`), staff
  queue, admin portal.
- API routes: `/api/auth`, `/api/pets`, `/api/slots`, `/api/appointments`,
  `/api/admin`, `/api/visits`, `/api/reminders`, `/api/guidance`,
  plus `GET /api/health`.
- **n8n hooks already in code** (optional, with Gemini/template fallback):
  - `N8N_SUMMARY_WEBHOOK_URL` — visit summary. Backend POSTs
    `{petName, species, clinicalNotes, medications, preventiveCare}` with
    header `x-n8n-secret`. n8n must reply JSON with `summary`
    (or `text` / `output`).
  - `N8N_GUIDANCE_WEBHOOK_URL` — symptom guidance. Backend POSTs
    `{species, ageYears, symptoms}`. n8n must reply JSON with
    `urgency` (`Emergency`|`Urgent`|`Routine`), `summary`,
    `redFlags[]`, `nextSteps[]`.
- **WAHA hook already in code**: the hourly reminder cron sends WhatsApp
  via `POST {WAHA_API_URL}/api/sendText` with `X-Api-Key`, session
  `WAHA_SESSION`, `chatId: <digits>@c.us`, when the owner enabled WhatsApp
  reminders and saved a phone number (Reminders page).
- Email reminders via Brevo SMTP (optional). Gemini AI (optional).

## 2. What this branch added (previously gaps)

1. `deploy/` in-repo: `server.Dockerfile`, `docker-compose.yml`, `Caddyfile`,
   `init-db.sql`, `.env.example`, and n8n workflow exports.
2. CORS allow-list: `CLIENT_URLS` (comma-separated exact origins) plus legacy
   `CLIENT_URL`. Add Vercel preview origins to `CLIENT_URLS` — no code change.
3. Security: `helmet` headers + rate limiting on `/api/auth` (failed attempts)
   and `/api/guidance`. Production seeding is blocked unless
   `ALLOW_PRODUCTION_SEED=true`.
4. Chatwoot website widget in the frontend (loads only when
   `VITE_CHATWOOT_BASE_URL` + `VITE_CHATWOOT_WEBSITE_TOKEN` are set; syncs
   logged-in user name/email) and a backend bridge
   `POST /api/integrations/chatwoot/webhook` (secret header
   `x-chatwoot-secret`) forwarding agent replies to n8n.
3. Cross-site cookies: `*.vercel.app` → `api.yourdomain.com` is cross-site.
   The code's `SameSite=None; Secure` handles Chrome, but Safari can still
   block third-party cookies. Best fix: put the frontend on your own
   subdomain too (`app.yourdomain.com` on Vercel + `api.yourdomain.com`
   on the VM = same site).
Remaining cautions:
- Demo quick-fill is hidden unless Vercel has
  `VITE_ENABLE_DEMO_ACCOUNTS=true` (presentation only; it exposes the demo
  password in the browser bundle). Production seeding refuses the known
  local password: it requires `ALLOW_PRODUCTION_SEED=true` plus a unique
  `DEMO_SEED_PASSWORD`. Prefer skipping demo accounts on a real deployment.
- WAHA is an **unofficial** WhatsApp Web API. Use a separate clinic
  number, get owner opt-in, send low volume. Ban risk exists; the
  official alternative is WhatsApp Business Cloud API.

## 3. Target architecture

```
Owner / Staff / Admin browser
        |
        v
Vercel: app.yourdomain.com  (client/, VITE_API_URL=https://api.yourdomain.com)
        |  HTTPS + session cookie (credentials: include)
        v
Linux VM (Oracle ARM or x86 VPS, Ubuntu 24.04, Docker Compose, Caddy HTTPS)
  api.yourdomain.com   -> petpulse-api  (Express, port 5000 internal)
  n8n.yourdomain.com   -> n8n           (5678 internal)
  chat.yourdomain.com  -> Chatwoot      (3000 internal, + Sidekiq worker)
  (not public)         -> WAHA          (3000 internal, 127.0.0.1 only for QR scan)
  (not public)         -> PostgreSQL pgvector (Chatwoot + n8n databases)
  (not public)         -> Redis         (Chatwoot)
        |
        +--> MongoDB Atlas (PetPulse data + sessions)
        +--> Gemini / Brevo (optional)
        +--> WhatsApp (via WAHA session, QR-paired clinic number)
```

Internal Docker URLs (faster + not exposed to the internet):
- Backend → n8n: `http://n8n:5678/webhook/petpulse-summary` and
  `http://n8n:5678/webhook/petpulse-guidance`
- Backend → WAHA: `http://waha:3000`
- WAHA → n8n: `http://n8n:5678/webhook/whatsapp-incoming`
- Chatwoot/WAHA → PetPulse bridge → n8n: Chatwoot cannot set custom
  webhook headers, so use secret-path bridge URLs on the API domain:
  `https://api.yourdomain.com/api/integrations/chatwoot/webhook/<CHATWOOT_WEBHOOK_SECRET>`
  for outgoing WhatsApp replies and
  `https://api.yourdomain.com/api/integrations/chatwoot/bot/<CHATWOOT_WEBHOOK_SECRET>`
  for the AI bot. WAHA uses the internal bridge
  `http://api:5000/api/integrations/whatsapp/webhook/<CHATWOOT_WEBHOOK_SECRET>`
  (already set in Compose). The bridge validates events and forwards to
  internal n8n with `x-n8n-secret`; workflows reject calls without it.
  Treat bridge URLs as secrets.
- Local laptop setup (no domain, `docker-compose.local.yml`): point the
  Chatwoot WhatsApp inbox webhook at the internal bridge instead of a
  tunnel URL — `http://api:5000/api/integrations/chatwoot/webhook/<CHATWOOT_WEBHOOK_SECRET>`.
  A public tunnel URL can fail from inside the Chatwoot container even
  when it works in a browser. The local override sets
  `SAFE_FETCH_ALLOW_PRIVATE_NETWORK=true` on chatwoot-web and
  chatwoot-worker so Chatwoot accepts that private target; do not enable
  it in the domain deployment, where the public bridge URL is used.

### Will it fit? (Oracle Always Free or a small x86 VPS)
Current Always Free Ampere A1 allowance is **2 OCPU + 12 GB RAM total**
(it was halved from 4/24 in June 2026; older guides still quote 4/24).
Estimated idle/typical use: API ~0.2 GB, n8n ~0.5–1 GB, WAHA (GOWS,
no Chromium) ~0.5–1 GB, Chatwoot web+worker ~1.5–2.5 GB,
Postgres+Redis ~0.5 GB, Caddy negligible. Total roughly 3.5–5.5 GB —
fits in 12 GB. CPU (2 OCPU) is the tight part; fine for a clinic demo /
small team, not for heavy traffic. On Oracle ARM, WAHA must use the `-arm`
tag (`WAHA_IMAGE=devlikeapro/waha:gows-arm`); on x86 VPS use the default
`devlikeapro/waha:gows`. An 8 GB x86 VPS (e.g. Contabo Cloud VPS 4,
4 vCPU / 8 GB) also fits the stack comfortably. Add 2 GB swap for
Chatwoot upgrades.
Oracle may reclaim *idle* Always Free VMs and A1 capacity is often
unavailable in busy home regions — keep backups outside the VM.

## 4. Step 1 — Domain + DNS

You need a domain you control (any registrar; Cloudflare DNS is fine).
Create A records pointing to the Oracle VM public IP:

- `app`  → Vercel (use the CNAME/A value Vercel shows for the domain)
- `api`  → VM IP
- `n8n`  → VM IP
- `chat` → VM IP

No domain yet? You can test with a free DuckDNS subdomain, but multiple
subdomains (api/n8n/chat) really need your own domain.

## 5. Step 2 — VM + backend stack

1. Create the VM (Ubuntu 24.04, public IPv4, save the SSH key):
   - **Oracle Always Free:** shape `VM.Standard.A1.Flex`, **2 OCPU / 12 GB**,
     and set `WAHA_IMAGE=devlikeapro/waha:gows-arm` in `deploy/.env`.
   - **x86 VPS (Contabo/Azure/Hetzner):** at least 4 vCPU / 8 GB recommended;
     keep the default `WAHA_IMAGE=devlikeapro/waha:gows`.
2. Open ports **80 and 443 only** (22 for SSH):
   - Cloud firewall / security list: allow `0.0.0.0/0` TCP 80 and 443
     (on Oracle: VCN → Security Lists → Default → Add Ingress Rules).
   - Ubuntu iptables on Oracle images (insert above the REJECT rule, then
     persist): `sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT` and
     same for 443; `sudo netfilter-persistent save`.
   Do **not** open 5000, 5678, 3000, 5432, or 6379.
3. SSH in, install Docker Engine + Compose plugin, add 2 GB swap.
4. Clone the project (the deploy kit is already in the repo):
   ```bash
   git clone https://github.com/tahaabdullah1/PetPulse.git
   cd PetPulse/deploy
   cp .env.example .env
   nano .env   # fill every CHANGE_ME, set your real domains + WAHA_IMAGE
   ```
5. MongoDB Atlas: create cluster + DB user; Network Access allow the
   VM public IP (avoid `0.0.0.0/0` if you can). Put the URI in
   `.env` as `MONGO_URI`.
6. Start databases, prepare Chatwoot, then start everything:
   ```bash
   docker compose up -d postgres redis
   docker compose run --rm chatwoot-web bundle exec rails db:chatwoot_prepare
   docker compose up -d --build
   docker compose ps
   curl https://api.yourdomain.com/api/health
   ```
7. Seed demo data once (optional). Production seeding is guarded and
   refuses the known local demo password, so opt in explicitly and provide
   a unique password for this one run (do not paste it in chat):
   ```bash
   docker compose exec -e ALLOW_PRODUCTION_SEED=true -e DEMO_SEED_PASSWORD='<unique-12-plus-char-password>' api node src/seed.js
   ```
   The seed rotates existing demo-account passwords to that value and never
   prints it. For a student presentation only, Vercel may set
   `VITE_ENABLE_DEMO_ACCOUNTS=true` and `VITE_DEMO_ACCOUNT_PASSWORD` to the
   same demo password; remove both for a real clinic deployment.

## 6. Step 3 — Vercel frontend

1. Vercel → Add New Project → Import `tahaabdullah1/PetPulse`.
2. **Root Directory: `client`** (important — repo root has no app).
   Framework preset: Vite. Build: `npm run build`. Output: `dist`.
3. Environment Variables (Production):
   - `VITE_API_URL=https://api.yourdomain.com`
   - `VITE_GOOGLE_CLIENT_ID=<same client id as server GOOGLE_CLIENT_ID>`
   - `VITE_CHATWOOT_BASE_URL=https://chat.yourdomain.com` and
     `VITE_CHATWOOT_WEBSITE_TOKEN=<Chatwoot website inbox token>` (optional
     live-chat widget; omit both to disable)
   Vite bakes these in at build time — redeploy after changing them.
   Never put secrets in `VITE_*` variables.
4. Add domain `app.yourdomain.com` in Vercel → Domains, set the DNS
   record it shows. Then set server `CLIENT_URL=https://app.yourdomain.com`
   in `deploy/.env` (add any Vercel preview origins to `CLIENT_URLS`) and
   `docker compose up -d api` to apply.
5. Google Cloud Console → OAuth Web client → Authorized JavaScript
   origins: `https://app.yourdomain.com` (and your `*.vercel.app` URL
   if you also use it).

Order matters: deploy the VM API first, then Vercel, then update
`CLIENT_URL` to the final frontend URL, then test login.

## 7. Step 4 — n8n workflows (the services layer)

Open `https://n8n.yourdomain.com`, create the owner account, then
**import** the ready-made workflows from `deploy/n8n-workflows/`
(n8n → Workflows → Import from File), replace every `REPLACE_ME_*`
placeholder (Gemini API key, `N8N_WEBHOOK_SECRET`, Chatwoot account/inbox
IDs + API token, WAHA API key), and **activate** each workflow so the
production webhook URLs below are live:

1. **PetPulse Summary** — Webhook `POST petpulse-summary` →
   check header `x-n8n-secret` equals your `N8N_WEBHOOK_SECRET` →
   Gemini/AI node with the no-prescribing prompt → Respond to Webhook
   `{ "summary": "..." }`.
2. **PetPulse Guidance** — Webhook `POST petpulse-guidance` → secret
   check → AI triage → respond
   `{urgency, summary, redFlags, nextSteps}`. Add a branch:
   if `urgency = Emergency`, also send a WAHA alert to the clinic
   number and/or create a Chatwoot conversation for staff.
3. **WhatsApp → Chatwoot** — Webhook `POST whatsapp-incoming`
   (only the PetPulse bridge may call it, with `x-n8n-secret`) → ignore
   `fromMe` → find/create
   Chatwoot contact by phone → create conversation in the API inbox →
   post the message. Export: `whatsapp-to-chatwoot.json`.
4. **Chatwoot → WhatsApp** — Webhook `POST chatwoot-outgoing` (only the
   PetPulse bridge may call it, with `x-n8n-secret`) → only outgoing,
   non-private agent messages with a contact phone number →
   WAHA `POST http://waha:3000/api/sendText` with `X-Api-Key`,
   `session: default`, `chatId: <phone>@c.us`.
   Export: `chatwoot-to-whatsapp.json`. Point the Chatwoot API inbox
   webhook URL at `https://n8n.yourdomain.com/webhook/chatwoot-outgoing`,
   Point Chatwoot at the PetPulse bridge URL above, never directly at
   public n8n. Re-import updated workflow JSON after security changes and
   replace `REPLACE_ME_N8N_WEBHOOK_SECRET` in every workflow that contains
   it; old imported workflows do not update themselves.
5. Optional later: daily appointment report, no-show follow-up,
   vaccination-due campaign — all as scheduled n8n workflows calling
   the PetPulse API / WAHA. Appointment reminders already work
   directly from the backend cron via WAHA, no n8n needed.

Keep `N8N_ENCRYPTION_KEY` backed up — losing it loses stored
credentials. Use PostgreSQL for n8n (this kit does), not SQLite.

## 8. Step 5 — WAHA + Chatwoot wiring

1. WAHA dashboard is intentionally **not public**. From your laptop:
   ```bash
   ssh -L 3000:127.0.0.1:3000 <user>@<vm-ip>
   ```
   Then open `http://localhost:3000/dashboard`, log in with
   `WAHA_DASHBOARD_USERNAME/PASSWORD`, start session `default`,
   scan the QR with the clinic WhatsApp number
   (WhatsApp → Linked devices). Session data persists in the
   `waha_sessions` volume; back it up.
2. Chatwoot: open `https://chat.yourdomain.com`, create admin account
   (sign-up is disabled in this kit after that — create the first
   account promptly), then Settings → Inboxes → Add Inbox → **API**,
   webhook URL
   `https://api.yourdomain.com/api/integrations/chatwoot/webhook/<CHATWOOT_WEBHOOK_SECRET>`.
   For the AI bot, add a Chatwoot webhook (Message Created only) pointing to
   `https://api.yourdomain.com/api/integrations/chatwoot/bot/<CHATWOOT_WEBHOOK_SECRET>`.
   Note the Account ID, Inbox ID and your API access token for the
   n8n workflows. Invite vet/staff as agents. For the website live-chat
   widget, also add a **Website** inbox and copy its website token into
   Vercel as `VITE_CHATWOOT_WEBSITE_TOKEN` (with
   `VITE_CHATWOOT_BASE_URL=https://chat.yourdomain.com`), then redeploy.
3. Test end-to-end:
   - Owner enables WhatsApp reminders + phone in PetPulse → trigger
     reminders (staff/admin `POST /api/reminders/run` or wait for cron)
     → WhatsApp message arrives.
   - Send a WhatsApp message to the clinic number → appears in
     Chatwoot → agent replies → reply arrives on WhatsApp.
   - Staff generates a visit summary → n8n execution succeeds.
   - Owner uses Symptom Guidance → urgency result returns.

## 9. Operations checklist

- Backups: Atlas backups on; `pg_dump` for Chatwoot+n8n databases;
  copy n8n workflows export + `N8N_ENCRYPTION_KEY`; WAHA sessions volume.
- Updates: pin image tags, pull, run Chatwoot
  `db:chatwoot_prepare` on Chatwoot upgrades, redeploy API with
  `docker compose up -d --build api`. Frontend auto-deploys on push.
- Security: strong unique secrets in `.env` (`chmod 600`), SSH key only,
  only 22/80/443 open, demo quick-fill off outside presentations,
  production seed password unique/rotated, Chatwoot sign-up off, and
  Chatwoot/WAHA webhooks routed through the secret-verified PetPulse
  bridge (never direct public n8n). Rotate `CHATWOOT_WEBHOOK_SECRET` if a
  bridge URL is exposed.
- Monitoring: `docker compose ps`, `docker compose logs -f api n8n waha`,
  `/api/health` uptime check.

## 10. What I need from you to do the live deployment with you

1. A VM: Oracle Always Free account, or an x86 VPS (Contabo/Azure/Hetzner).
2. Vercel account and a domain (for api/n8n/chat/app subdomains).
3. MongoDB Atlas cluster, and a separate clinic WhatsApp number for WAHA.
4. You create the accounts and paste only non-secret values (public IP,
   domains, URLs) in chat. Passwords/keys go directly into the
   Vercel/VM/Atlas dashboards and the server `deploy/.env`, never in chat.
