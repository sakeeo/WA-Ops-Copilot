# PDR — WA Ops Copilot

**Product Definition & Requirements Document**

| Field | Value |
| :--- | :--- |
| Nama produk | WA Ops Copilot |
| Nama repo | `wa-ops-copilot` |
| Versi | 0.1 (MVP portofolio) |
| Tanggal | 6 Desember 2026 |
| Pemilik | Muhammad Lim |
| Status | Draft — siap dibangun |

---

## 1. Ringkasan

WA Ops Copilot adalah asisten operasional berbasis WhatsApp untuk UMKM yang mengubah chat pelanggan menjadi pesanan tercatat, invoice, dan pengingat pembayaran — tanpa admin menyalin data manual.

n8n menjadi mesin orkestrasi. Produk yang dijual adalah alurnya, bukan canvas-nya.

**Satu kalimat:** "Pelanggan chat seperti biasa; pemilik usaha dapat pesanan rapi, invoice, dan laporan harian."

### Masalah
- Pesanan masuk berserakan di WhatsApp pribadi.
- Pemilik mencatat ulang ke buku/Sheets, sering salah atau lupa.
- Invoice dibuat manual, pengingat pembayaran tidak konsisten.
- Chat di luar jam kerja tidak terjawab.

### Diferensiasi portofolio
1. Bukan dump template: satu alur utuh dengan data contoh dan mode demo.
2. Ada evaluasi AI terukur, bukan klaim "akurat".
3. Ada mode demo tanpa akun Meta, sehingga pengunjung repo bisa mencoba.
4. Arsitektur siap produksi: idempotensi, human-in-the-loop, backup, CI.

---

## 2. Ruang Lingkup

### Termasuk (MVP)
- Satu bisnis per instalasi (single-tenant), kolom `business_id` disiapkan untuk multi-tenant nanti.
- Kanal: WhatsApp Cloud API resmi + simulator web untuk demo.
- Intent: tanya produk/harga, pesan, tanya jam/alamat, komplain, minta manusia, spam.
- Pesanan: ambil produk, jumlah, nama, metode (antar/ambil), alamat/waktu.
- Konfirmasi eksplisit sebelum order dibuat.
- Invoice PDF + instruksi pembayaran statis (transfer/QRIS gambar).
- Pengingat pembayaran H+1 dan H+3.
- Eskalasi ke manusia + panel persetujuan balasan.
- Laporan harian ke pemilik (WA/Telegram/email).
- Evaluasi otomatis 50 kasus.

### Tidak Termasuk (versi ini — mengikat)
- Payment gateway otomatis (Midtrans/Xendit), rekonsiliasi mutasi bank.
- Multi-cabang, multi-tenant SaaS, billing langganan.
- Aplikasi mobile, katalog dengan varian kompleks (ukuran/warna).
- Pengiriman otomatis ke kurir, manajemen stok multi-gudang.
- Suara/voice note (roadmap).

---

## 3. Pengguna & Cerita Pengguna

| Peran | Kebutuhan | Cerita |
| :--- | :--- | :--- |
| Pemilik UMKM | Tidak mau mencatat ulang | "Saat pelanggan pesan, saya ingin pesanan langsung tercatat dan invoice terkirim." |
| Staf admin | Tidak mau salah harga | "Saya ingin bot hanya menjawab dari katalog resmi dan menyerahkan kasus aneh ke saya." |
| Pelanggan | Jawaban cepat | "Saya ingin tahu harga dan bisa pesan tanpa menunggu admin bangun." |
| Pengunjung repo | Ingin mencoba tanpa setup | "Saya ingin membuka demo dan melihat alurnya dalam 2 menit." |

---

## 4. Kebutuhan Fungsional

| ID | Kebutuhan | Kriteria terima |
| :--- | :--- | :--- |
| FR-1 | Menerima pesan WA dan menghapus duplikat | Pesan dengan `wa_message_id` sama diproses sekali; retry webhook tidak membuat order ganda |
| FR-2 | Mengklasifikasi intent | 6 intent; akurasi ≥ 95% pada dataset uji |
| FR-3 | Menjawab FAQ dari data resmi | Harga/jam/alamat hanya dari tabel katalog & kebijakan; tidak pernah mengarang |
| FR-4 | Menangkap pesanan bertahap | Slot terisi semua sebelum ringkasan; pengguna bisa koreksi |
| FR-5 | Konfirmasi eksplisit | Order dibuat hanya setelah balasan "ya/benar/lanjut" |
| FR-6 | Invoice PDF | PDF berisi nomor order, item, total, instruksi bayar; terkirim < 15 detik setelah konfirmasi |
| FR-7 | Pengingat pembayaran | H+1 dan H+3, berhenti otomatis bila status `paid` |
| FR-8 | Eskalasi manusia | Trigger: komplain, refund, confidence rendah, minta manusia, > 6 giliran tanpa progres |
| FR-9 | Laporan harian | Ringkasan order, omzet, chat belum terjawab, dikirim 20:00 WITA |
| FR-10 | Panel admin | Lihat order, percakapan, antrean handoff; setujui/kirim balasan |
| FR-11 | Simulator | Halaman chat palsu memakai webhook yang sama, tanpa Meta |
| FR-12 | Evaluasi | Satu perintah menjalankan 50 kasus dan menghasilkan tabel metrik |

---

## 5. Kebutuhan Non-Fungsional

| Aspek | Target | Catatan |
| :--- | :--- | :--- |
| Latensi balasan | p95 < 10 detik | Dari webhook masuk sampai kirim |
| Ketersediaan | 99% (self-host) | Cukup untuk UMKM; bukan SLA enterprise |
| Biaya LLM | < $0,01 per percakapan | Asumsi; diukur dengan model terpilih |
| Privasi | Data pelanggan tidak keluar ke pihak ketiga selain LLM | Mode LLM lokal opsional |
| Retensi | Pesan 90 hari, order 2 tahun | Bisa dikonfigurasi |
| Keamanan | Signature webhook diverifikasi; secret di credentials | Tidak ada secret di repo |
| Observabilitas | Setiap langkah AI tercatat (input, output, biaya, latency) | Tabel `ai_runs` |

---

## 6. Arsitektur

```
WhatsApp Cloud API ──webhook──┐
                              ▼
                     ┌─────────────────┐
Simulator (web) ────▶│  n8n (orkestrasi)│──▶ LLM (OpenAI/Gemini/lokal)
                     └────────┬────────┘
                              │
              ┌───────────────┼────────────────┐
              ▼               ▼                ▼
        PostgreSQL       Gotenberg         WA Send API
     (order, chat,      (invoice PDF)     (balasan)
      katalog, log)
              ▲
              │ baca
     Next.js Admin (read-only + approve)
```

**Prinsip:**
- n8n memegang logika alur; Next.js hanya baca database dan memanggil webhook aksi.
- Semua penulisan data lewat n8n agar satu sumber kebenaran.
- LLM tidak pernah menulis langsung ke database; outputnya divalidasi skema.

---

## 7. Model Data

| Tabel | Kolom inti | Keterangan |
| :--- | :--- | :--- |
| `businesses` | id, name, timezone, wa_phone_id, address, hours | Satu baris di MVP |
| `products` | id, business_id, sku, name, price, unit, active, stock_optional | Sumber harga satu-satunya |
| `policies` | id, business_id, topic, content | Jam buka, ongkir, refund |
| `customers` | id, wa_id, name, default_address, created_at | Unik per `wa_id` |
| `conversations` | id, customer_id, state, context_json, last_message_at, handoff | State machine |
| `messages` | id, conversation_id, wa_message_id, direction, body, media_url, created_at | Idempoten via `wa_message_id` unik |
| `orders` | id, code, customer_id, status, subtotal, delivery_fee, total, method, address, scheduled_at, created_at | Status: draft/confirmed/invoiced/paid/cancelled |
| `order_items` | id, order_id, product_id, qty, unit_price, line_total | Harga disalin saat order |
| `invoices` | id, order_id, number, pdf_url, issued_at, due_at | Nomor unik |
| `ai_runs` | id, conversation_id, step, model, input_tokens, output_tokens, latency_ms, output_json, confidence | Audit + evaluasi |
| `handoffs` | id, conversation_id, reason, status, assigned_to, resolved_at | Antrean manusia |
| `eval_cases` | id, input, expected_intent, expected_json, tags | Dataset uji |

**Aturan:** total order dihitung server-side dari `order_items`, tidak pernah dari teks AI.

---

## 8. State Machine Percakapan

```
NEW → GREETING → BROWSING ⇄ FAQ
                    │
                    ▼
                ORDERING (slot filling)
                    │ semua slot lengkap
                    ▼
              AWAITING_CONFIRM ──"tidak"──▶ ORDERING
                    │ "ya"
                    ▼
                CONFIRMED → INVOICED → PAID → CLOSED
                    │
                    └──(komplain/refund/ragu)──▶ HANDOFF
```

Setiap transisi dicatat di `conversations.state`. Timeout 30 menit mengembalikan ke `BROWSING` tanpa kehilangan konteks.

---

## 9. Spesifikasi Workflow n8n

| ID | Nama | Trigger | Ringkasan |
| :--- | :--- | :--- | :--- |
| W1 | Inbound Router | Webhook `POST /webhook/wa`, `/webhook/simulator` | Verifikasi signature → dedupe → get-or-create customer/conversation → switch state → jalankan sub-workflow |
| S1 | Classify & Extract | Sub-workflow | LLM structured output: `intent`, `confidence`, `entities`, `needs_human`; confidence < 0.65 → HANDOFF |
| S2 | FAQ Answer | Sub-workflow | Ambil `policies`+`products` relevan; jawab hanya dari konteks |
| S3 | Order Capture | Sub-workflow | Slot filling satu per giliran; simpan `context_json` |
| S4 | Confirm & Create Order | Sub-workflow | Afirmasi → transaksi hitung ulang harga → buat `orders`+`order_items` |
| S5 | Invoice | Sub-workflow | HTML → Gotenberg → PDF → simpan → kirim dokumen |
| S6 | Send Reply | Sub-workflow | Satu node pengirim: teks/gambar/dokumen; retry 3x backoff |
| S7 | Handoff | Sub-workflow | Buat `handoffs` open; balas bahwa admin akan menghubungi |
| S8 | Payment Reminder | Cron 09:00 WITA | Order `invoiced` H+1/H+3 → pengingat |
| S9 | Daily Digest | Cron 20:00 WITA | Ringkasan order/omzet/belum bayar/belum terjawab/handoff open |
| W10 | Evaluation Runner | Manual | Baca `eval_cases` → jalankan S1(+S3) → metrik → `eval_results` |

---

## 10. Desain AI

| Item | Keputusan |
| :--- | :--- |
| Model | Default `gpt-4o-mini`/`gemini-flash`; adapter agar bisa diganti lewat env |
| Temperature | 0.1 ekstraksi, 0.3 balasan |
| Output | JSON schema ketat + validasi di Code node |
| Konteks | Maks 10 pesan terakhir + katalog relevan |
| Anti-halusinasi | Harga & stok hanya dari DB; produk tak dikenal → tanya ulang |
| Bahasa | Mengikuti pelanggan (ID/EN), default ID |
| Eskalasi | Confidence < 0,65 atau 2 kali gagal ekstraksi |

**Prompt inti:**
> Kamu asisten operasional {business}. Tugas: klasifikasi intent dan ekstrak data pesanan.
> Aturan: jangan mengarang produk/harga. Jika informasi tidak ada di KONTEKS, set `needs_human=true`.
> Keluarkan JSON sesuai skema. Jangan menambahkan penjelasan di luar JSON.

---

## 11. Evaluasi & Ambang Mutu

Dataset: 50 kasus (20 FAQ, 15 pesanan lengkap, 8 pesanan tak lengkap, 4 komplain, 3 spam).

| Metrik | Ambang | Cara ukur |
| :--- | :--- | :--- |
| Akurasi intent | ≥ 95% | Bandingkan `intent` vs label |
| Kelengkapan ekstraksi (field F1) | ≥ 90% | Per field |
| Harga salah | 0 | Cek total vs DB |
| Eskalasi benar | ≥ 90% | Kasus yang seharusnya handoff |
| Order ganda | 0 | Uji kirim webhook 5x |
| p95 latensi | < 10 dtk | Dari `ai_runs.latency_ms` |

CI menolak merge bila salah satu ambang gagal.

---

## 12. Deployment

**docker-compose services:** `n8n`, `postgres:16`, `gotenberg`, `caddy`, `admin` (Next.js), `simulator`.

**Env wajib:**
```
N8N_ENCRYPTION_KEY=
DB_TYPE=postgresdb
DB_POSTGRESDB_HOST=postgres
N8N_HOST=n8n.localhost
WEBHOOK_URL=
WA_PHONE_NUMBER_ID=
WA_ACCESS_TOKEN=
WA_APP_SECRET=
LLM_PROVIDER=openai
LLM_API_KEY=
LLM_MODEL=gpt-4o-mini
BUSINESS_TZ=Asia/Makassar
DEMO_MODE=true
```

**Backup:** `.n8n` + dump Postgres harian; tanpa `N8N_ENCRYPTION_KEY` credential tidak bisa dipulihkan.

**Mode demo:** `DEMO_MODE=true` memakai LLM tiruan (rekaman respons) dan pengirim yang menulis ke file.

---

## 13. Kriteria Penerimaan Akhir (Definition of Done)

- [ ] `docker compose up` berhasil di mesin bersih; demo jalan tanpa API key.
- [ ] 50 kasus evaluasi lulus ambang di Bagian 11.
- [ ] Webhook duplikat tidak membuat order ganda.
- [ ] Invoice PDF benar untuk 3 skenario (antar, ambil, diskon manual).
- [ ] Handoff muncul di panel dan bisa dibalas.
- [ ] README Inggris dengan diagram, screenshot, dan tabel hasil evaluasi.
- [ ] Tidak ada secret/PII di repo.
- [ ] Video demo ≤ 60 detik.
- [ ] Minimal 1 UMKM nyata menyatakan minat.

---

## 14. Risiko

| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| Kebijakan WhatsApp berubah (window 24 jam, harga template) | Pengingat gagal | Cek dokumen Meta saat implementasi; fallback email |
| Akun WA dibatasi karena volume | Layanan berhenti | Pakai Cloud API resmi, bukan Baileys |
| LLM salah harga | Kepercayaan hilang | Harga selalu dari DB; AI tidak pernah menghitung total |
| Data pelanggan bocor | Risiko hukum | Enkripsi, retensi 90 hari, akses panel ber-RBAC |
| Demo butuh API key | Pengunjung tidak bisa coba | Mode demo dengan respons rekaman |
| Scope melebar | Tidak selesai | Daftar "tidak termasuk" bersifat mengikat |

---

## 15. Paket Komersial (usulan, belum diuji)

| Paket | Isi | Harga indikatif |
| :--- | :--- | :--- |
| Setup | Instalasi, katalog, 1 alur, pelatihan 1 jam | Rp2,5–4 juta |
| Bulanan | Hosting, monitoring, 1 perubahan alur/bulan | Rp250–400 ribu |
| Tambahan | Integrasi pembayaran, multi-cabang | per proyek |

---

## 16. Roadmap Setelah MVP

1. Integrasi pembayaran otomatis + rekonsiliasi.
2. Multi-cabang & stok.
3. Voice note (transkripsi).
4. Multi-tenant + billing.
5. MCP server: order & laporan bisa ditanya dari Claude/ChatGPT.
