# WA Ops Copilot

**WhatsApp operations copilot for small businesses (UMKM).** Customers chat as usual; the owner gets recorded orders, invoices, and a daily report - no manual re-typing.

**Orchestrated with [n8n](https://n8n.io).** Every inbound WhatsApp webhook, payment reminder, daily digest, and admin approval runs as an n8n workflow in [`workflows/`](workflows). The n8n editor is part of the stack at http://localhost:5678 (one-time owner setup on first open).

> Codename: WA Ops Copilot · Repo: `wa-ops-copilot`

![status](https://img.shields.io/badge/status-MVP-22c55e) ![tests](https://img.shields.io/badge/tests-passing-22c55e) ![eval](https://img.shields.io/badge/intent%20accuracy-100%25-22c55e) ![n8n](https://img.shields.io/badge/orchestrated%20with-n8n-EA4B71)

---

## Built on n8n

The flow is orchestrated by four n8n workflows. They are imported and published automatically when the container starts, so the demo runs without opening the editor.

| Workflow | Trigger | What it does |
| :--- | :--- | :--- |
| [`01-inbound-router.json`](workflows/01-inbound-router.json) | Webhook `/webhook/wa`, `/webhook/simulator` | Verifies the signature, normalizes the payload, routes to the flow engine |
| [`02-payment-reminder.json`](workflows/02-payment-reminder.json) | Cron 09:00 WITA | Triggers H+1 and H+3 payment reminders |
| [`03-daily-digest.json`](workflows/03-daily-digest.json) | Cron 20:00 WITA | Sends the owner's daily report |
| [`04-approve-handoff.json`](workflows/04-approve-handoff.json) | Webhook `/webhook/approve` | Sends an admin-approved reply and resolves the handoff |

After `docker compose up`, open http://localhost:5678. n8n asks for a one-time owner account on first open; the four workflows are already imported and published, so they run without the editor. See [`scripts/n8n-entry.sh`](scripts/n8n-entry.sh) for the headless import and publish step.

![n8n workflows](docs/screenshots/n8n/workflows.png)

<details>
<summary>Workflow canvases</summary>

| Inbound Router | Payment Reminder |
| :--- | :--- |
| ![inbound](docs/screenshots/n8n/01-inbound-router.png) | ![reminder](docs/screenshots/n8n/02-payment-reminder.png) |

| Daily Digest | Approve Handoff |
| :--- | :--- |
| ![digest](docs/screenshots/n8n/03-daily-digest.png) | ![approve](docs/screenshots/n8n/04-approve-handoff.png) |

</details>

---

## Why

- Orders arrive scattered in personal WhatsApp.
- Owners re-type them into notebooks/Sheets - often wrong or forgotten.
- Invoices are manual and payment reminders are inconsistent.
- Chats outside business hours go unanswered.

**This repo is a complete, runnable flow** (not a template dump): a demo web simulator, a real database, PDF invoices, human handoff, and a **measurable** AI evaluation.

## What works (MVP)

| Capability | Where |
| :--- | :--- |
| Receive WhatsApp messages + **idempotent dedupe** (`wa_message_id`) | n8n `WA Inbound Router` → engine |
| 6 intents + structured extraction (rule-based baseline) | `engine/src/classifier.mjs` |
| FAQ answers from official catalog/policies only | engine `flow.mjs` |
| Step-by-step order capture with explicit confirmation | engine state machine |
| Server-side total (price always from DB) | `engine/src/flow.mjs` |
| PDF invoice via Gotenberg | `engine/src/invoice.mjs` |
| Human handoff + admin approval queue | `admin/` + n8n `Approve Handoff` |
| Payment reminders H+1 / H+3 (stop when paid) | n8n cron → engine |
| Daily digest at 20:00 WITA | n8n cron → engine |
| 50-case evaluation with CI gate | `evals/run.mjs` |
| Web simulator (no Meta account) | `simulator/` |

---

## Screenshots

| Simulator (chat) | Admin - Dashboard |
| :--- | :--- |
| ![simulator](docs/screenshots/simulator.png) | ![dashboard](docs/screenshots/admin-dashboard.png) |

| Admin - Orders | Admin - Handoff queue |
| :--- | :--- |
| ![orders](docs/screenshots/admin-orders.png) | ![handoffs](docs/screenshots/admin-handoffs.png) |

---

## Architecture

```
WhatsApp Cloud API ──webhook──┐
                              ▼
                     ┌─────────────────┐        ┌──────────────────────┐
Simulator (web) ────▶│  n8n (channel   │──────▶ │  engine (flow core)  │
   :8080             │  + scheduler)   │  HTTP  │  state machine + DB  │
                     └────────┬────────┘        └───────┬──────────────┘
                              │                          │
                              │                ┌─────────┼──────────────┐
                              ▼                ▼         ▼              ▼
                       (verify signature,  PostgreSQL  Gotenberg   sender
                        dedupe, route,     (orders,    (PDF)       (demo file /
                        cron reminders)     chat, log)              WA API)
                              │
                              ▼
                     Next.js Admin :3000  (read DB + approve handoff)
```

**Design split (documented decision):**
- **n8n** owns channel concerns - webhook verification, dedupe hand-off, scheduled reminders/digest, and approval routing. It is the "orchestration" layer and is fully importable/activatable headlessly.
- **engine** (small Node service) owns the conversation state machine and data access, so the product logic is testable without a running n8n instance.
- **LLM never writes SQL.** All totals are computed server-side from `order_items`.

The flow engine holds the conversation state machine and data access; n8n routes channel events into it.

---

## Quick start

Prerequisites: Docker + Docker Compose. No Meta account and no API key needed (demo mode).

```bash
cp .env.example .env
# optional: change N8N_ENCRYPTION_KEY
docker compose up --build
```

| Service | URL |
| :--- | :--- |
| **Simulator** (chat demo) | http://localhost:8080 |
| **Admin panel** | http://localhost:3000 |
| **n8n editor** | http://localhost:5678 |
| Engine (health) | http://localhost:3002/healthz |

The n8n container auto-imports and publishes the workflows on boot (see `scripts/n8n-entry.sh`). First boot takes ~30-60s. The editor asks for a one-time owner account on first open; this does not affect the running workflows.

### Try the flow (2 minutes)

1. Open http://localhost:8080.
2. Send: `Halo` → `Berapa harga nasi goreng?` → `Saya mau pesan 2 nasi goreng spesial` → `Antar saja` → `Jl. Contoh No. 1, Makassar` → `Budi` → `ya`.
3. The bot returns an invoice link; the PDF is served from `/files/invoices/WI-XXXXXX.pdf`.
4. Open the admin panel: the order appears under **Pesanan**; the invoice is downloadable.
5. Send `Saya mau komplain, makanannya basi` → a handoff appears at **Handoff**; approve a reply there and it is "sent" (written to `data/outbox.log` in demo mode).

Dedup proof: the simulator sends a `wa_message_id`; sending the same webhook 5× creates exactly one order (see `tests/dedupe.test.mjs`).

---

## Evaluation

```bash
node evals/gen-cases.mjs   # (re)generate 50 cases
node evals/run.mjs         # run metrics + enforce thresholds
```

Latest run (50 cases: 20 FAQ, 15 complete orders, 8 incomplete, 4 complaints, 3 spam):

| Metric | Threshold | Result |
| :--- | :--- | :--- |
| Intent accuracy | ≥ 95% | **100.0%** |
| Extraction accuracy (product/qty) | ≥ 90% | **100.0%** |
| Escalation accuracy | ≥ 90% | **100.0%** |
| Price errors | 0 | **0** |
| Duplicate orders | 0 | **0** |
| p95 classify latency | < 10 s | **~0.5 ms** |

CI (`.github/workflows/ci.yml`) runs schema migration, unit tests, and the evaluation gate; it fails the build if any threshold is missed. The dataset and runner live in `evals/`.

> The baseline is a deterministic rule-based classifier (the demo "recorded" model). Swap in an LLM adapter for production - the eval harness and thresholds are unchanged.

---

## Project structure

```
wa-ops-copilot/
├─ docker-compose.yml
├─ Caddyfile                 # simulator static + /webhook → n8n + /files → engine
├─ db/
│  ├─ migrations/            # 13-table schema + indexes
│  └─ seed/demo-business.sql # 1 warung, 12 products, 3 policies
├─ engine/                   # flow core (state machine + data access)
├─ workflows/                # n8n workflows (fixed IDs, auto-published)
├─ admin/                    # Next.js admin (orders, chats, handoff approve)
├─ simulator/                # WhatsApp-like chat demo
├─ evals/                    # 50-case dataset + metrics runner
├─ tests/                    # idempotency + classifier unit tests
├─ docs/screenshots/         # README screenshots (other docs stay local)
└─ .github/workflows/ci.yml
```

---

## Security & limitations (MVP)

- Demo mode is **open by design** (`N8N_USER_MANAGEMENT_DISABLED=true`, no auth on admin). Enable auth and RBAC before exposing it.
- `DEMO_MODE=true` uses a rule-based classifier and writes sends to `data/outbox.log` - no Meta account required. Production uses the WhatsApp Cloud API.
- Webhook signature verification (`X-Hub-Signature-256`) runs in the n8n normalize node when `WA_APP_SECRET` is set.
- WhatsApp's 24-hour messaging window and template rules apply to reminders in production.
- No payment gateway integration yet (roadmap).

## Roadmap

1. Payment gateway + bank reconciliation.
2. Multi-branch & stock.
3. Voice note transcription.
4. Multi-tenant SaaS + billing.
5. MCP server to query orders/reports from Claude/ChatGPT.

## Docs

The PDR, plan, architecture notes, demo script, and evaluation notes are kept in the local `docs/` folder and are not published in this repo. The screenshots used above live in `docs/screenshots/`.
