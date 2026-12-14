begin;
alter table public.store_products add column if not exists brand text, add column if not exists image_url text, add column if not exists manufacturer_usage text, add column if not exists purchase_cost numeric(12,2) check (purchase_cost>=0), add column if not exists batch_number text, add column if not exists expiry_date date;
alter table public.store_customers add column if not exists farm_details text, add column if not exists pond_details text, add column if not exists address text;
alter table public.store_sale_items add column if not exists cost_snapshot numeric(12,2);
create table if not exists public.store_payments (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null references public.store_sales(id), amount numeric(12,2) not null check(amount>0), method text not null check(method in ('Cash','UPI','Bank transfer','Card')), created_at timestamptz not null default now()
);
alter table public.store_payments enable row level security;
drop policy if exists store_payments_read on public.store_payments;
create policy store_payments_read on public.store_payments for select to authenticated using(public.is_store_admin());
grant select on public.store_payments to authenticated;
create or replace function public.store_add_payment(p_sale uuid,p_amount numeric,p_method text) returns void language plpgsql security definer set search_path=public as $$
declare total numeric; paid numeric;
begin
 if not coalesce(public.is_store_admin(),false) then raise exception 'Not authorized'; end if;
 select total_amount into total from public.store_sales where id=p_sale for update;
 if not found then raise exception 'Sale not found'; end if;
 select coalesce(sum(amount),0) into paid from public.store_payments where sale_id=p_sale;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount>total-paid then raise exception 'Invalid payment amount'; end if;
 insert into public.store_payments(sale_id,amount,method) values(p_sale,p_amount,p_method);
end $$;
create or replace function public.store_adjust_stock(p_product uuid,p_delta numeric,p_note text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not coalesce(public.is_store_admin(),false) then raise exception 'Not authorized'; end if;
 if p_delta is null or p_delta=0 or p_delta<>round(p_delta,2) or coalesce(trim(p_note),'')='' then raise exception 'Quantity and reason required'; end if;
 update public.store_products set stock_qty=stock_qty+p_delta where id=p_product and stock_qty+p_delta>=0;
 if not found then raise exception 'Product missing or insufficient stock'; end if;
 insert into public.store_stock_movements(product_id,movement_type,quantity_change,note) values(p_product,'adjustment',p_delta,p_note);
end $$;
create or replace function public.store_snapshot_cost() returns trigger language plpgsql set search_path=public as $$
begin
 select purchase_cost into new.cost_snapshot from public.store_products where id=new.product_id;
 return new;
end $$;
drop trigger if exists store_snapshot_cost_trigger on public.store_sale_items;
create trigger store_snapshot_cost_trigger before insert on public.store_sale_items for each row execute function public.store_snapshot_cost();
revoke all on function public.store_add_payment(uuid,numeric,text), public.store_adjust_stock(uuid,numeric,text) from public;
grant execute on function public.store_add_payment(uuid,numeric,text), public.store_adjust_stock(uuid,numeric,text) to authenticated;
commit;
