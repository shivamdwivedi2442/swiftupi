-- SwiftUPI Personal UPI QR - Manual UTR submission & approval
-- Run in the Supabase SQL editor after personal_upi.sql. Safe to re-run.

-- ---------------------------------------------------------------------------
-- Status: allow 'verifying' (payer submitted a 12-digit UTR, awaiting review)
-- ---------------------------------------------------------------------------
alter table public.personal_payment_orders
  drop constraint if exists personal_payment_orders_status_check;

alter table public.personal_payment_orders
  add constraint personal_payment_orders_status_check
  check (status in ('pending', 'verifying', 'confirmed', 'rejected', 'expired'));

-- ---------------------------------------------------------------------------
-- Amount lock: keep the reserved amount held while the order is pending OR
-- verifying. It is released as soon as the order reaches a final status.
-- ---------------------------------------------------------------------------
drop index if exists public.personal_payment_orders_pending_amount_key;
drop index if exists public.personal_payment_orders_active_amount_key;

create unique index if not exists personal_payment_orders_active_amount_key
  on public.personal_payment_orders (user_id, unique_amount)
  where status in ('pending', 'verifying');

-- ---------------------------------------------------------------------------
-- UTR uniqueness: a submitted 12-digit UPI reference can never be reused by
-- another order, even after the original order is confirmed or expired.
-- Rejected orders release their UTR so a corrected submission is possible.
-- ---------------------------------------------------------------------------
drop index if exists public.personal_payment_orders_utr_or_ref_key;

create unique index if not exists personal_payment_orders_utr_or_ref_key
  on public.personal_payment_orders (utr_or_ref)
  where utr_or_ref is not null and status <> 'rejected';
