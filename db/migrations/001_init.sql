-- 001_init.sql - WA Ops Copilot schema (13 core tables)
-- All writes flow through the engine; LLM never writes to DB directly.
create extension if not exists pgcrypto;

-- 1. businesses (single row in MVP)
create table if not exists businesses (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null default gen_random_uuid(),
  name          text not null,
  timezone      text not null default 'Asia/Makassar',
  wa_phone_id   text,
  address       text,
  hours         jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

-- 2. products - single source of truth for price
create table if not exists products (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses(id) on delete cascade,
  sku           text not null,
  name          text not null,
  price         numeric(12,2) not null check (price >= 0),
  unit          text not null default 'porsi',
  active        boolean not null default true,
  stock_optional integer,
  created_at    timestamptz not null default now(),
  unique (business_id, sku)
);

-- 3. policies - hours, shipping, refund, etc.
create table if not exists policies (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses(id) on delete cascade,
  topic         text not null,
  content       text not null,
  created_at    timestamptz not null default now(),
  unique (business_id, topic)
);

-- 4. customers - unique per wa_id
create table if not exists customers (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid references businesses(id) on delete set null,
  wa_id           text not null unique,
  name            text,
  default_address text,
  created_at      timestamptz not null default now()
);

-- 5. conversations - state machine
create table if not exists conversations (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid references businesses(id) on delete set null,
  customer_id     uuid not null references customers(id) on delete cascade,
  state           text not null default 'NEW'
                  check (state in ('NEW','GREETING','BROWSING','FAQ','ORDERING',
                                   'AWAITING_CONFIRM','CONFIRMED','INVOICED','PAID','CLOSED','HANDOFF')),
  context_json    jsonb not null default '{}'::jsonb,
  last_message_at timestamptz,
  handoff         boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- 6. messages - idempotent via wa_message_id
create table if not exists messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  wa_message_id   text unique,
  direction       text not null check (direction in ('in','out')),
  body            text not null,
  media_url       text,
  created_at      timestamptz not null default now()
);

-- 7. orders - total is always computed server-side
create table if not exists orders (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  business_id     uuid references businesses(id) on delete set null,
  customer_id     uuid not null references customers(id) on delete restrict,
  conversation_id uuid references conversations(id) on delete set null,
  status          text not null default 'draft'
                  check (status in ('draft','confirmed','invoiced','paid','cancelled')),
  subtotal        numeric(12,2) not null default 0,
  delivery_fee    numeric(12,2) not null default 0,
  total           numeric(12,2) not null default 0,
  method          text not null check (method in ('antar','ambil')),
  address         text,
  scheduled_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- 8. order_items - price copied at order time
create table if not exists order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  product_id  uuid references products(id) on delete set null,
  qty         integer not null check (qty > 0),
  unit_price  numeric(12,2) not null,
  line_total  numeric(12,2) not null
);

-- 9. invoices - unique number
create table if not exists invoices (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  number      text not null unique,
  pdf_url     text,
  issued_at   timestamptz not null default now(),
  due_at      timestamptz,
  reminded_at timestamptz,
  reminder_count integer not null default 0,
  unique (order_id)
);

-- 10. ai_runs - audit + evaluation
create table if not exists ai_runs (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade,
  step            text not null,
  model           text,
  input_tokens    integer,
  output_tokens   integer,
  latency_ms      integer,
  output_json     jsonb,
  confidence      numeric(4,3),
  created_at      timestamptz not null default now()
);

-- 11. handoffs - human queue
create table if not exists handoffs (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  reason          text not null,
  status          text not null default 'open' check (status in ('open','approved','resolved')),
  assigned_to     text,
  draft_reply     text,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now()
);

-- 12. eval_cases - test dataset
create table if not exists eval_cases (
  id              uuid primary key default gen_random_uuid(),
  input           text not null,
  expected_intent text not null,
  expected_json   jsonb not null default '{}'::jsonb,
  tags            text[] not null default '{}'
);

-- 13. eval_results - evaluation output
create table if not exists eval_results (
  id              uuid primary key default gen_random_uuid(),
  run_id          uuid not null,
  case_id         uuid,
  input           text,
  expected_intent text,
  actual_intent   text,
  passed          boolean not null default false,
  detail          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
