# Architecture

## Overview

WA Ops Copilot turns WhatsApp conversations into recorded orders, invoices, and daily reports. It is built around three planes:

1. **Channel plane — n8n.** Receives webhooks (WhatsApp Cloud API + simulator), verifies the signature, normalizes payloads, and routes to the engine. It also runs scheduled jobs (payment reminders, daily digest) and the admin approval webhook.
2. **Flow plane — engine (Node).** The conversation state machine, intent classification, slot filling, order creation, invoice generation, and handoff logic. All writes go through it, so there is a single source of truth.
3. **Presentation plane — Next.js admin + web simulator.** Admin reads the database directly (read-only) and posts approvals to n8n. The simulator is a static chat page served by Caddy and uses the same `/webhook/simulator` path as production.

## Why this split

The specification frames n8n as the orchestration engine. This implementation keeps n8n as the **channel/scheduler orchestrator** and puts the stateful business logic in a small, testable engine service. The rationale:

- **Testability.** The state machine and idempotency can be unit-tested without booting n8n (`tests/dedupe.test.mjs`).
- **Credential-free headless demo.** n8n's Postgres credentials are normally created via the UI; a demo that must run `docker compose up` with zero setup cannot rely on that. The engine owns DB access; n8n only makes HTTP calls.
- **Still observable in n8n.** Every inbound message, reminder, digest, and approval is visible as an n8n execution.

If you prefer a pure-n8n build, the engine endpoints map 1:1 to n8n Code/Postgres nodes; see the workflow mapping below.

## Components

| Component | Tech | Responsibility |
| :--- | :--- | :--- |
| `postgres` | PostgreSQL 16 | All persistent state (13 tables) |
| `migrate` | psql one-shot | Applies schema + demo seed |
| `engine` | Node + Express + pg | Flow core, classifier, invoice, jobs |
| `gotenberg` | Gotenberg 8 | HTML → PDF rendering |
| `n8n` | n8n (latest) | Webhooks, scheduling, approval routing |
| `admin` | Next.js 14 (App Router) | Orders, conversations, handoff queue |
| `simulator` | static HTML/JS | WhatsApp-like demo chat |
| `caddy` | Caddy 2 | Static simulator + reverse proxies |

## Data model

13 tables: `businesses`, `products`, `policies`, `customers`, `conversations`, `messages`, `orders`, `order_items`, `invoices`, `ai_runs`, `handoffs`, `eval_cases`, `eval_results`.

Key invariants:
- `messages.wa_message_id` is **UNIQUE** → an inbound retry is processed once.
- `orders.total` is computed from `order_items` (unit price copied from `products` at order time); the LLM never supplies a total.
- `invoices.reminder_count` drives the H+1 / H+3 reminders and they stop when `orders.status = 'paid'`.

## Conversation state machine

```
NEW → GREETING → BROWSING ⇄ FAQ
                    │
                    ▼
                ORDERING (slot filling)
                    │ all slots filled
                    ▼
              AWAITING_CONFIRM ──"tidak"──▶ ORDERING
                    │ "ya"
                    ▼
                CONFIRMED → INVOICED → PAID → CLOSED
                    │
                    └──(complaint / refund / low confidence)──▶ HANDOFF
```

- Every transition persists `conversations.state`.
- 30-minute idle returns `ORDERING`/`AWAITING_CONFIRM` to `BROWSING` without losing `context_json`.
- Handoff triggers: complaint, explicit human request, or confidence < 0.65.

## Workflow mapping (spec → repo)

| Spec | Repo |
| :--- | :--- |
| W1 Inbound Router | `workflows/01-inbound-router.json` (webhook → normalize/verify → engine) |
| S1 Classify & Extract | `engine/src/classifier.mjs` (+ `ai_runs` logging) |
| S2 FAQ Answer | `engine/src/flow.mjs` `infoReply` / `productListReply` |
| S3 Order Capture | `engine/src/flow.mjs` `orderStep` |
| S4 Confirm & Create | `engine/src/flow.mjs` `confirmStep` / `createOrderAndInvoice` |
| S5 Invoice | `engine/src/invoice.mjs` (Gotenberg) |
| S6 Send Reply | `engine/src/sender.mjs` (demo file / WA Cloud API) |
| S7 Handoff | engine `ensureHandoff` + `admin/` + `04-approve-handoff.json` |
| S8 Payment Reminder | `workflows/02-payment-reminder.json` → `engine/src/jobs.mjs` |
| S9 Daily Digest | `workflows/03-daily-digest.json` → `engine/src/jobs.mjs` |
| W10 Evaluation | `evals/run.mjs` (+ CI gate) |

## n8n headless bootstrap

n8n workflows are imported and published automatically by `scripts/n8n-entry.sh`:

1. `n8n import:workflow --separate --input=/workflows`
2. start n8n, wait for `/healthz`
3. `n8n publish:workflow --id=<fixed id>` for each workflow (n8n applies it within seconds)

Fixed IDs (`wa-inbound-router`, `wa-payment-reminder`, `wa-daily-digest`, `wa-approve-handoff`) make this deterministic.

## Data flow (single order)

1. Simulator → `POST /webhook/simulator` (Caddy → n8n).
2. n8n normalizes and `POST http://engine:3000/flow/inbound`.
3. Engine: dedupe message → classify → advance state → (when confirmed) create order + items + invoice.
4. Engine renders invoice via Gotenberg, stores PDF in `data/invoices/`, serves it at `/files/invoices/<code>.pdf`.
5. Engine writes the outbound message + demo outbox, returns the reply.
6. n8n responds to the webhook; simulator renders the bubble.
