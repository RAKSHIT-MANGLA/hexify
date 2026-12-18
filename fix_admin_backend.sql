-- ============================================================
--  HEXIFY — Admin Backend Fix SQL (Applied & Verified)
--  Reference script matching the live Supabase database setup
-- ============================================================

-- ── STEP 1: Private schema & non-exposed helper functions ─────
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

-- ── STEP 2: Grant Data API privileges ─────────────────────────
grant usage on schema public to anon, authenticated, service_role;

grant select on table public.products to anon;
grant select, insert, update, delete on table public.products to authenticated;
grant all on table public.products to service_role;
grant usage, select on sequence public.products_id_seq to authenticated, service_role;

grant select, insert, update, delete on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

grant select, insert, update, delete on table public.orders to authenticated;
grant all on table public.orders to service_role;
grant usage, select on sequence public.orders_id_seq to service_role;

grant select, insert, update, delete on table public.user_data to authenticated;
grant all on table public.user_data to service_role;

-- ── STEP 3: Non-recursive RLS Policies ────────────────────────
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

drop policy if exists "Users read own orders" on public.orders;
drop policy if exists "Admins update orders" on public.orders;
drop policy if exists "Admins delete orders" on public.orders;

create policy "Users read own orders"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy "Admins update orders"
  on public.orders for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins delete orders"
  on public.orders for delete
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "Users manage own data" on public.user_data;

create policy "Users manage own data"
  on public.user_data for all
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()))
  with check ((select auth.uid()) = user_id or (select private.is_admin()));

-- ── STEP 4: Indexes & Realtime ────────────────────────────────
create index if not exists orders_user_id_idx on public.orders (user_id);
create index if not exists orders_created_at_idx on public.orders (created_at desc);

update public.profiles p
set email = coalesce(u.email, '')
from auth.users u
where p.id = u.id and (p.email = '' or p.email is null);
