-- ============================================================
--  HEXIFY — Supabase Schema & Seed Data (Clean & Non-Recursive)
--  Includes explicit Data API grants, private helper schema,
--  triggers, indexes, and Supabase Realtime publication.
-- ============================================================

-- ── 1. PRIVATE SCHEMA & HELPER FUNCTIONS ─────────────────────
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create or replace function private.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select coalesce(
    (select role = 'admin' from public.profiles where id = (select auth.uid())),
    false
  );
$$;

grant execute on function private.is_admin() to authenticated, service_role;

-- ── 2. PROFILES ──────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '',
  email       text not null default '',
  role        text not null default 'user' check (role in ('user', 'admin')),
  status      text not null default 'Active' check (status in ('Active', 'Blocked')),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users read own profile" on public.profiles;
drop policy if exists "Admins read all profiles" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;
drop policy if exists "Admins update any profile" on public.profiles;
drop policy if exists "Users insert own profile" on public.profiles;
drop policy if exists "Admins delete profile" on public.profiles;
drop policy if exists "Profiles read policy" on public.profiles;
drop policy if exists "Profiles insert policy" on public.profiles;
drop policy if exists "Profiles update policy" on public.profiles;
drop policy if exists "Profiles delete policy" on public.profiles;

create policy "Profiles read policy"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

create policy "Profiles insert policy"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id or (select private.is_admin()));

create policy "Profiles update policy"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()))
  with check ((select auth.uid()) = id or (select private.is_admin()));

create policy "Profiles delete policy"
  on public.profiles for delete
  to authenticated
  using ((select private.is_admin()));

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, role, status)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    case when lower(coalesce(new.email, '')) = 'admin@hexify.com' then 'admin' else 'user' end,
    'Active'
  )
  on conflict (id) do update
    set email = excluded.email,
        name = case when public.profiles.name = '' then excluded.name else public.profiles.name end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.protect_profile_role_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('request.jwt.claim.role', true) = 'service_role' or (select auth.uid()) is null then
    return new;
  end if;

  if not (select private.is_admin()) then
    if tg_op = 'INSERT' then
      new.role := 'user';
      new.status := 'Active';
    elsif tg_op = 'UPDATE' then
      if new.role is distinct from old.role then
        raise exception 'Only administrators can change account role';
      end if;
      if new.status is distinct from old.status then
        raise exception 'Only administrators can change account status';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_role_status on public.profiles;
create trigger trg_protect_profile_role_status
  before insert or update on public.profiles
  for each row execute function private.protect_profile_role_status();

-- ── 3. PRODUCTS ───────────────────────────────────────────────
create table if not exists public.products (
  id          bigint generated always as identity primary key,
  name        text not null,
  category    text not null,
  price       numeric(10,2) not null,
  stock       int not null default 0,
  image       text not null default '',
  description text not null default '',
  featured    boolean not null default false,
  trending    boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "Products are public" on public.products;
drop policy if exists "Admins manage products" on public.products;
drop policy if exists "Admins insert products" on public.products;
drop policy if exists "Admins update products" on public.products;
drop policy if exists "Admins delete products" on public.products;

create policy "Products are public"
  on public.products for select
  to anon, authenticated
  using (true);

create policy "Admins insert products"
  on public.products for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins update products"
  on public.products for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete products"
  on public.products for delete
  to authenticated
  using ((select private.is_admin()));

-- ── 4. ORDERS ─────────────────────────────────────────────────
create table if not exists public.orders (
  id                  bigint generated always as identity primary key,
  user_id             uuid references auth.users(id) on delete set null,
  customer_name       text not null default '',
  customer_email      text not null default '',
  customer_phone      text not null default '',
  customer_address    text not null default '',
  shipping_address    jsonb not null default '{}'::jsonb,
  items               jsonb not null default '[]',
  subtotal            numeric(10,2) not null default 0,
  discount_code       text not null default '',
  discount_amount     numeric(10,2) not null default 0,
  total               numeric(10,2) not null,
  currency            text not null default 'INR',
  exchange_rate       numeric(10,4) not null default 85.0000,
  amount_inr          numeric(12,2) not null default 0,
  amount_paise        bigint not null default 0,
  payment_gateway     text not null default 'razorpay',
  razorpay_order_id   text unique,
  razorpay_payment_id text unique,
  razorpay_signature  text not null default '',
  payment_method      text not null default '',
  payment_status      text not null default 'pending'
                        check (payment_status in ('pending','authorized','paid','failed','cancelled','refunded')),
  paid_at             timestamptz,
  status              text not null default 'Processing'
                        check (status in ('Processing','Shipped','Delivered','Cancelled')),
  created_at          timestamptz not null default now()
);

create index if not exists orders_user_id_idx on public.orders (user_id);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_payment_status_idx on public.orders (payment_status);

alter table public.orders enable row level security;

drop policy if exists "Users read own orders" on public.orders;
drop policy if exists "Admins read orders" on public.orders;
drop policy if exists "Users create orders" on public.orders;
drop policy if exists "Authenticated create orders" on public.orders;
drop policy if exists "Admins manage orders" on public.orders;
drop policy if exists "Admins update orders" on public.orders;
drop policy if exists "Admins delete orders" on public.orders;

create policy "Users read own orders"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- Only verified backend service_role or admins can insert orders
create policy "Users create orders"
  on public.orders for insert
  to service_role
  with check (true);

create policy "Authenticated create orders"
  on public.orders for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins update orders"
  on public.orders for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete orders"
  on public.orders for delete
  to authenticated
  using ((select private.is_admin()));

-- Normalized order line items + Razorpay payment sessions + webhook audit tables
create table if not exists public.order_items (
  id             bigint generated always as identity primary key,
  order_id       bigint not null references public.orders(id) on delete cascade,
  product_id     bigint references public.products(id) on delete set null,
  product_name   text not null,
  product_image  text not null default '',
  unit_price     numeric(10,2) not null check (unit_price >= 0),
  unit_price_inr numeric(12,2) not null default 0 check (unit_price_inr >= 0),
  quantity       int not null check (quantity > 0),
  line_total     numeric(10,2) not null check (line_total >= 0),
  line_total_inr numeric(12,2) not null default 0 check (line_total_inr >= 0),
  created_at     timestamptz not null default now()
);

create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_product_id_idx on public.order_items (product_id);

alter table public.order_items enable row level security;

create policy "Users read own order items"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

create policy "Service role manages order items"
  on public.order_items for all
  to service_role
  using (true)
  with check (true);

grant select on table public.order_items to authenticated;
grant all on table public.order_items to service_role;
grant usage, select on sequence public.order_items_id_seq to service_role;

create table if not exists public.payment_sessions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  receipt             text not null unique,
  razorpay_order_id   text unique,
  razorpay_payment_id text unique,
  order_id            bigint references public.orders(id) on delete set null,
  items               jsonb not null,
  shipping_info       jsonb not null default '{}'::jsonb,
  subtotal_usd        numeric(10,2) not null check (subtotal_usd >= 0),
  discount_code       text not null default '',
  discount_amount_usd numeric(10,2) not null default 0 check (discount_amount_usd >= 0),
  total_usd           numeric(10,2) not null check (total_usd > 0),
  currency            text not null default 'INR' check (currency = 'INR'),
  exchange_rate       numeric(10,4) not null default 85.0000,
  amount_inr          numeric(12,2) not null check (amount_inr >= 1),
  amount_paise        bigint not null check (amount_paise >= 100),
  payment_method      text not null default '',
  status              text not null default 'created' check (status in ('created', 'processing', 'paid', 'failed', 'cancelled')),
  error_code          text not null default '',
  error_description   text not null default '',
  verified_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists payment_sessions_user_created_idx on public.payment_sessions (user_id, created_at desc);
create index if not exists payment_sessions_order_id_idx on public.payment_sessions (order_id);

alter table public.payment_sessions enable row level security;

create policy "Users read own payment sessions"
  on public.payment_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy "Service role manages payment sessions"
  on public.payment_sessions for all
  to service_role
  using (true)
  with check (true);

grant select on table public.payment_sessions to authenticated;
grant all on table public.payment_sessions to service_role;

create table if not exists public.payment_webhook_events (
  id                  bigint generated always as identity primary key,
  event_key           text not null unique,
  event_type          text not null,
  razorpay_order_id   text not null default '',
  razorpay_payment_id text not null default '',
  signature_valid     boolean not null default false,
  payload             jsonb not null default '{}'::jsonb,
  processed           boolean not null default false,
  processing_note     text not null default '',
  created_at          timestamptz not null default now()
);

create index if not exists payment_webhook_events_order_idx on public.payment_webhook_events (razorpay_order_id);

alter table public.payment_webhook_events enable row level security;

create policy "Admins read webhook events"
  on public.payment_webhook_events for select
  to authenticated
  using ((select private.is_admin()));

create policy "Service role manages webhook events"
  on public.payment_webhook_events for all
  to service_role
  using (true)
  with check (true);

grant select on table public.payment_webhook_events to authenticated;
grant all on table public.payment_webhook_events to service_role;
grant usage, select on sequence public.payment_webhook_events_id_seq to service_role;

create or replace function private.decrement_product_stock_on_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
  prod_id bigint;
  qty int;
begin
  if jsonb_typeof(new.items) = 'array' then
    for item in select * from jsonb_array_elements(new.items)
    loop
      if (item ? 'id') and (item->>'id') ~ '^\d+$' then
        prod_id := (item->>'id')::bigint;
        qty := greatest(0, coalesce((item->>'quantity')::int, 1));
        update public.products
          set stock = greatest(0, stock - qty)
          where id = prod_id;
      end if;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_decrement_stock_on_order on public.orders;
create trigger trg_decrement_stock_on_order
  after insert on public.orders
  for each row execute function private.decrement_product_stock_on_order();

-- ── 5. USER_DATA (cart + wishlist sync) ───────────────────────
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  cart       jsonb not null default '[]',
  wishlist   jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "Users manage own data" on public.user_data;
drop policy if exists "Admins read user data" on public.user_data;

create policy "Users manage own data"
  on public.user_data for all
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()))
  with check ((select auth.uid()) = user_id or (select private.is_admin()));

-- ── 6. DATA API GRANTS ────────────────────────────────────────
grant usage on schema public to anon, authenticated, service_role;

grant select on table public.products to anon;
grant select, insert, update, delete on table public.products to authenticated;
grant all on table public.products to service_role;
grant usage, select on sequence public.products_id_seq to authenticated, service_role;

grant select, insert, update, delete on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

grant insert on table public.orders to anon;
grant select, insert, update, delete on table public.orders to authenticated;
grant all on table public.orders to service_role;
grant usage, select on sequence public.orders_id_seq to anon, authenticated, service_role;

grant select, insert, update, delete on table public.user_data to authenticated;
grant all on table public.user_data to service_role;

-- ── 7. SEED PRODUCTS ──────────────────────────────────────────
insert into public.products (id, name, category, price, stock, image, description, featured, trending)
overriding system value
values
  (1, 'AeroMesh Pro', 'headphones', 299.00, 15, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600', 'Premium wireless headphones with spatial audio and ANC', true, true),
  (2, 'SonicWave Elite', 'headphones', 349.00, 12, 'https://images.unsplash.com/photo-1545127398-14699f92334b?w=600', 'Studio-grade over-ear headphones', false, false),
  (3, 'BassMaster Pro', 'headphones', 279.00, 20, 'https://images.unsplash.com/photo-1484704849700-f032a568e944?w=600', 'Deep bass wireless headphones', false, false),
  (4, 'Infinity Buds', 'earbuds', 149.00, 25, 'https://images.unsplash.com/photo-1572569511254-d8f925fe2cbb?w=600', 'True wireless earbuds with active noise cancellation', true, true),
  (5, 'CrystalSound Mini', 'earbuds', 129.00, 30, 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600', 'Compact earbuds with premium sound quality', false, false),
  (6, 'SportFit Pro', 'earbuds', 169.00, 18, 'https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7?w=600', 'Waterproof sports earbuds with secure fit', false, false),
  (7, 'UltraBook X1', 'laptops', 1299.00, 8, 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600', 'Professional ultrabook with 16GB RAM', true, true),
  (8, 'CreatorPro 15', 'laptops', 1599.00, 5, 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600', 'High-performance laptop for content creators', false, false),
  (9, 'GamingBook Elite', 'laptops', 1899.00, 6, 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=600', 'Gaming laptop with RTX 4070 graphics', false, false),
  (10, 'Sonic Mouse Pro', 'mice', 89.00, 30, 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=600', 'Wireless gaming mouse with 20000 DPI sensor', false, false),
  (11, 'VelocityX RGB', 'mice', 79.00, 25, 'https://images.unsplash.com/photo-1613141411244-0e4ac09bf7b1?w=600', 'RGB gaming mouse with customizable buttons', true, true),
  (12, 'PrecisionPro Elite', 'mice', 99.00, 22, 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=600', 'Ultra-light wireless gaming mouse', false, false)
on conflict (id) do update set
  name = excluded.name,
  category = excluded.category,
  price = excluded.price,
  stock = excluded.stock,
  image = excluded.image,
  description = excluded.description,
  featured = excluded.featured,
  trending = excluded.trending;

select setval('public.products_id_seq', coalesce((select max(id) from public.products), 1));

-- ── 8. DISCOUNTS ──────────────────────────────────────────────
create table if not exists public.discounts (
  id             bigint generated always as identity primary key,
  code           text not null unique,
  discount_type  text not null check (discount_type in ('Percentage', 'Flat', 'Shipping')),
  discount_value numeric(10,2) not null default 0 check (discount_value >= 0),
  label          text not null default '',
  min_order      numeric(10,2) not null default 0 check (min_order >= 0),
  usage_limit    int check (usage_limit is null or usage_limit > 0),
  uses           int not null default 0 check (uses >= 0),
  expires_at     timestamptz,
  status         text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at     timestamptz not null default now()
);

alter table public.discounts enable row level security;

create policy "Active discounts are readable"
  on public.discounts for select
  to anon, authenticated
  using (status = 'Active' or (select private.is_admin()));

create policy "Admins insert discounts"
  on public.discounts for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins update discounts"
  on public.discounts for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete discounts"
  on public.discounts for delete
  to authenticated
  using ((select private.is_admin()));

grant select on table public.discounts to anon;
grant select, insert, update, delete on table public.discounts to authenticated;
grant all on table public.discounts to service_role;
grant usage, select on sequence public.discounts_id_seq to authenticated, service_role;

-- ── 9. REVIEWS ────────────────────────────────────────────────
create table if not exists public.reviews (
  id            bigint generated always as identity primary key,
  product_id    bigint references public.products(id) on delete cascade,
  product_name  text not null default '',
  user_id       uuid references auth.users(id) on delete set null,
  customer_name text not null,
  rating        int not null check (rating between 1 and 5),
  comment       text not null,
  approved      boolean not null default true,
  created_at    timestamptz not null default now()
);

create index if not exists reviews_product_id_idx on public.reviews (product_id);
create index if not exists reviews_user_id_idx on public.reviews (user_id);
create index if not exists reviews_created_at_idx on public.reviews (created_at desc);

alter table public.reviews enable row level security;

create policy "Approved reviews are public"
  on public.reviews for select
  to anon, authenticated
  using (approved = true or (select auth.uid()) = user_id or (select private.is_admin()));

create policy "Anon can submit reviews"
  on public.reviews for insert
  to anon
  with check (
    user_id is null
    and approved = true
    and rating between 1 and 5
    and length(trim(customer_name)) > 0
    and length(trim(comment)) > 0
  );

create policy "Authenticated users can submit reviews"
  on public.reviews for insert
  to authenticated
  with check (
    ((select auth.uid()) = user_id or (user_id is null and (select private.is_admin())))
    and (approved = true or (select private.is_admin()))
    and rating between 1 and 5
    and length(trim(customer_name)) > 0
    and length(trim(comment)) > 0
  );

create policy "Admins update reviews"
  on public.reviews for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Users or admins delete reviews"
  on public.reviews for delete
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

grant select, insert on table public.reviews to anon;
grant select, insert, update, delete on table public.reviews to authenticated;
grant all on table public.reviews to service_role;
grant usage, select on sequence public.reviews_id_seq to anon, authenticated, service_role;
