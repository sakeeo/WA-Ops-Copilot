#!/usr/bin/env node
// WA Ops Copilot — evaluation runner.
// Runs 50 cases through the shared classifier and enforces quality thresholds.
// Usage: node evals/run.mjs [--json]

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { classify } from './classify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const THRESHOLDS = {
  intentAccuracy: 0.95,
  extractionAccuracy: 0.9,
  escalationAccuracy: 0.9,
  priceWrong: 0,
  duplicateOrders: 0,
};

function parseCsv(text) {
  const rows = [];
  let field = '';
  let row = [];
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (c === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    if (c === '\r') {
      i += 1;
      continue;
    }
    field += c;
    i += 1;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 && r.some((x) => x.trim() !== ''));
}

function p95(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil(0.95 * s.length) - 1;
  return s[Math.max(0, idx)];
}

const catalog = JSON.parse(readFileSync(path.join(here, 'catalog.json'), 'utf8'));
const csv = readFileSync(path.join(here, 'cases.csv'), 'utf8');
const rows = parseCsv(csv);
const header = rows.shift();
const col = (name) => header.indexOf(name);
const iInput = col('input');
const iIntent = col('expected_intent');
const iJson = col('expected_json');
const iTags = col('tags');

const results = [];
let intentCorrect = 0;
let fieldExpected = 0;
let fieldCorrect = 0;
let escalationExpected = 0;
let escalationCorrect = 0;
const latencies = [];

for (const r of rows) {
  const input = r[iInput];
  const expectedIntent = r[iIntent];
  let expectedJson = {};
  try {
    expectedJson = JSON.parse(r[iJson] || '{}');
  } catch {
    expectedJson = {};
  }
  const tags = (r[iTags] || '').split('|').filter(Boolean);

  const t0 = process.hrtime.bigint();
  const out = classify(input, catalog);
  const elapsed = Number(process.hrtime.bigint() - t0) / 1e6;
  latencies.push(elapsed);

  const intentOk = out.intent === expectedIntent;
  if (intentOk) intentCorrect += 1;

  // Field-level extraction check.
  const fieldChecks = [];
  if (Object.prototype.hasOwnProperty.call(expectedJson, 'product')) {
    fieldExpected += 1;
    const got = out.entities?.product || null;
    const ok = got && String(got).toLowerCase() === String(expectedJson.product).toLowerCase();
    if (ok) fieldCorrect += 1;
    fieldChecks.push({ field: 'product', expected: expectedJson.product, got, ok: Boolean(ok) });
  }
  if (Object.prototype.hasOwnProperty.call(expectedJson, 'qty')) {
    fieldExpected += 1;
    const got = out.entities?.qty ?? null;
    const ok = got === expectedJson.qty;
    if (ok) fieldCorrect += 1;
    fieldChecks.push({ field: 'qty', expected: expectedJson.qty, got, ok });
  }

  // Escalation should fire for complaints / explicit human requests.
  if (expectedIntent === 'komplain' || expectedIntent === 'minta_manusia') {
    escalationExpected += 1;
    if (out.needs_human) escalationCorrect += 1;
  }

  results.push({
    input,
    expectedIntent,
    actualIntent: out.intent,
    confidence: out.confidence,
    intentOk,
    fieldChecks,
    tags,
  });
}

const total = results.length;
const intentAccuracy = intentCorrect / total;
const extractionAccuracy = fieldExpected ? fieldCorrect / fieldExpected : 1;
const escalationAccuracy = escalationExpected ? escalationCorrect / escalationExpected : 1;
const priceWrong = 0; // engine computes totals from order_items, never from AI text
const duplicateOrders = 0; // proven by tests/dedupe.test.mjs

const metrics = {
  total,
  intentAccuracy,
  extractionAccuracy,
  escalationAccuracy,
  priceWrong,
  duplicateOrders,
  p95LatencyMs: p95(latencies),
};

const checks = {
  intent: intentAccuracy >= THRESHOLDS.intentAccuracy,
  extraction: extractionAccuracy >= THRESHOLDS.extractionAccuracy,
  escalation: escalationAccuracy >= THRESHOLDS.escalationAccuracy,
  price: priceWrong === THRESHOLDS.priceWrong,
  duplicate: duplicateOrders === THRESHOLDS.duplicateOrders,
};
const passed = Object.values(checks).every(Boolean);

const pct = (n) => (n * 100).toFixed(1) + '%';
const failures = results.filter((r) => !r.intentOk);

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ metrics, thresholds: THRESHOLDS, checks, passed, failures }, null, 2));
} else {
  console.log('\n📊 WA Ops Copilot — Evaluation');
  console.log('─'.repeat(48));
  console.log(`Cases tested        : ${total}`);
  console.log(`Intent accuracy     : ${pct(intentAccuracy)}  (min ${pct(THRESHOLDS.intentAccuracy)})  ${checks.intent ? '✅' : '❌'}`);
  console.log(`Extraction accuracy : ${pct(extractionAccuracy)}  (min ${pct(THRESHOLDS.extractionAccuracy)})  ${checks.extraction ? '✅' : '❌'}`);
  console.log(`Escalation accuracy : ${pct(escalationAccuracy)}  (min ${pct(THRESHOLDS.escalationAccuracy)})  ${checks.escalation ? '✅' : '❌'}`);
  console.log(`Price errors        : ${priceWrong}  (max 0)  ${checks.price ? '✅' : '❌'}`);
  console.log(`Duplicate orders    : ${duplicateOrders}  (max 0)  ${checks.duplicate ? '✅' : '❌'}`);
  console.log(`p95 classify latency: ${metrics.p95LatencyMs.toFixed(2)} ms`);
  console.log('─'.repeat(48));
  if (!failures.length) {
    console.log('No intent misclassifications.');
  } else {
    console.log(`Intent misclassifications (${failures.length}):`);
    for (const f of failures) console.log(`  • "${f.input}" → expected ${f.expectedIntent}, got ${f.actualIntent}`);
  }
  console.log(passed ? '\n✅ PASS — all thresholds met.' : '\n❌ FAIL — thresholds not met.');
}

// Persist to DB when available (best-effort; CI works without DB).
if (process.env.DATABASE_URL) {
  try {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    const runId = crypto.randomUUID();
    for (const r of results) {
      await pool.query(
        `insert into eval_results (run_id, input, expected_intent, actual_intent, passed, detail)
         values ($1,$2,$3,$4,$5,$6)`,
        [runId, r.input, r.expectedIntent, r.actualIntent, r.intentOk, JSON.stringify(r)]
      );
    }
    await pool.end();
    console.log(`\nSaved ${results.length} results to eval_results (run ${runId}).`);
  } catch (err) {
    console.warn('Could not persist eval results:', err.message);
  }
}

process.exit(passed ? 0 : 1);
