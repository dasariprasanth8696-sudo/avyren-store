-- Run in Supabase SQL Editor. Review policies before production.
create extension if not exists pgcrypto;
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 status text not null default 'payment_pending' check (status in ('payment_pending','paid','payment_failed','processing','shipped','delivered','cancelled','refunded')),
 amount_paise integer not null check (amount_paise > 0),
 currency text not null default 'INR',
 items jsonb not null,
 razorpay_order_id text unique,
 razorpay_payment_id text,
 customer_id uuid references auth.users(id),
 customer_email text,
 customer_phone text,
 shipping_name text,
 shipping_address jsonb
);
create table if not exists public.products (
 id text primary key,
 name text not null,
 price_inr integer not null check (price_inr > 0),
 active boolean not null default true,
 inventory jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.orders enable row level security;
alter table public.products enable row level security;
-- Public can read active catalogue. No public write policies.
create policy "public read active products" on public.products for select using (active=true);
-- Orders are accessed by server routes using service-role key only.
-- Add authenticated customer policies only after customer_id is populated from verified auth sessions.
-- Admin operations must be performed server-side after checking ADMIN_EMAILS or a dedicated role table.
