-- SwiftUPI Personal UPI QR (Auto-Verify via Gmail)
-- Run in the Supabase SQL editor after schema.sql. Safe to re-run.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- user_upi_configs (one personal receiving configuration per auth user)
-- ---------------------------------------------------------------------------
create table if not exists public.user_upi_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  upi_id text not null,
  payee_name text not null,
  webhook_secret text not null default encode(gen_random_bytes(32), 'hex'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists user_upi_configs_webhook_secret_key
  on public.user_upi_configs (webhook_secret);
create index if not exists user_upi_configs_upi_id_idx
  on public.user_upi_configs (upi_id);

-- ---------------------------------------------------------------------------
-- personal_payment_orders (receiver-owned, payer-created)
-- ---------------------------------------------------------------------------
create table if not exists public.personal_payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payer_id uuid references auth.users(id) on delete set null,
  base_amount numeric(10, 2) not null check (base_amount > 0),
  unique_amount numeric(10, 2) not null check (unique_amount > 0),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'expired')),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  utr_or_ref text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Additive upgrades for databases that already ran an earlier version.
alter table public.personal_payment_orders
  add column if not exists payer_id uuid references auth.users(id) on delete set null;
alter table public.personal_payment_orders
  add column if not exists utr_or_ref text;
alter table public.personal_payment_orders
  add column if not exists confirmed_at timestamptz;

-- CRITICAL: the database itself guarantees that no two pending orders for the
-- same receiver can hold the same unique_amount. Expired/rejected/confirmed
-- rows drop out of the partial index and immediately free the amount.
create unique index if not exists personal_payment_orders_pending_amount_key
  on public.personal_payment_orders (user_id, unique_amount)
  where status = 'pending';

create index if not exists personal_payment_orders_user_status_idx
  on public.personal_payment_orders (user_id, status);
create index if not exists personal_payment_orders_expires_at_idx
  on public.personal_payment_orders (expires_at);
create index if not exists personal_payment_orders_status_idx
  on public.personal_payment_orders (status);
create index if not exists personal_payment_orders_payer_idx
  on public.personal_payment_orders (payer_id);
create index if not exists personal_payment_orders_created_at_idx
  on public.personal_payment_orders (created_at desc);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.user_upi_configs enable row level security;
alter table public.personal_payment_orders enable row level security;

drop policy if exists user_upi_configs_select_own on public.user_upi_configs;
create policy user_upi_configs_select_own on public.user_upi_configs
for select using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists user_upi_configs_insert_own on public.user_upi_configs;
create policy user_upi_configs_insert_own on public.user_upi_configs
for insert with check (user_id = auth.uid());

drop policy if exists user_upi_configs_update_own on public.user_upi_configs;
create policy user_upi_configs_update_own on public.user_upi_configs
for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists user_upi_configs_delete_own on public.user_upi_configs;
create policy user_upi_configs_delete_own on public.user_upi_configs
for delete using (user_id = auth.uid());

drop policy if exists user_upi_configs_admin_all on public.user_upi_configs;
create policy user_upi_configs_admin_all on public.user_upi_configs
for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists personal_payment_orders_select_receiver on public.personal_payment_orders;
create policy personal_payment_orders_select_receiver on public.personal_payment_orders
for select using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists personal_payment_orders_select_payer on public.personal_payment_orders;
create policy personal_payment_orders_select_payer on public.personal_payment_orders
for select using (payer_id = auth.uid());

drop policy if exists personal_payment_orders_insert_payer on public.personal_payment_orders;
create policy personal_payment_orders_insert_payer on public.personal_payment_orders
for insert with check (auth.uid() is not null and (payer_id is null or payer_id = auth.uid()));

drop policy if exists personal_payment_orders_update_receiver on public.personal_payment_orders;
create policy personal_payment_orders_update_receiver on public.personal_payment_orders
for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists personal_payment_orders_admin_all on public.personal_payment_orders;
create policy personal_payment_orders_admin_all on public.personal_payment_orders
for all using (public.is_super_admin()) with check (public.is_super_admin());
