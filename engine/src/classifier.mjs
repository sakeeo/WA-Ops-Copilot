// Rule-based classifier + entity extractor (pure, no DB).
// DEMO_MODE uses this baseline; production can swap in an LLM adapter.
// Shared by the engine and the evaluation runner.

export const INTENTS = [
  'tanya_produk',   // menu / harga
  'tanya_info',     // jam buka / alamat / ongkir
  'pesan',          // order
  'komplain',
  'minta_manusia',
  'spam',
];

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const RE = {
  human: /\b(admin|manusia|cs|operator|telpon|telepon|hubungi|orang|staf|staff)\b/,
  complain: /\b(komplain|keluhan|rusak|basi|basi|salah|kecewa|lambat|lama|refund|retur|uang kembali|dibayar)\b/,
  spam: /\b(promo|investasi|slot|judi|pinjaman|kredit|klik link|klik|http|www|wa\.me|bit\.ly|obat|gadai|crypto|bitcoin)\b/,
  info: /\b(jam|buka|tutup|alamat|lokasi|dimana|di mana|ongkir|ongkos|antar ke mana|bisa antar)\b/,
  product: /\b(harga|menu|berapa|produk|jual|ada apa|daftar|katalog)\b/,
  orderVerb: /\b(pesan|order|beli|mau|minta|tambah|porsi|bungkus|takeaway|bawa pulang|diantar|delivery)\b/,
  affirm: /^(ya|iya|y|yes|benar|betul|lanjut|ok|oke|okey|boleh|setuju|pesan|gas|siap)\b/i,
  negate: /^(tidak|nggak|gak|ga|no|batal|salah|ubah|koreksi|jangan|nanti)\b/i,
  greet: /^(halo|hai|hi|hello|helo|selamat|assalam|salam|pagi|siang|sore|malam|permisi|min)\b/i,
};

export function isAffirmative(text) {
  return RE.affirm.test(normalize(text));
}
export function isNegative(text) {
  return RE.negate.test(normalize(text));
}

function productAliases(products) {
  const out = [];
  for (const p of products || []) {
    const name = normalize(p.name);
    out.push({ id: p.id, name: p.name, alias: name });
    // strip parenthetical, e.g. "tahu goreng (5 pcs)" -> "tahu goreng"
    const base = name.replace(/\([^)]*\)/g, '').trim();
    if (base && base !== name) out.push({ id: p.id, name: p.name, alias: base });
    // short form: drop leading "nasi"/"es"
    for (const w of base.split(' ')) {
      if (w.length >= 4 && !['nasi', 'goreng', 'paket', 'hemat', 'manis'].includes(w)) {
        out.push({ id: p.id, name: p.name, alias: w });
      }
    }
  }
  // longest alias first so "nasi goreng spesial" beats "goreng"
  out.sort((a, b) => b.alias.length - a.alias.length);
  return out;
}

export function findProduct(text, products) {
  const t = normalize(text);
  const aliases = productAliases(products);
  for (const a of aliases) {
    const re = new RegExp('\\b' + a.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    if (re.test(t)) {
      const p = products.find((x) => x.id === a.id);
      if (p) return p;
    }
  }
  return null;
}

function extractQty(text) {
  const t = normalize(text);
  const m = t.match(/\b(\d{1,3})\s*(porsi|gelas|botol|paket|biji|pcs|buah|bks)?\b/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  if (n <= 0 || n > 100) return null;
  return n;
}

function extractMethod(text) {
  const t = normalize(text);
  if (/\b(antar|diantar|delivery|kirim|dikirim)\b/.test(t)) return 'antar';
  if (/\b(ambil|takeaway|bungkus|bawa pulang|self)\b/.test(t)) return 'ambil';
  return null;
}

function extractAddress(text) {
  const t = normalize(text);
  const m = t.match(/(?:alamat(?:nya)?|antar ke|kirim ke|dikirim ke|diantar ke)\s*[:\-]?\s*(.{3,120})/i);
  return m ? m[1].trim() : null;
}

function extractName(text) {
  const t = normalize(text);
  const m = t.match(/(?:nama(?: saya)?|atas nama)\s*[:\-]?\s*([a-z][a-z .]{1,40})/i);
  return m ? m[1].trim() : null;
}

function extractTime(text) {
  const t = normalize(text);
  const m = t.match(/\b(?:jam|pukul|besok|nanti|sekarang|siang|malam|pagi)\s*[:\-]?\s*([\w.: ]{0,25})/i);
  return m ? (m[0] || '').trim() : null;
}

export function extractEntities(text, products) {
  const product = findProduct(text, products);
  return {
    product: product ? product.name : null,
    productId: product ? product.id : null,
    qty: extractQty(text),
    method: extractMethod(text),
    address: extractAddress(text),
    name: extractName(text),
    time: extractTime(text),
  };
}

/**
 * Classify a message.
 * @returns {{intent:string, confidence:number, entities:object, needs_human:boolean, raw:string}}
 */
export function classify(text, catalog = {}) {
  const products = catalog.products || [];
  const t = normalize(text);
  const entities = extractEntities(text, products);

  let intent = 'tanya_produk';
  let confidence = 0.72;
  const greeting = RE.greet.test(t);

  const hasProduct = Boolean(entities.productId);
  const hasQty = entities.qty !== null;
  const orderSignal = RE.orderVerb.test(t) || hasProduct && hasQty;

  if (RE.human.test(t)) {
    intent = 'minta_manusia';
    confidence = 0.95;
  } else if (RE.complain.test(t)) {
    intent = 'komplain';
    confidence = 0.9;
  } else if (RE.spam.test(t)) {
    intent = 'spam';
    confidence = 0.9;
  } else if (orderSignal) {
    intent = 'pesan';
    confidence = hasProduct ? 0.93 : 0.8;
  } else if (RE.info.test(t)) {
    intent = 'tanya_info';
    confidence = 0.9;
  } else if (RE.product.test(t) || hasProduct) {
    intent = 'tanya_produk';
    confidence = 0.9;
  }

  // Unknown product mentioned with an order verb → still 'pesan', engine asks to re-pick.
  const needs_human = intent === 'komplain' || intent === 'minta_manusia' || confidence < 0.65;

  return { intent, confidence, entities: { ...entities, greeting }, needs_human, raw: text };
}
