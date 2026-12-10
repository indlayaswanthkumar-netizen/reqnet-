# RESQNET AI — Autonomous Emergency Response & Supply Chain Logistics Swarm

**Hackathon:** PROMPTWARS × NIAT_ANNAMACHARYA

RESQNET AI is an end-to-end disaster relief coordination platform that ingests incident reports, audits depot inventory, matches available fleet capacity, evaluates candidate delivery routes, prioritizes relief requests, and generates proposed relief missions for **mandatory human commander approval**.

---

## Core Operational Safeguards

- **Dual Operating Modes:**
  - **Demo Mode:** Runs immediately with clearly labeled `SIMULATED DATA` and a real Node/Express + Gemini backend (`server.ts`).
  - **Connected Mode:** Connects to Supabase PostgreSQL, Row Level Security (RLS), Supabase Auth, and Supabase Edge Functions when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
- **Human-in-the-Loop Approval:** AI agents only generate `PROPOSED` missions. Stock deductions and vehicle assignments are executed atomically only after an authorized human coordinator approves the mission (`approve_mission_tx`). Approval in software does not represent real-world physical dispatch.
- **Strict Provenance Labeling:** Every record is tagged `LIVE DATA`, `SIMULATED DATA`, `AI GENERATED`, `VERIFIED`, or `UNVERIFIED`.
- **Transparent AI Fallback:** If `GEMINI_API_KEY` is unavailable or fails, all six specialized agents execute deterministic rule-based algorithms and display `RULE-BASED FALLBACK`.

---

## Six Specialized AI Agents

1. **Disaster Intelligence Agent (`src/agents/disaster.agent.ts`)** — Classifies disaster type, estimates severity (1–10), ranks affected zones, and marks unverified estimates explicitly.
2. **Supply & Inventory Agent (`src/agents/supply.agent.ts`)** — Audits 6 essential relief categories, computes `Shortage = max(0, Required - Available)`, flags low stock, and caps allocations at available stock.
3. **Fleet Coordination Agent (`src/agents/fleet.agent.ts`)** — Selects `AVAILABLE` unassigned vehicles by payload capacity and proximity while preventing double allocation.
4. **Route Intelligence Agent (`src/agents/route.agent.ts`)** — Computes hub-to-incident road estimates, checks weather disruptions, and labels routes `CANDIDATE ROUTE`, `REPORTED DISRUPTION`, or `UNVERIFIED ROAD CONDITION`.
5. **Relief Order Agent (`src/agents/relief.agent.ts`)** — Validates relief requests, prioritizes `CRITICAL`/`HIGH` camps, and computes match rates against warehouse stock.
6. **Central Mission Coordinator (`src/agents/coordinator.agent.ts`)** — Orchestrates all five specialist agents, records JSON execution traces, and submits a proposed mission for human approval.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Leaflet.js + OpenStreetMap, Lucide Icons
- **Server / AI Proxy:** Node.js, Express, `@google/genai` (`gemini-4-hydrogen`), Open-Meteo Weather API
- **Database & Cloud Backend:** Supabase PostgreSQL (14 tables), Row Level Security, Atomic PL/pgSQL Transactions, Supabase Edge Functions (`coordinate-mission`, `ai-agent`, `weather`)
- **Deployment:** GitHub + Vercel + Supabase Cloud

---

## Local Installation & Running

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

### Production Build & Typecheck

```bash
npm run lint
npm run build
npm start
```

---

## Supabase Cloud Setup (Connected Mode)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and execute the migration files in order:
   - `supabase/migrations/001_initial_schema.sql` (creates all 14 tables, constraints, and indexes)
   - `supabase/migrations/002_rls_and_functions.sql` (enables RLS, role protections, and atomic `approve_mission_tx` / `reject_mission_tx` functions)
   - `supabase/migrations/003_seed_data.sql` (inserts clearly labeled simulated hackathon seed data)
3. Deploy the Edge Functions using the Supabase CLI:
   ```bash
   supabase link --project-ref <YOUR_PROJECT_REF>
   supabase secrets set GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>
   supabase functions deploy coordinate-mission
   supabase functions deploy ai-agent
   supabase functions deploy weather
   ```
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your `.env` (or Vercel environment variables). **Never** expose `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in `VITE_*` variables.

---

## GitHub & Vercel Deployment

1. Push the repository to GitHub (`.gitignore` excludes `node_modules/`, `dist/`, and `.env*`).
2. Import the GitHub repository into [Vercel](https://vercel.com):
   - Framework Preset: **Vite** (`vercel.json` is preconfigured)
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. Add environment variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL` (public Supabase URL)
   - `VITE_SUPABASE_ANON_KEY` (public Supabase anon key)
   - `GEMINI_API_KEY` (server-side only, if running Node server routes)

---

## Known Limitations

- In Demo Mode without Supabase credentials, operational state changes persist in server memory during the runtime session and reset on server restart.
- Route safety and road closure labels rely on zone access metadata and Open-Meteo weather telemetry; live commercial traffic feeds are not integrated, so all routes require local verification before physical movement.
- Vehicle GPS coordinates in Demo Mode are simulated staging coordinates (`isSimulatedLocation: true`).
