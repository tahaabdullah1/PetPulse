# PetPulse — Veterinary & Pet Care Management System (MERN)

PetPulse is a single-clinic veterinary management portal built with **MongoDB, Express, React (Vite), and Node.js**, featuring role-based portals for **Pet Owners**, **Vet / Staff**, and **Clinic Admins**, atomic appointment slot locking, Gemini AI visit summaries (with fallback), and automated reminders.

---

## Project Structure

```text
PetPulse/
├── client/     # React + Vite frontend
└── server/     # Node.js + Express + Mongoose backend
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

Seed demo accounts & sample data:
```powershell
npm run seed
```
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
Open **`http://localhost:5173`**.

---

## Demo Accounts (from `npm run seed`)
All seeded accounts use password **`Password123!`**:
- **Owner:** `owner@petpulse.local`
- **Vet / Staff:** `vet@petpulse.local`
- **Admin:** `admin@petpulse.local`
