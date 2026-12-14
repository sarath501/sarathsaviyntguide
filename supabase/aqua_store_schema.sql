-- Aqua Store schema. This is additive: it does not delete or alter existing learning-portal tables.
create extension if not exists pgcrypto;

create table if not exists public.store_admin_settings (
  id boolean primary key default true check (id),
  admin_email text not null
);
insert into public.store_admin_settings (id, admin_email)
values (true, 'avalasarath01@gmail.com')
on conflict (id) do update set admin_email = excluded.admin_email;

create or replace function public.is_store_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) =
    (select lower(admin_email) from public.store_admin_settings where id = true);
$$;

create table if not exists public.store_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists store_customers_name_idx on public.store_customers (lower(name));
create index if not exists store_customers_phone_idx on public.store_customers (phone);

create table if not exists public.store_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Prawn Feed',
  unit text not null default 'kg',
  price numeric(12,2) not null default 0 check (price >= 0),
  stock_qty numeric(12,2) not null default 0 check (stock_qty >= 0),
  low_stock_at numeric(12,2) not null default 5,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.store_sales (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.store_customers(id),
  total_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.store_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.store_sales(id) on delete cascade,
  product_id uuid not null references public.store_products(id),
  quantity numeric(12,2) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) generated always as (quantity * unit_price) stored
);
create table if not exists public.store_stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.store_products(id),
  sale_id uuid references public.store_sales(id),
  movement_type text not null check (movement_type in ('opening','sale','adjustment')),
  quantity_change numeric(12,2) not null,
  note text,
  created_at timestamptz not null default now()
);


-- SR Aqua Needs demo catalogue and sample customer records.
-- These are test-only examples. Confirm/edit demo prices and stock before real transactions.
insert into public.store_products (name, category, unit, price, stock_qty, low_stock_at)
select v.name, v.category, v.unit, v.price, v.stock_qty, v.low_stock_at
from (values
  ('Starter Prawn Feed 1.2 mm', 'Prawn Feed', 'kg', 145.00, 50.00, 10.00),
  ('Grower Prawn Feed 2 mm', 'Prawn Feed', 'kg', 138.00, 75.00, 15.00),
  ('Finisher Prawn Feed 3 mm', 'Prawn Feed', 'kg', 132.00, 60.00, 12.00),
  ('Pond Probiotic', 'Aqua Medicine', 'packet', 280.00, 24.00, 5.00),
  ('Mineral Mix', 'Aqua Medicine', 'kg', 190.00, 30.00, 6.00),
  ('Water pH Buffer', 'Water Treatment', 'kg', 165.00, 20.00, 5.00),
  ('Oxygen Booster', 'Water Treatment', 'packet', 95.00, 35.00, 8.00),
  ('Water Quality Test Kit', 'Other', 'piece', 450.00, 10.00, 2.00)
) as v(name, category, unit, price, stock_qty, low_stock_at)
where not exists (
  select 1 from public.store_products p where lower(p.name) = lower(v.name)
);

insert into public.store_customers (name, phone, notes)
select v.name, v.phone, 'DEMO CUSTOMER — sample record for testing; not a real customer.'
from (values
  ('Demo Customer One', '9000000001'),
  ('Demo Customer Two', '9000000002'),
  ('Demo Customer Three', '9000000003'),
  ('Demo Customer Four', '9000000004'),
  ('Demo Customer Five', '9000000005')
) as v(name, phone)
where not exists (
  select 1 from public.store_customers c where c.phone = v.phone
);

alter table public.store_admin_settings enable row level security;
alter table public.store_customers enable row level security;
alter table public.store_products enable row level security;
alter table public.store_sales enable row level security;
alter table public.store_sale_items enable row level security;
alter table public.store_stock_movements enable row level security;

drop policy if exists store_admin_settings_read on public.store_admin_settings;
create policy store_admin_settings_read on public.store_admin_settings for select to authenticated using (public.is_store_admin());
drop policy if exists store_customers_admin on public.store_customers;
create policy store_customers_admin on public.store_customers for all to authenticated using (public.is_store_admin()) with check (public.is_store_admin());
drop policy if exists store_products_admin on public.store_products;
create policy store_products_admin on public.store_products for all to authenticated using (public.is_store_admin()) with check (public.is_store_admin());
drop policy if exists store_sales_admin on public.store_sales;
create policy store_sales_admin on public.store_sales for all to authenticated using (public.is_store_admin()) with check (public.is_store_admin());
drop policy if exists store_sale_items_admin on public.store_sale_items;
create policy store_sale_items_admin on public.store_sale_items for all to authenticated using (public.is_store_admin()) with check (public.is_store_admin());
drop policy if exists store_stock_movements_admin on public.store_stock_movements;
create policy store_stock_movements_admin on public.store_stock_movements for all to authenticated using (public.is_store_admin()) with check (public.is_store_admin());

create or replace function public.record_store_sale(p_customer_id uuid, p_items jsonb)
returns uuid language plpgsql security definer
set search_path = public
as $$
declare
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty numeric(12,2);
  v_price numeric(12,2);
  v_stock numeric(12,2);
  v_total numeric(12,2) := 0;
begin
  if not public.is_store_admin() then raise exception 'Not authorized'; end if;
  if not exists (select 1 from public.store_customers where id = p_customer_id) then raise exception 'Customer not found'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Add at least one item'; end if;
  insert into public.store_sales(customer_id, total_amount) values (p_customer_id, 0) returning id into v_sale_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    if v_qty <= 0 or v_price < 0 then raise exception 'Invalid quantity or price'; end if;
    select stock_qty into v_stock from public.store_products where id = v_product_id and active = true for update;
    if not found then raise exception 'Product not found or inactive'; end if;
    if v_stock < v_qty then raise exception 'Insufficient stock for product %', v_product_id; end if;
    insert into public.store_sale_items(sale_id, product_id, quantity, unit_price) values (v_sale_id, v_product_id, v_qty, v_price);
    update public.store_products set stock_qty = stock_qty - v_qty where id = v_product_id;
    insert into public.store_stock_movements(product_id, sale_id, movement_type, quantity_change, note)
      values (v_product_id, v_sale_id, 'sale', -v_qty, 'Stock deducted for sale');
    v_total := v_total + (v_qty * v_price);
  end loop;
  update public.store_sales set total_amount = v_total where id = v_sale_id;
  return v_sale_id;
end;
$$;
revoke all on function public.record_store_sale(uuid,jsonb) from public;
grant execute on function public.record_store_sale(uuid,jsonb) to authenticated;

-- Realtime publication (safe if tables are already members).
do $$
begin
  alter publication supabase_realtime add table public.store_customers;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.store_products;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.store_sales;
exception when duplicate_object then null;
end $$;
