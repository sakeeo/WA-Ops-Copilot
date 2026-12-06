-- 002_indexes.sql - performance indexes
create index if not exists idx_products_business   on products(business_id) where active;
create index if not exists idx_messages_conv       on messages(conversation_id, created_at);
create index if not exists idx_conversations_state on conversations(state);
create index if not exists idx_conversations_last  on conversations(last_message_at desc);
create index if not exists idx_orders_status       on orders(status);
create index if not exists idx_orders_customer     on orders(customer_id);
create index if not exists idx_ai_runs_conv        on ai_runs(conversation_id, created_at);
create index if not exists idx_handoffs_status     on handoffs(status);
create index if not exists idx_invoices_due        on invoices(due_at) where pdf_url is not null;
