begin;
alter table public.store_customers add column if not exists whatsapp text;
alter table public.store_sales add column if not exists payment_verified boolean not null default false;
create table if not exists public.store_customer_payments (
 id uuid primary key default gen_random_uuid(),
 sale_id uuid not null references public.store_sales(id),
 amount numeric(12,2) not null check(amount > 0),
 method text not null check(method in ('Cash','UPI','Bank transfer','Cheque')),
 reference text,
 created_at timestamptz not null default now()
);
alter table public.store_customer_payments enable row level security;
drop policy if exists store_payment_read on public.store_customer_payments;
create policy store_payment_read on public.store_customer_payments for select to authenticated using(public.is_store_admin());
grant select on public.store_customer_payments to authenticated;
create or replace function public.record_customer_payment(p_id uuid,p_sale uuid,p_amount numeric,p_method text,p_reference text)
returns void language plpgsql security definer set search_path=public as $$
declare v_total numeric; v_paid numeric;
begin
 if not public.is_store_admin() then raise exception 'Not authorized'; end if;
 select total_amount into v_total from public.store_sales where id=p_sale for update;
 if not found then raise exception 'Sale not found'; end if;
 if exists(select 1 from public.store_customer_payments where id=p_id) then return; end if;
 select coalesce(sum(amount),0) into v_paid from public.store_customer_payments where sale_id=p_sale;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount>v_total-v_paid then raise exception 'Invalid payment amount'; end if;
 insert into public.store_customer_payments(id,sale_id,amount,method,reference) values(p_id,p_sale,p_amount,p_method,p_reference);
 update public.store_sales set payment_verified=true where id=p_sale;
end $$;
revoke all on function public.record_customer_payment(uuid,uuid,numeric,text,text) from public;
grant execute on function public.record_customer_payment(uuid,uuid,numeric,text,text) to authenticated;
create or replace function public.confirm_store_credit(p_sale uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_store_admin() then raise exception 'Not authorized'; end if;
 update public.store_sales set payment_verified=true where id=p_sale;
end $$;
revoke all on function public.confirm_store_credit(uuid) from public;
grant execute on function public.confirm_store_credit(uuid) to authenticated;
commit;
