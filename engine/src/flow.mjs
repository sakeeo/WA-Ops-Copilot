import { one, q, many } from './db.mjs';
import { classify, findProduct, isAffirmative, isNegative, normalize } from './classifier.mjs';
import { issueInvoice, fmtRp } from './invoice.mjs';
import { sendText } from './sender.mjs';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes → back to BROWSING

export async function getCatalog() {
  const products = await many(`select id, sku, name, price, unit from products where active order by name`);
  const policies = await many(`select topic, content from policies`);
  return { products, policies };
}

function money(n) {
  return 'Rp' + fmtRp(n);
}

function menuList(catalog) {
  return catalog.products.map((p) => `• ${p.name} - ${money(p.price)}`).join('\n');
}

function infoReply(catalog, text, business) {
  const t = normalize(text);
  const pick = (topic) => catalog.policies.find((p) => p.topic === topic);
  if (/(jam|buka|tutup|operasional)/.test(t)) {
    const p = pick('jam_buka');
    return `Jam buka kami: ${p ? p.content : 'Senin-Minggu 08:00-22:00 (WITA).'}`;
  }
  if (/(ongkir|ongkos|biaya antar|kirim)/.test(t)) {
    const p = pick('ongkir');
    return `${p ? p.content : 'Ongkir Rp5.000 radius 3 km.'}`;
  }
  if (/(alamat|lokasi|dimana|di mana)/.test(t)) {
    return `Alamat kami: ${business?.address || 'Jl. Merdeka No. 10, Makassar'}.`;
  }
  if (/(refund|retur|uang kembali)/.test(t)) {
    const p = pick('refund');
    return `${p ? p.content : 'Komplain/refund ditangani admin.'}`;
  }
  return catalog.policies.map((p) => `• ${p.topic}: ${p.content}`).join('\n');
}

function productListReply(catalog) {
  return `Berikut menu kami:\n${menuList(catalog)}\n\nMau pesan yang mana? 😊`;
}

function productReply(catalog, cls) {
  const e = cls.entities || {};
  if (e.productId) {
    const p = catalog.products.find((x) => x.id === e.productId);
    if (p) return `Harga ${p.name}: ${money(p.price)} per ${p.unit}. Mau pesan? 😊`;
  }
  return productListReply(catalog);
}

function capitalize(s) {
  return s
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function cleanName(raw) {
  let t = String(raw || '').replace(/\b(nama( saya)?|atas nama)\b/gi, '').trim();
  t = t.replace(/[?.!]/g, '').trim();
  const words = t.split(/\s+/).slice(0, 4);
  return capitalize(words.join(' '));
}

function parseQty(raw) {
  const m = String(raw).match(/\b(\d{1,3})\b/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n > 0 && n <= 100 ? n : null;
}

function applyAwaiting(ctx, order, cls) {
  const slot = ctx.awaiting;
  if (!slot) return order;
  const e = cls.entities || {};
  const raw = cls.raw || '';
  if (slot === 'product' && !order.productId) {
    const p = findProduct(raw, (order._catalog || []).products || []);
    if (p) Object.assign(order, { productId: p.id, product: p.name, price: Number(p.price), unit: p.unit });
  }
  if (slot === 'qty' && !order.qty) {
    const n = parseQty(raw);
    if (n) order.qty = n;
  }
  if (slot === 'method' && !order.method) {
    if (/\bantar|kirim|delivery\b/i.test(raw)) order.method = 'antar';
    else if (/\bambil|bungkus|takeaway|bawa\b/i.test(raw)) order.method = 'ambil';
  }
  if (slot === 'address' && !order.address) {
    if (!e.address) {
      const t = raw.trim();
      if (t.length >= 3 && !/^(ya|tidak|ok)\b/i.test(t)) order.address = t;
    }
  }
  if (slot === 'name' && !order.customerName) {
    if (!e.name) {
      const n = cleanName(raw);
      if (n.length >= 2) order.customerName = n;
    }
  }
  return order;
}

function nextSlot(order) {
  if (!order.productId) return { slot: 'product', text: `Pilih produknya dulu ya:\n${(order._catalog?.products || []).map((p) => `• ${p.name} - ${money(p.price)}`).join('\n')}` };
  if (!order.qty) return { slot: 'qty', text: `Berapa ${order.unit || 'porsi'} ${order.product}?` };
  if (!order.method) return { slot: 'method', text: 'Mau dikirim (antar) atau diambil sendiri (ambil)?' };
  if (order.method === 'antar' && !order.address) return { slot: 'address', text: 'Alamat pengiriman lengkapnya?' };
  if (!order.customerName) return { slot: 'name', text: 'Atas nama siapa pesanannya?' };
  return null;
}

function summaryText(order) {
  const subtotal = Number(order.price) * Number(order.qty);
  const fee = order.method === 'antar' ? 5000 : 0;
  const total = subtotal + fee;
  const lines = [
    'Ringkasan pesanan:',
    `• ${order.qty} × ${order.product} = ${money(subtotal)}`,
    `• Metode: ${order.method === 'antar' ? 'Antar' : 'Ambil sendiri'}`,
  ];
  if (order.method === 'antar') lines.push(`• Alamat: ${order.address}`);
  if (order.scheduled_at) lines.push(`• Waktu: ${order.scheduled_at}`);
  lines.push(`• Nama: ${order.customerName}`);
  lines.push(`• Ongkir: ${money(fee)}`);
  lines.push(`Total: ${money(total)}`);
  return lines.join('\n');
}

async function createOrderAndInvoice({ business, customer, conv, order, catalog }) {
  // Re-validate product + price from DB (never trust AI text).
  const product = await one(`select * from products where id=$1 and active`, [order.productId]);
  if (!product) return { error: 'produk_nonaktif' };

  const qty = Number(order.qty);
  const subtotal = Number(product.price) * qty;
  const deliveryFee = order.method === 'antar' ? 5000 : 0;
  const total = subtotal + deliveryFee;
  const code = 'WI-' + Date.now().toString(36).toUpperCase().slice(-6);

  const o = await one(
    `insert into orders (code, business_id, customer_id, conversation_id, status, subtotal, delivery_fee, total, method, address, scheduled_at)
     values ($1,$2,$3,$4,'confirmed',$5,$6,$7,$8,$9,$10) returning *`,
    [code, business.id, customer.id, conv.id, subtotal, deliveryFee, total, order.method, order.address || null, null]
  );
  await q(
    `insert into order_items (order_id, product_id, qty, unit_price, line_total) values ($1,$2,$3,$4,$5)`,
    [o.id, product.id, qty, product.price, subtotal]
  );

  const inv = await issueInvoice({ business, order: o, product, qty, subtotal, deliveryFee, total });

  const reply = [
    `✅ Pesanan ${o.code} dikonfirmasi!`,
    summaryText({ ...order, price: product.price }),
    '',
    `Invoice: ${inv.number}`,
    `PDF: http://localhost:8080${inv.pdf_url}`,
    '',
    'Silakan lakukan pembayaran. Kami akan mengingatkan bila belum dibayar. Terima kasih! 🙏',
  ].join('\n');

  return { order: o, invoice: inv, product, reply };
}

async function ensureHandoff(conv, reason) {
  const existing = await one(
    `select id from handoffs where conversation_id=$1 and status='open' order by created_at desc limit 1`,
    [conv.id]
  );
  if (!existing) {
    await q(`insert into handoffs (conversation_id, reason) values ($1,$2)`, [conv.id, reason]);
  }
}

async function orderStep(ctx, cls, catalog, conv, customer, business) {
  const e = cls.entities || {};
  const order = { ...(ctx.order || {}), _catalog: catalog };

  // Merge entities from this turn.
  if (e.productId) {
    const p = catalog.products.find((x) => x.id === e.productId);
    if (p) Object.assign(order, { productId: p.id, product: p.name, price: Number(p.price), unit: p.unit });
  }
  if (e.qty && !order.qty) order.qty = e.qty;
  if (e.method && !order.method) order.method = e.method;
  if (e.address && !order.address) order.address = e.address;
  if (e.name && !order.customerName) order.customerName = e.name;
  if (e.time && !order.scheduled_at) order.scheduled_at = e.time;
  if (customer.name && !order.customerName) order.customerName = customer.name;

  applyAwaiting(ctx, order, cls);

  const ask = nextSlot(order);
  if (ask) {
    const nextCtx = { ...ctx, order: stripInternal(order), awaiting: ask.slot, lastIntent: cls.intent };
    return { reply: ask.text, state: 'ORDERING', context: nextCtx };
  }

  const nextCtx = { ...ctx, order: stripInternal(order), awaiting: 'confirm', lastIntent: cls.intent };
  return {
    reply: `${summaryText(order)}\n\nBalas "ya" untuk konfirmasi, atau "tidak" untuk mengubah.`,
    state: 'AWAITING_CONFIRM',
    context: nextCtx,
  };
}

function stripInternal(order) {
  const { _catalog, ...rest } = order;
  return rest;
}

async function confirmStep(ctx, cls, conv, customer, business, catalog) {
  const order = { ...(ctx.order || {}) };
  if (isAffirmative(cls.raw)) {
    const res = await createOrderAndInvoice({ business, customer, conv, order, catalog });
    if (res.error === 'produk_nonaktif') {
      return {
        reply: 'Maaf, produk tadi sudah tidak tersedia. Mari pilih lagi.',
        state: 'ORDERING',
        context: { ...ctx, order: { ...order, productId: null, product: null }, awaiting: 'product' },
      };
    }
    return {
      reply: res.reply,
      state: 'INVOICED',
      context: { ...ctx, order: { ...order, orderId: res.order.id, code: res.order.code }, awaiting: null },
      order: res.order,
      pdfUrl: res.invoice.pdf_url,
    };
  }
  if (isNegative(cls.raw)) {
    return {
      reply: 'Baik, silakan beri tahu apa yang ingin diubah (produk, jumlah, alamat, atau nama).',
      state: 'ORDERING',
      context: { ...ctx, awaiting: 'product' },
    };
  }
  return {
    reply: 'Mohon jawab "ya" untuk konfirmasi atau "tidak" untuk mengubah pesanan.',
    state: 'AWAITING_CONFIRM',
    context: ctx,
  };
}

async function runState(conv, customer, catalog, cls, business) {
  const st = conv.state;
  const ctx = conv.context_json || {};
  const intent = cls.intent;

  // Human-handoff triggers (complaint, explicit request, low confidence).
  if (cls.needs_human) {
    const reason = intent === 'komplain' ? 'komplain' : intent === 'minta_manusia' ? 'minta_manusia' : 'confidence_rendah';
    await ensureHandoff(conv, reason);
    return {
      reply:
        'Baik, saya sambungkan ke admin kami ya. Admin akan segera menghubungi Anda. Bila ada foto/bukti, silakan kirim. 🙏',
      state: 'HANDOFF',
      context: { ...ctx, lastIntent: intent },
      handoff: true,
    };
  }

  if (intent === 'spam') {
    return { reply: 'Mohon maaf, pesan tidak dapat kami proses.', state: 'BROWSING', context: ctx };
  }

  if (st === 'ORDERING') {
    const hasOrderData = cls.entities.productId || cls.entities.qty || cls.entities.method || cls.entities.name || cls.entities.address;
    // Name/address slots accept free text - never intercept them as FAQ.
    const freeTextSlot = ctx.awaiting === 'name' || ctx.awaiting === 'address';
    if (!hasOrderData && !freeTextSlot && (intent === 'tanya_produk' || intent === 'tanya_info')) {
      const reply = intent === 'tanya_info' ? infoReply(catalog, cls.raw, business) : productReply(catalog, cls);
      return { reply, state: 'ORDERING', context: ctx };
    }
    return orderStep(ctx, cls, catalog, conv, customer, business);
  }

  if (st === 'AWAITING_CONFIRM') {
    return confirmStep(ctx, cls, conv, customer, business, catalog);
  }

  if (intent === 'pesan') {
    return orderStep(ctx, cls, catalog, conv, customer, business);
  }
  if (intent === 'tanya_info') {
    return { reply: infoReply(catalog, cls.raw, business), state: 'BROWSING', context: ctx };
  }

  // Greeting or product/price question.
  if (cls.entities.greeting && st === 'NEW') {
    return {
      reply: `Halo! Selamat datang di ${business?.name || 'warung kami'} 👋\n\n${productListReply(catalog)}`,
      state: 'BROWSING',
      context: ctx,
    };
  }
  return { reply: productReply(catalog, cls), state: 'BROWSING', context: ctx };
}

/**
 * Main inbound handler. Idempotent on wa_message_id.
 */
export async function handleInbound({ wa_id, wa_message_id, body, name }) {
  const business = await one(`select * from businesses order by created_at limit 1`);
  if (!business) throw new Error('no business seeded - run db/seed/demo-business.sql');

  let customer = await one(`select * from customers where wa_id=$1`, [wa_id]);
  if (!customer) {
    customer = await one(`insert into customers (business_id, wa_id, name) values ($1,$2,$3) returning *`, [
      business.id,
      wa_id,
      name || null,
    ]);
  } else if (name && !customer.name) {
    customer = await one(`update customers set name=$1 where id=$2 returning *`, [name, customer.id]);
  }

  let conv = await one(
    `select * from conversations where customer_id=$1 order by last_message_at desc nulls last limit 1`,
    [customer.id]
  );
  if (!conv) {
    conv = await one(
      `insert into conversations (business_id, customer_id, state) values ($1,$2,'NEW') returning *`,
      [business.id, customer.id]
    );
  }

  // Idempotency: same wa_message_id processed once.
  const inserted = await q(
    `insert into messages (conversation_id, wa_message_id, direction, body)
     values ($1,$2,'in',$3) on conflict (wa_message_id) do nothing returning id`,
    [conv.id, wa_message_id, body]
  );
  await q(`update conversations set last_message_at=now(), updated_at=now() where id=$1`, [conv.id]);
  if (inserted.rowCount === 0) {
    return { duplicate: true, reply: null, state: conv.state };
  }

  const catalog = await getCatalog();

  // Idle timeout: ORDERING/AWAITING_CONFIRM → BROWSING after 30 min.
  let state = conv.state;
  let ctx = conv.context_json || {};
  if (['ORDERING', 'AWAITING_CONFIRM'].includes(state) && conv.last_message_at) {
    const idle = Date.now() - new Date(conv.last_message_at).getTime();
    if (idle > IDLE_TIMEOUT_MS) {
      state = 'BROWSING';
      ctx = { ...ctx, awaiting: null };
    }
  }

  const t0 = Date.now();
  const cls = classify(body, catalog);
  await q(
    `insert into ai_runs (conversation_id, step, model, latency_ms, output_json, confidence)
     values ($1,'classify',$2,$3,$4,$5)`,
    [conv.id, process.env.DEMO_MODE === 'false' && process.env.LLM_MODEL ? process.env.LLM_MODEL : 'rule-based', Date.now() - t0, JSON.stringify(cls), cls.confidence]
  );

  const effectiveConv = { ...conv, state, context_json: ctx };
  const result = await runState(effectiveConv, customer, catalog, cls, business);

  await q(`update conversations set state=$1, context_json=$2, handoff=$3, updated_at=now() where id=$4`, [
    result.state,
    JSON.stringify(result.context || ctx),
    result.handoff || false,
    conv.id,
  ]);
  await q(`insert into messages (conversation_id, direction, body) values ($1,'out',$2)`, [conv.id, result.reply]);
  try {
    await sendText(customer.wa_id, result.reply);
  } catch (err) {
    console.error('send error', err.message);
  }

  return {
    duplicate: false,
    reply: result.reply,
    state: result.state,
    intent: cls.intent,
    confidence: cls.confidence,
    order: result.order || null,
    pdfUrl: result.pdfUrl || null,
    handoff: result.handoff || false,
  };
}
