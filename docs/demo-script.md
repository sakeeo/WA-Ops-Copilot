# Demo Script (≤ 60 seconds)

A tight walkthrough for a screen recording or a live demo. Two browser tabs: **Simulator** (`http://localhost:8080`) and **Admin** (`http://localhost:3000`).

| Time | Action | Say / show |
| :--- | :--- | :--- |
| 0–5s | Open Simulator | "This is a WhatsApp-like chat. No Meta account — it uses the same webhook." |
| 5–12s | Send `Halo` | Bot greets and lists the menu. |
| 12–20s | Send `Berapa harga nasi goreng?` | Bot answers **only** from the catalog. |
| 20–32s | Send `Saya mau pesan 2 nasi goreng spesial` → `Antar saja` → `Jl. Contoh No. 1, Makassar` → `Budi` | Bot fills slots one by one, then shows a summary. |
| 32–40s | Send `ya` | Order `WI-XXXXXX` is created; invoice PDF returns. Click the invoice link. |
| 40–48s | Switch to Admin → **Pesanan** | "The order is recorded, with a server-computed total from the catalog." |
| 48–55s | Simulator: `Saya mau komplain, makanannya basi` | Handoff is created. |
| 55–60s | Admin → **Handoff**, edit reply, **Setujui & Kirim** | Reply is "sent" (demo outbox); handoff resolved. |

Optional closing shot: send the same webhook 5× and show one order (idempotency), or run `node evals/run.mjs` to show the metrics table.
