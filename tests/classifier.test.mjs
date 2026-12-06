import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, isAffirmative, isNegative, findProduct } from '../engine/src/classifier.mjs';
import catalog from '../evals/catalog.json' with { type: 'json' };

test('classifies product question', () => {
  assert.equal(classify('Berapa harga nasi goreng?', catalog).intent, 'tanya_produk');
});

test('classifies info question', () => {
  assert.equal(classify('Jam buka sampai jam berapa?', catalog).intent, 'tanya_info');
});

test('classifies order with product + qty', () => {
  const r = classify('Saya mau pesan 2 nasi goreng spesial', catalog);
  assert.equal(r.intent, 'pesan');
  assert.equal(r.entities.qty, 2);
  assert.equal(r.entities.product, 'Nasi Goreng Spesial');
});

test('complaint triggers human handoff', () => {
  const r = classify('Makanan saya basi, mau komplain', catalog);
  assert.equal(r.intent, 'komplain');
  assert.equal(r.needs_human, true);
});

test('spam is filtered', () => {
  assert.equal(classify('Promo pinjaman online klik link bit.ly/x', catalog).intent, 'spam');
});

test('affirmation / negation detection', () => {
  assert.equal(isAffirmative('ya'), true);
  assert.equal(isAffirmative('ok lanjut'), true);
  assert.equal(isNegative('tidak'), true);
  assert.equal(isNegative('batal'), true);
  assert.equal(isAffirmative('tidak'), false);
});

test('unknown product is not invented', () => {
  assert.equal(findProduct('sate kambing', catalog.products), null);
});
