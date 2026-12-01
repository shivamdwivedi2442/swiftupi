-- SwiftUPI multi-merchant SaaS schema (Supabase / Postgres)
-- Run in the Supabase SQL editor. Safe to re-run for additive upgrades.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  role text not null default 'user' check (role in ('user', 'employee', 'super_admin')),
  allow_personal_upi boolean not null default false,
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('user', 'employee', 'super_admin'));

-- ---------------------------------------------------------------------------
-- merchants (one workspace per auth user)
-- ---------------------------------------------------------------------------
create table if not exists public.merchants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  email text not null unique,
  password_hash text,
  business_name text not null default '',
  upi_id text not null default '',
  personal_upi_id text,
  upi_mode text not null default 'business' check (upi_mode in ('business', 'personal')),
  api_key text,
  api_secret text,
  webhook_url text,
  webhook_secret text,
  sms_webhook_secret text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.merchants add column if not exists user_id uuid references public.profiles(id) on delete cascade;
alter table public.merchants add column if not exists personal_upi_id text;
alter table public.merchants add column if not exists upi_mode text not null default 'business';
alter table public.merchants add column if not exists webhook_secret text;
alter table public.merchants add column if not exists sms_webhook_secret text;
alter table public.merchants add column if not exists api_key text;
alter table public.merchants add column if not exists api_secret text;
alter table public.merchants add column if not exists webhook_url text;
alter table public.merchants add column if not exists is_active boolean not null default true;

create unique index if not exists merchants_api_key_key on public.merchants (api_key);
create unique index if not exists merchants_user_id_key on public.merchants (user_id);
create unique index if not exists merchants_sms_webhook_secret_key on public.merchants (sms_webhook_secret);
create index if not exists merchants_email_idx on public.merchants (email);

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
do $$
begin
  create type public.order_status as enum ('PENDING', 'PAID', 'FAILED', 'EXPIRED');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  order_id text not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR',
  status public.order_status not null default 'PENDING',
  payment_mode text not null default 'business' check (payment_mode in ('business', 'personal')),
  utr text,
  customer_email text,
  redirect_url text,
  callback_url text,
  metadata jsonb not null default '{}'::jsonb,
  upi_uri text not null,
  expires_at timestamptz not null,
  paid_at timestamptz,
  utr_submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists payment_mode text not null default 'business';
alter table public.orders add column if not exists utr text;
alter table public.orders add column if not exists redirect_url text;
alter table public.orders add column if not exists callback_url text;
alter table public.orders add column if not exists metadata jsonb not null default '{}'::jsonb;
alter table public.orders add column if not exists utr_submitted_at timestamptz;

create unique index if not exists orders_utr_key on public.orders (utr);
create index if not exists orders_merchant_status_idx on public.orders (merchant_id, status);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_expires_at_idx on public.orders (expires_at);
create index if not exists orders_merchant_order_id_idx on public.orders (merchant_id, order_id);
create index if not exists orders_amount_idx on public.orders (amount);

-- ---------------------------------------------------------------------------
-- webhook_logs
-- ---------------------------------------------------------------------------
create table if not exists public.webhook_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  merchant_id uuid references public.merchants(id) on delete set null,
  event text not null default 'payment.paid',
  target_url text,
  payload jsonb not null,
  response_code integer,
  response_body text,
  status text not null,
  attempt integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists webhook_logs_order_idx on public.webhook_logs (order_id);
create index if not exists webhook_logs_merchant_idx on public.webhook_logs (merchant_id);
create index if not exists webhook_logs_created_at_idx on public.webhook_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- support tickets
-- ---------------------------------------------------------------------------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  merchant_id uuid references public.merchants(id) on delete set null,
  subject text not null,
  message text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_role text not null default 'user' check (author_role in ('user', 'employee', 'super_admin')),
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists support_tickets_user_idx on public.support_tickets (user_id);
create index if not exists support_tickets_status_idx on public.support_tickets (status);
create index if not exists support_ticket_messages_ticket_idx on public.support_ticket_messages (ticket_id);

alter table public.support_ticket_messages drop constraint if exists support_ticket_messages_author_role_check;
alter table public.support_ticket_messages add constraint support_ticket_messages_author_role_check
  check (author_role in ('user', 'employee', 'super_admin'));

-- ---------------------------------------------------------------------------
-- helpers and triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists merchants_set_updated_at on public.merchants;
create trigger merchants_set_updated_at
before update on public.merchants
for each row execute function public.set_updated_at();

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

drop trigger if exists support_tickets_set_updated_at on public.support_tickets;
create trigger support_tickets_set_updated_at
before update on public.support_tickets
for each row execute function public.set_updated_at();

-- Auto-provision a profile and an isolated merchant workspace for each auth user.
-- If a legacy merchant row exists with the same email (for example Botnoob),
-- it is linked to the new user so the existing API key/secret keep working.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := coalesce(new.email, '');
  v_full_name text := coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'user_name',
    split_part(new.email, '@', 1),
    'User'
  );
  v_existing public.merchants;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, v_email, v_full_name)
  on conflict (id) do nothing;

  select * into v_existing
  from public.merchants
  where user_id is null and lower(email) = lower(v_email)
  limit 1;

  if found then
    update public.merchants
    set user_id = new.id,
        email = v_email,
        business_name = case when coalesce(business_name, '') = '' then v_full_name else business_name end,
        sms_webhook_secret = coalesce(sms_webhook_secret, encode(gen_random_bytes(24), 'hex'))
    where id = v_existing.id
      and not exists (
        select 1
        from public.merchants m
        where m.id <> v_existing.id
          and (lower(m.email) = lower(v_email) or m.user_id = new.id)
      );
  else
    insert into public.merchants (
      user_id, email, business_name, upi_id, upi_mode,
      api_key, api_secret, webhook_secret, sms_webhook_secret, is_active
    ) values (
      new.id, v_email, v_full_name, '', 'business',
      'sk_' || encode(gen_random_bytes(16), 'hex'),
      encode(gen_random_bytes(32), 'hex'),
      encode(gen_random_bytes(32), 'hex'),
      encode(gen_random_bytes(24), 'hex'),
      true
    )
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill existing auth users and link pre-existing merchants (Botnoob-safe).
insert into public.profiles (id, email, full_name)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
on conflict (id) do nothing;

update public.merchants m
set user_id = p.id
from public.profiles p
where m.user_id is null and lower(m.email) = lower(p.email);

insert into public.merchants (
  user_id, email, business_name, upi_id, upi_mode,
  api_key, api_secret, webhook_secret, sms_webhook_secret, is_active
)
select
  p.id,
  p.email,
  coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)),
  '',
  'business',
  'sk_' || encode(gen_random_bytes(16), 'hex'),
  encode(gen_random_bytes(32), 'hex'),
  encode(gen_random_bytes(32), 'hex'),
  encode(gen_random_bytes(24), 'hex'),
  true
from public.profiles p
left join public.merchants m on m.user_id = p.id
where m.id is null;

update public.merchants
set sms_webhook_secret = encode(gen_random_bytes(24), 'hex')
where sms_webhook_secret is null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
create or replace function public.is_super_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role = 'super_admin' and is_suspended = false
  );
$$;

create or replace function public.is_staff(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role in ('employee', 'super_admin') and is_suspended = false
  );
$$;

alter table public.profiles enable row level security;
alter table public.merchants enable row level security;
alter table public.orders enable row level security;
alter table public.webhook_logs enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
for select using (auth.uid() = id or public.is_staff());

drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles
for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists merchants_select_own on public.merchants;
create policy merchants_select_own on public.merchants
for select using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists merchants_admin_all on public.merchants;
create policy merchants_admin_all on public.merchants
for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists orders_select_own on public.orders;
create policy orders_select_own on public.orders
for select using (
  public.is_super_admin()
  or exists (
    select 1 from public.merchants m
    where m.id = orders.merchant_id and m.user_id = auth.uid()
  )
);

drop policy if exists orders_admin_all on public.orders;
create policy orders_admin_all on public.orders
for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists webhook_logs_select_own on public.webhook_logs;
create policy webhook_logs_select_own on public.webhook_logs
for select using (
  public.is_super_admin()
  or exists (
    select 1 from public.merchants m
    where m.id = webhook_logs.merchant_id and m.user_id = auth.uid()
  )
);

drop policy if exists webhook_logs_admin_all on public.webhook_logs;
create policy webhook_logs_admin_all on public.webhook_logs
for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists tickets_select_own on public.support_tickets;
create policy tickets_select_own on public.support_tickets
for select using (user_id = auth.uid() or public.is_staff());

drop policy if exists tickets_insert_own on public.support_tickets;
create policy tickets_insert_own on public.support_tickets
for insert with check (user_id = auth.uid() or public.is_staff());

drop policy if exists tickets_staff_update on public.support_tickets;
create policy tickets_staff_update on public.support_tickets
for update using (public.is_staff()) with check (public.is_staff());

drop policy if exists tickets_admin_all on public.support_tickets;
create policy tickets_admin_all on public.support_tickets
for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists ticket_messages_select on public.support_ticket_messages;
create policy ticket_messages_select on public.support_ticket_messages
for select using (
  public.is_staff()
  or exists (
    select 1 from public.support_tickets t
    where t.id = support_ticket_messages.ticket_id and t.user_id = auth.uid()
  )
);

drop policy if exists ticket_messages_insert on public.support_ticket_messages;
create policy ticket_messages_insert on public.support_ticket_messages
for insert with check (
  public.is_staff()
  or (
    author_role = 'user'
    and author_id = auth.uid()
    and exists (
      select 1 from public.support_tickets t
      where t.id = support_ticket_messages.ticket_id and t.user_id = auth.uid()
    )
  )
);

drop policy if exists ticket_messages_admin_all on public.support_ticket_messages;
create policy ticket_messages_admin_all on public.support_ticket_messages
for all using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- Bootstrap the first super admin after signing up:
--   update public.profiles set role = 'super_admin' where email = 'you@example.com';
-- Or set SUPER_ADMIN_EMAILS in the app environment; matching accounts are
-- promoted automatically after signup / OAuth callback.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Personal UPI QR (auto-verify via Gmail) is an additive migration.
-- Run supabase/personal_upi.sql after this file to enable it.
-- ---------------------------------------------------------------------------
