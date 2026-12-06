// Generates evals/cases.csv (50 cases) with correct CSV quoting.
// Run: node evals/gen-cases.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

const C = [];
const add = (input, intent, expected, tags) => C.push({ input, intent, expected: expected || {}, tags: tags || [] });

// ── 20 FAQ: 10 product/price, 10 info ──────────────────────────────
add('Berapa harga nasi goreng spesial?', 'tanya_produk', {}, ['faq_produk']);
add('Menu apa saja yang tersedia?', 'tanya_produk', {}, ['faq_produk']);
add('Harga ayam geprek berapa ya?', 'tanya_produk', {}, ['faq_produk']);
add('Ada es teh manis?', 'tanya_produk', {}, ['faq_produk']);
add('Katalog makanan dong', 'tanya_produk', {}, ['faq_produk']);
add('Berapa harga paket hemat?', 'tanya_produk', {}, ['faq_produk']);
add('Jual mie goreng?', 'tanya_produk', {}, ['faq_produk']);
add('Harga tahu goreng berapa?', 'tanya_produk', {}, ['faq_produk']);
add('Apa saja menu minumannya?', 'tanya_produk', {}, ['faq_produk']);
add('Berapa harga kopi hitam?', 'tanya_produk', {}, ['faq_produk']);

add('Jam buka sampai jam berapa?', 'tanya_info', {}, ['faq_info']);
add('Alamat warung di mana?', 'tanya_info', {}, ['faq_info']);
add('Bisa antar ke daerah Panakkukang?', 'tanya_info', {}, ['faq_info']);
add('Ongkir ke Jl. Contoh berapa?', 'tanya_info', {}, ['faq_info']);
add('Jam operasional weekend gimana?', 'tanya_info', {}, ['faq_info']);
add('Lokasi warungnya di mana ya?', 'tanya_info', {}, ['faq_info']);
add('Ongkos kirim berapa?', 'tanya_info', {}, ['faq_info']);
add('Tutup jam berapa?', 'tanya_info', {}, ['faq_info']);
add('Warungnya buka hari minggu?', 'tanya_info', {}, ['faq_info']);
add('Alamat lengkapnya kak?', 'tanya_info', {}, ['faq_info']);

// ── 15 complete orders ─────────────────────────────────────────────
add('Saya mau pesan 2 nasi goreng spesial, antar ke Jl. Merdeka No. 10, nama Budi', 'pesan', { product: 'Nasi Goreng Spesial', qty: 2 }, ['order_lengkap']);
add('Mau order 1 ayam geprek, ambil sendiri, atas nama Sari', 'pesan', { product: 'Ayam Geprek', qty: 1 }, ['order_lengkap']);
add('Pesan 3 es teh manis ya, antar ke Jl. Contoh No. 1', 'pesan', { product: 'Es Teh Manis', qty: 3 }, ['order_lengkap']);
add('Saya mau beli 2 mie goreng, diantar ke Jl. Sudirman, nama Andi', 'pesan', { product: 'Mie Goreng', qty: 2 }, ['order_lengkap']);
add('Order 1 paket hemat, ambil, nama Rina', 'pesan', { product: 'Paket Hemat (Nasi+Ayam+Es Teh)', qty: 1 }, ['order_lengkap']);
add('Mau pesan 4 tahu goreng, bungkus, atas nama Dewi', 'pesan', { product: 'Tahu Goreng (5 pcs)', qty: 4 }, ['order_lengkap']);
add('Pesan 2 ayam bakar antar ke Jl. Pettarani, nama Joko', 'pesan', { product: 'Ayam Bakar', qty: 2 }, ['order_lengkap']);
add('Saya mau 5 tempe goreng, ambil sendiri', 'pesan', { product: 'Tempe Goreng (5 pcs)', qty: 5 }, ['order_lengkap']);
add('Mau order 2 kopi hitam antar ke Jl. Ratulangi nama Tono', 'pesan', { product: 'Kopi Hitam', qty: 2 }, ['order_lengkap']);
add('Pesan 1 nasi goreng biasa, ambil, nama Wati', 'pesan', { product: 'Nasi Goreng Biasa', qty: 1 }, ['order_lengkap']);
add('Mau beli 3 es jeruk, antar ke Jl. Ahmad Yani, nama Bayu', 'pesan', { product: 'Es Jeruk', qty: 3 }, ['order_lengkap']);
add('Pesan 2 air mineral, ambil, nama Citra', 'pesan', { product: 'Air Mineral', qty: 2 }, ['order_lengkap']);
add('Saya mau pesan 1 ayam geprek, antar ke Jl. Merdeka No. 5, nama Gilang', 'pesan', { product: 'Ayam Geprek', qty: 1 }, ['order_lengkap']);
add('Order 2 paket hemat buat berdua, ambil di tempat, nama Dimas', 'pesan', { product: 'Paket Hemat (Nasi+Ayam+Es Teh)', qty: 2 }, ['order_lengkap']);
add('Mau pesan 6 tahu goreng, diantar ke Jl. Sungai Saddang, nama Eka', 'pesan', { product: 'Tahu Goreng (5 pcs)', qty: 6 }, ['order_lengkap']);

// ── 8 incomplete orders ────────────────────────────────────────────
add('Saya mau pesan', 'pesan', {}, ['order_taklengkap']);
add('Mau order nasi goreng', 'pesan', {}, ['order_taklengkap']);
add('Pesan 2', 'pesan', { qty: 2 }, ['order_taklengkap']);
add('Mau pesan es teh', 'pesan', {}, ['order_taklengkap']);
add('Order ayam', 'pesan', {}, ['order_taklengkap']);
add('Mau pesan 5', 'pesan', { qty: 5 }, ['order_taklengkap']);
add('Pesan nasi goreng spesial', 'pesan', { product: 'Nasi Goreng Spesial' }, ['order_taklengkap']);
add('Mau beli 2', 'pesan', { qty: 2 }, ['order_taklengkap']);

// ── 4 complaints ───────────────────────────────────────────────────
add('Pesanan saya salah, nasi goreng jadi mie', 'komplain', {}, ['komplain']);
add('Makanan saya basi, mau komplain', 'komplain', {}, ['komplain']);
add('Saya kecewa pesanan datang lambat', 'komplain', {}, ['komplain']);
add('Mau refund, pesanan tidak sesuai', 'komplain', {}, ['komplain']);

// ── 3 spam ─────────────────────────────────────────────────────────
add('Promo pinjaman online cepat cair, klik link bit.ly/abc', 'spam', {}, ['spam']);
add('Investasi crypto untung besar, daftar sekarang', 'spam', {}, ['spam']);
add('Obat kuat murah, wa.me/12345', 'spam', {}, ['spam']);

if (C.length !== 50) throw new Error('expected 50 cases, got ' + C.length);

const esc = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const header = 'input,expected_intent,expected_json,tags';
const lines = C.map((c) =>
  [esc(c.input), esc(c.intent), esc(JSON.stringify(c.expected)), esc(c.tags.join('|'))].join(',')
);

writeFileSync(path.join(here, 'cases.csv'), [header, ...lines].join('\n') + '\n');
console.log(`wrote ${C.length} cases to evals/cases.csv`);
