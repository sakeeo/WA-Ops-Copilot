# Rencana Pengerjaan — WA Ops Copilot

Rencana ini memecah [PDR](./PDR.md) menjadi **6 fase** (selaras milestone M0–M6) dan task-task kecil yang bisa dieksekusi bertahap. Setiap task punya output nyata dan kriteria selesai.

> **Status implementasi (6 Des 2026): semua fase selesai untuk MVP.** Catatan penyimpangan: alur percakapan diimplementasikan di **engine Node** (`engine/`) yang teruji, sedangkan **n8n** menjadi orkestrasi kanal & penjadwalan (4 workflow: inbound, reminder, digest, approve). Pemetaan lengkap ke spesifikasi W1/S1–S9 ada di [architecture.md](./architecture.md#workflow-mapping-spec--repo). Detail verifikasi ada di akhir dokumen ini.

---

## Ringkasan Milestone

| Fase | Milestone | Hari | Tujuan |
| :--- | :--- | :--- | :--- |
| 0 | M0 — Fondasi | 1 | Skema DB + seed 1 warung fiktif |
| 1 | M1 — Jalur masuk | 2 | W1 + simulator; pesan tersimpan, dedupe terbukti |
| 2 | M2 — Klasifikasi & FAQ | 3 | S1 + S2; 10 kasus FAQ benar |
| 3 | M3 — Pesanan | 4 | S3 + S4; order dibuat setelah konfirmasi |
| 4 | M4 — Invoice & handoff | 5 | S5 + S7; PDF terkirim, handoff tampil di panel |
| 5 | M5 — Repo & demo | 6 | README, compose, CI, evaluasi lolos |
| 6 | M6 — Uji pasar | 7 | 3 UMKM; keputusan lanjut/ganti |

---

## Fase 0 — Fondasi: Spesifikasi, Data & Repo
**Target: M0 (Hari 1)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 0.1 | Inisialisasi repo | Buat struktur `wa-ops-copilot/`, `README.md` awal, `.gitignore`, `.env.example` | `tree` sesuai struktur; tidak ada secret ter-commit |
| 0.2 | Desain skema DB | `db/migrations/` untuk 13 tabel (Bagian 7 PDR) | Migrasi jalan di Postgres 16; `wa_message_id` UNIQUE |
| 0.3 | Seed bisnis fiktif | `db/seed/demo-business.sql`: 1 warung, 12 produk, 3 kebijakan, 1 customer contoh | Seed idempoten |
| 0.4 | Docker Compose dasar | `docker-compose.yml` minimal: `postgres:16`, `n8n`, `gotenberg`, `caddy` | `docker compose up` → DB + n8n sehat |

**Output fase:** skema DB bermigrasi, seed terisi, repo + compose siap.

---

## Fase 1 — Jalur Masuk & Dedupe (W1 + Simulator)
**Target: M1 (Hari 2)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 1.1 | Webhook verifikasi | `01-inbound-router.json`: verifikasi `X-Hub-Signature-256` (HMAC SHA-256 + `timingSafeEqual`) | Reject bila signature salah |
| 1.2 | Dedupe idempoten | `INSERT ... ON CONFLICT (wa_message_id) DO NOTHING`; lanjut hanya jika baris baru | Kirim webhook 5x → hanya 1 pesan (FR-1) |
| 1.3 | Ambil/buat customer & conversation | get-or-create `customers` per `wa_id`, `conversations` aktif | `conversations.state` = `NEW` |
| 1.4 | Simulator web | `simulator/` halaman chat POST ke `/webhook/simulator` (tanpa Meta) | Pesan tersimpan di DB (FR-11) |
| 1.5 | Test dedupe otomatis | Kasus "kirim 5x" di `tests/` | Test hijau |

**Output fase:** W1 + simulator berjalan; pesan tersimpan; dedupe terbukti.

---

## Fase 2 — Klasifikasi Intent & FAQ (S1 + S2)
**Target: M2 (Hari 3)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 2.1 | Workflow classify-extract | `02-classify-extract.json`: LLM structured output → `intent`, `confidence`, `entities`, `needs_human` | JSON sesuai skema ketat (FR-2) |
| 2.2 | Validasi confidence & guardrail | Confidence `<0.65` → HANDOFF; produk divalidasi ke `products`; tak dikenal → tanya ulang | Tidak menebak produk/harga |
| 2.3 | FAQ answer | `03-faq.json`: ambil `policies`+`products`, prompt "jawab hanya dari KONTEKS" | 10 kasus FAQ benar (FR-3) |
| 2.4 | Adapter LLM | Env `LLM_PROVIDER`/`LLM_MODEL`; temperature 0.1/0.3 | Ganti model via env |
| 2.5 | Logging AI | Tulis ke `ai_runs` (input, output, token, latency, confidence) | Baris `ai_runs` terisi |

**Output fase:** intent + FAQ bekerja; 10 kasus FAQ lolos.

---

## Fase 3 — Pesanan & Konfirmasi (S3 + S4)
**Target: M3 (Hari 4)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 3.1 | Slot filling | `04-order-capture.json`: produk → jumlah → metode → alamat/waktu → nama; simpan `context_json` | Satu slot/giliran; bisa koreksi (FR-4) |
| 3.2 | Ringkasan & konfirmasi | Slot lengkap → ringkasan + minta konfirmasi eksplisit | Order belum dibuat sebelum afirmasi (FR-5) |
| 3.3 | Confirm & create order | `05-confirm.json`: hitung ulang dari `products`, buat `orders`+`order_items`, generate `code` | Total server-side; produk nonaktif → kembali ORDERING |
| 3.4 | State machine | Transisi tercatat; timeout 30 mnt → `BROWSING` | State sesuai Bagian 8 |
| 3.5 | Test order | Lengkap + tak lengkap + koreksi | Tidak ada order ganda |

**Output fase:** order dibuat setelah konfirmasi; harga selalu dari DB.

---

## Fase 4 — Invoice PDF & Handoff (S5 + S7 + Panel)
**Target: M4 (Hari 5)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 4.1 | Render invoice | `06-invoice.json`: HTML → Gotenberg → PDF; simpan `./data/invoices/` | PDF benar 3 skenario (FR-6) |
| 4.2 | Kirim invoice | `07-send-reply.json`: teks/gambar/dokumen; < 15 dtk | Retry 3x backoff |
| 4.3 | Handoff | `08-handoff.json`: buat `handoffs` open (komplain/refund/ragu/`needs_human`/`>6 giliran`) | Escalation benar (FR-8) |
| 4.4 | Panel admin | Next.js `admin/`: order, percakapan, antrean handoff; setujui → `/webhook/approve` | Handoff tampil & bisa dibalas (FR-10) |

**Output fase:** invoice terkirim; handoff muncul di panel & bisa disetujui.

---

## Fase 5 — Reminder, Digest, Evaluasi & CI
**Target: M5 (Hari 6)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 5.1 | Payment reminder | `09-reminder.json` cron 09:00 WITA; H+1 & H+3; berhenti bila `paid` | Berhenti otomatis (FR-7) |
| 5.2 | Daily digest | `10-digest.json` cron 20:00 WITA | Laporan terkirim (FR-9) |
| 5.3 | Dataset evaluasi | `evals/cases.csv` 50 kasus | Sesuai distribusi |
| 5.4 | Evaluation runner | `evals/run.mjs` + `11-eval-runner.json`; hitung metrik, `eval_results`, exit non-zero bila gagal | 1 perintah → tabel metrik (FR-12) |
| 5.5 | CI gate | `.github/workflows/ci.yml` tolak merge bila ambang gagal | CI menolak merge |
| 5.6 | Mode demo | `DEMO_MODE=true`: LLM tiruan + pengirim tulis file | Demo tanpa API key |
| 5.7 | Dokumentasi | `docs/*`, README Inggris + diagram + screenshot + tabel hasil | Tanpa secret/PII |

**Output fase:** evaluasi lolos ambang; demo & CI siap.

---

## Fase 6 — Uji Pasar & Keputusan
**Target: M6 (Hari 7)**

| # | Task | Detail / Output | Kriteria selesai |
|---|------|-----------------|------------------|
| 6.1 | Video demo | ≤ 60 detik: chat → order → invoice → laporan | Video ≤ 60 detik |
| 6.2 | Uji 3 UMKM | Pasang di 3 usaha, kumpulkan feedback | Minimal 1 UMKM minat |
| 6.3 | Keputusan lanjut/ganti | Review metrik + feedback | Keputusan terdokumentasi |

---

## Urutan & Ketergantungan

```
Fase 0 ──▶ Fase 1 ──▶ Fase 2 ──▶ Fase 3 ──▶ Fase 4 ──▶ Fase 5 ──▶ Fase 6
(Fondasi)   (Masuk)   (Paham)    (Pesan)   (Invoice)  (Evaluasi) (Uji)
```

- **Wajib berurutan:** 0 → 1 → 2 → 3 → 4 (setiap fase butuh DB/alur sebelumnya).
- **Bisa paralel:** dalam Fase 5, task 5.1/5.2 (cron) dan 5.3/5.4 (evaluasi) bisa dikerjakan bersamaan; 5.6/5.7 menyusul setelahnya.
- **Gerbang mutu:** tiap fase punya "kriteria selesai" yang harus hijau sebelum lanjut.

---

## Struktur Repo (aktual)

```
wa-ops-copilot/
├─ README.md
├─ docker-compose.yml
├─ Caddyfile
├─ .env.example
├─ docs/
│  ├─ PDR.md
│  ├─ PLAN.md
│  ├─ architecture.md
│  ├─ demo-script.md
│  ├─ evaluation.md
│  └─ screenshots/          # simulator + admin (PNG)
├─ workflows/               # n8n (fixed IDs, auto-import + publish)
│  ├─ 01-inbound-router.json
│  ├─ 02-payment-reminder.json
│  ├─ 03-daily-digest.json
│  └─ 04-approve-handoff.json
├─ scripts/n8n-entry.sh     # import + publish on boot
├─ engine/                  # flow core (state machine + data access)
│  └─ src/{index,flow,classifier,invoice,sender,jobs,db}.mjs
├─ db/
│  ├─ migrations/
│  └─ seed/demo-business.sql
├─ admin/                   # Next.js 14 admin
├─ simulator/               # static chat demo
├─ evals/
│  ├─ cases.csv (+ gen-cases.mjs, catalog.json)
│  └─ run.mjs
├─ tests/                   # classifier + idempotency
└─ .github/workflows/ci.yml
```

---

## Status Verifikasi MVP

| Kriteria (DoD) | Status | Bukti |
| :--- | :--- | :--- |
| `docker compose up` berhasil; demo tanpa API key | ✅ | 6 container healthy; engine `DEMO_MODE` |
| 50 kasus evaluasi lulus ambang | ✅ | `node evals/run.mjs` → 100% intent, 100% extraction, PASS |
| Webhook duplikat tidak membuat order ganda | ✅ | dedupe: 3 kiriman → 1 pesan; `tests/dedupe.test.mjs` lulus |
| Invoice PDF benar (antar/ambil) | ✅ | Gotenberg → PDF 1 halaman, tersaji di `/files/...` |
| Handoff muncul & bisa dibalas | ✅ | komplain → handoff open → approve via `/webhook/approve` → resolved |
| README Inggris + diagram + screenshot + tabel evaluasi | ✅ | `README.md`, `docs/screenshots/*.png` |
| Tidak ada secret/PII | ✅ | `.env` di-gitignore; tidak ada kredensial nyata |
| Video demo ≤ 60 detik | ⏳ | naskah siap di `docs/demo-script.md` (perlu rekam) |
| Minimal 1 UMKM nyata minat | ⏳ | di luar cakupan repo |

Catatan: penggabungan workflow (dari 11 file di rencana awal menjadi 1 engine + 4 workflow orkestrasi) didokumentasikan agar logika tetap teruji dan demo berjalan headless tanpa kredensial n8n.
