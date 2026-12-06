-- demo-business.sql - idempotent seed: 1 warung, 12 produk, 3 kebijakan, 1 customer
begin;

insert into businesses (id, name, timezone, wa_phone_id, address, hours)
values (
  '00000000-0000-0000-0000-000000000001',
  'Warung Bu Sari',
  'Asia/Makassar',
  'demo-phone-id',
  'Jl. Merdeka No. 10, Makassar',
  '{"mon-fri":"08:00-21:00","sat-sun":"09:00-22:00"}'::jsonb
)
on conflict (id) do nothing;

insert into products (id, business_id, sku, name, price, unit) values
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000001', 'NG-SP', 'Nasi Goreng Spesial',        25000, 'porsi'),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000001', 'NG-BI', 'Nasi Goreng Biasa',          18000, 'porsi'),
  ('00000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-000000000001', 'MI-GR', 'Mie Goreng',                 20000, 'porsi'),
  ('00000000-0000-0000-0000-000000000104', '00000000-0000-0000-0000-000000000001', 'AY-GP', 'Ayam Geprek',                22000, 'porsi'),
  ('00000000-0000-0000-0000-000000000105', '00000000-0000-0000-0000-000000000001', 'AY-BK', 'Ayam Bakar',                 28000, 'porsi'),
  ('00000000-0000-0000-0000-000000000106', '00000000-0000-0000-0000-000000000001', 'ES-TH', 'Es Teh Manis',                5000, 'gelas'),
  ('00000000-0000-0000-0000-000000000107', '00000000-0000-0000-0000-000000000001', 'ES-JR', 'Es Jeruk',                    7000, 'gelas'),
  ('00000000-0000-0000-0000-000000000108', '00000000-0000-0000-0000-000000000001', 'KP-HT', 'Kopi Hitam',                  6000, 'gelas'),
  ('00000000-0000-0000-0000-000000000109', '00000000-0000-0000-0000-000000000001', 'AI-MN', 'Air Mineral',                 4000, 'botol'),
  ('00000000-0000-0000-0000-000000000110', '00000000-0000-0000-0000-000000000001', 'TH-GR', 'Tahu Goreng (5 pcs)',        10000, 'porsi'),
  ('00000000-0000-0000-0000-000000000111', '00000000-0000-0000-0000-000000000001', 'TM-GR', 'Tempe Goreng (5 pcs)',        8000, 'porsi'),
  ('00000000-0000-0000-0000-000000000112', '00000000-0000-0000-0000-000000000001', 'PK-HT', 'Paket Hemat (Nasi+Ayam+Es Teh)', 30000, 'paket')
on conflict (id) do nothing;

insert into policies (id, business_id, topic, content) values
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000001', 'jam_buka',
   'Senin-Jumat 08:00-21:00, Sabtu-Minggu 09:00-22:00 (WITA).'),
  ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000001', 'ongkir',
   'Ongkir Rp5.000 untuk radius 3 km. Di luar radius, admin akan konfirmasi.'),
  ('00000000-0000-0000-0000-000000000203', '00000000-0000-0000-0000-000000000001', 'refund',
   'Komplain/refund ditangani admin. Simpan bukti foto dan nomor pesanan.')
on conflict (id) do nothing;

insert into customers (id, business_id, wa_id, name, default_address)
values (
  '00000000-0000-0000-0000-000000000301',
  '00000000-0000-0000-0000-000000000001',
  '6280000000001',
  'Demo Customer',
  'Jl. Contoh No. 1, Makassar'
)
on conflict (wa_id) do nothing;

commit;
