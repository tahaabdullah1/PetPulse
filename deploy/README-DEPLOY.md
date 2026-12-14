# PetPulse Deployment Kit
## Vercel (frontend) + Oracle Always Free (backend, n8n, WAHA, Chatwoot)

Analysed from https://github.com/tahaabdullah1/PetPulse at commit `bebacbe`
("Add Vercel config, Google Sign-In, Symptom Guidance, n8n and WAHA hooks").

> Status: this kit is prepared and config-checked, but **not yet deployed**.
> Deployment still needs your own accounts: Vercel, Oracle Cloud, MongoDB
> Atlas, a domain, Google Cloud (optional), and a WhatsApp number for WAHA.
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

## 2. Gaps to know before deploying

1. No Dockerfile / docker-compose / CI / tests in the repo. This kit adds
   `server.Dockerfile` + `docker-compose.yml` (copy this `deployment/`
   folder into the repo root as `deploy/` on the server, see §5).
2. CORS allows **one** `CLIENT_URL` only. Vercel *preview* URLs will not
   be able to log in until the server is changed to an allow-list.
   Production URL works.
3. Cross-site cookies: `*.vercel.app` → `api.yourdomain.com` is cross-site.
   The code's `SameSite=None; Secure` handles Chrome, but Safari can still
   block third-party cookies. Best fix: put the frontend on your own
   subdomain too (`app.yourdomain.com` on Vercel + `api.yourdomain.com`
   on Oracle = same site).
4. No rate-limiting/helmet yet. Add before real public use.
5. Seed demo accounts use a known password. For a public deployment,
   either skip seeding or change those passwords immediately.
6. WAHA is an **unofficial** WhatsApp Web API. Use a separate clinic
   number, get owner opt-in, send low volume. Ban risk exists; the
   official alternative is WhatsApp Business Cloud API.
7. README in the repo does not yet document Google/n8n/WAHA env vars;
   `server/.env.example` does.

## 3. Target architecture

```
Owner / Staff / Admin browser
        |
        v
Vercel: app.yourdomain.com  (client/, VITE_API_URL=https://api.yourdomain.com)
        |  HTTPS + session cookie (credentials: include)
        v
Oracle Always Free VM (Ubuntu 24.04 ARM, Docker Compose, Caddy HTTPS)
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
- Chatwoot → n8n: use the public
  `https://n8n.yourdomain.com/webhook/chatwoot-outgoing`
  (Chatwoot validates the API-inbox webhook URL in its UI).

### Will it fit on Oracle Always Free?
Current Always Free Ampere A1 allowance is **2 OCPU + 12 GB RAM total**
(it was halved from 4/24 in June 2026; older guides still quote 4/24).
Estimated idle/typical use: API ~0.2 GB, n8n ~0.5–1 GB, WAHA (GOWS,
no Chromium) ~0.5–1 GB, Chatwoot web+worker ~1.5–2.5 GB,
Postgres+Redis ~0.5 GB, Caddy negligible. Total roughly 3.5–5.5 GB —
fits in 12 GB. CPU (2 OCPU) is the tight part; fine for a clinic demo /
small team, not for heavy traffic. All images used here publish
`linux/arm64` builds; WAHA must use an `-arm` tag (this kit uses
`devlikeapro/waha:gows-arm`). Add 2 GB swap for Chatwoot upgrades.
Oracle may reclaim *idle* Always Free VMs and A1 capacity is often
unavailable in busy home regions — keep backups outside the VM.

## 4. Step 1 — Domain + DNS

You need a domain you control (any registrar; Cloudflare DNS is fine).
Create A records pointing to the Oracle VM public IP:

- `app`  → Vercel (use the CNAME/A value Vercel shows for the domain)
- `api`  → Oracle VM IP
- `n8n`  → Oracle VM IP
- `chat` → Oracle VM IP

No domain yet? You can test with a free DuckDNS subdomain, but multiple
subdomains (api/n8n/chat) really need your own domain.

## 5. Step 2 — Oracle VM + backend stack

1. Oracle Cloud → Compute → Create instance:
   Ubuntu 24.04, shape `VM.Standard.A1.Flex`, **2 OCPU / 12 GB**,
   public IPv4, save the SSH key.
2. Open ports **80 and 443 only** (22 is already open) in *both* places:
   - OCI: VCN → Security Lists → Default → Add Ingress Rules
     `0.0.0.0/0` TCP 80 and 443.
   - Ubuntu iptables (insert above the REJECT rule, then persist):
     `sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT` and same
     for 443; `sudo netfilter-persistent save`.
   Do **not** open 5000, 5678, 3000, 5432, or 6379.
3. SSH in, install Docker Engine + Compose plugin, add 2 GB swap.
4. Clone the project and copy this kit in as `deploy/`:
   ```bash
   git clone https://github.com/tahaabdullah1/PetPulse.git
   # copy docker-compose.yml, Caddyfile, server.Dockerfile,
   # init-db.sql and .env.example from this kit into PetPulse/deploy/
   cd PetPulse/deploy
   cp .env.example .env
   nano .env   # fill every CHANGE_ME, set your real domains
   ```
5. MongoDB Atlas: create cluster + DB user; Network Access allow the
   Oracle VM public IP (avoid `0.0.0.0/0` if you can). Put the URI in
   `.env` as `MONGO_URI`.
6. Start databases, prepare Chatwoot, then start everything:
   ```bash
   docker compose up -d postgres redis
   docker compose run --rm chatwoot-web bundle exec rails db:chatwoot_prepare
   docker compose up -d --build
   docker compose ps
   curl https://api.yourdomain.com/api/health
   ```
7. Seed demo data once (optional; change passwords after):
   ```bash
   docker compose exec api node src/seed.js
   ```

## 6. Step 3 — Vercel frontend

1. Vercel → Add New Project → Import `tahaabdullah1/PetPulse`.
2. **Root Directory: `client`** (important — repo root has no app).
   Framework preset: Vite. Build: `npm run build`. Output: `dist`.
3. Environment Variables (Production):
   - `VITE_API_URL=https://api.yourdomain.com`
   - `VITE_GOOGLE_CLIENT_ID=<same client id as server GOOGLE_CLIENT_ID>`
   Vite bakes these in at build time — redeploy after changing them.
   Never put secrets in `VITE_*` variables.
4. Add domain `app.yourdomain.com` in Vercel → Domains, set the DNS
   record it shows. Then set server `CLIENT_URL=https://app.yourdomain.com`
   in Oracle `.env` and `docker compose up -d api` to apply.
5. Google Cloud Console → OAuth Web client → Authorized JavaScript
   origins: `https://app.yourdomain.com` (and your `*.vercel.app` URL
   if you also use it).

Order matters: deploy Oracle API first, then Vercel, then update
`CLIENT_URL` to the final frontend URL, then test login.

## 7. Step 4 — n8n workflows (the services layer)

Open `https://n8n.yourdomain.com`, create the owner account, then build
and **activate** these workflows (production webhook URLs):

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
   (WAHA sends `message` events here) → ignore `fromMe` → find/create
   Chatwoot contact by phone → find/create conversation in the API
   inbox → post the message. Tip: WAHA publishes official n8n
   Chatwoot templates; import those instead of building from scratch,
   then adjust URLs/credentials to this stack.
4. **Chatwoot → WhatsApp** — Webhook `POST chatwoot-outgoing`
   (set as the Chatwoot API inbox webhook URL) → only outgoing,
   non-private messages → WAHA `POST http://waha:3000/api/sendText`
   with `X-Api-Key`, `session: default`, `chatId: <phone>@c.us`.
5. Optional later: daily appointment report, no-show follow-up,
   vaccination-due campaign — all as scheduled n8n workflows calling
   the PetPulse API / WAHA. Appointment reminders already work
   directly from the backend cron via WAHA, no n8n needed.

Keep `N8N_ENCRYPTION_KEY` backed up — losing it loses stored
credentials. Use PostgreSQL for n8n (this kit does), not SQLite.

## 8. Step 5 — WAHA + Chatwoot wiring

1. WAHA dashboard is intentionally **not public**. From your laptop:
   ```bash
   ssh -L 3000:127.0.0.1:3000 ubuntu@<oracle-ip>
   ```
   Then open `http://localhost:3000/dashboard`, log in with
   `WAHA_DASHBOARD_USERNAME/PASSWORD`, start session `default`,
   scan the QR with the clinic WhatsApp number
   (WhatsApp → Linked devices). Session data persists in the
   `waha_sessions` volume; back it up.
2. Chatwoot: open `https://chat.yourdomain.com`, create admin account
   (sign-up is disabled in this kit after that — create the first
   account promptly), then Settings → Inboxes → Add Inbox → **API**,
   webhook URL `https://n8n.yourdomain.com/webhook/chatwoot-outgoing`.
   Note the Account ID, Inbox ID and your API access token for the
   n8n workflows. Invite vet/staff as agents.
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
  only 22/80/443 open, change/remove seed passwords, Chatwoot sign-up off.
- Monitoring: `docker compose ps`, `docker compose logs -f api n8n waha`,
  `/api/health` uptime check.

## 10. What I need from you to do the live deployment with you

1. Do you already have: Oracle Cloud account? Vercel account? A domain?
2. Your domain name (for api/n8n/chat/app subdomains).
3. Confirmation to proceed step by step — you will create accounts and
   paste only non-secret values (public IP, domains, URLs) here.
   Passwords/keys go directly into Vercel/Oracle/Atlas dashboards and
   the server `.env`, never in chat.
