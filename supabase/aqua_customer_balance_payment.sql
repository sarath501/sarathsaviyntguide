-- Apply after aqua_customer_ledger.sql. Existing payments and sales are retained.
begin;
create or replace function public.record_customer_balance_payment(
 p_customer_id uuid,
 p_amount numeric,
 p_method text,
 p_reference text
) returns void language plpgsql security definer set search_path=public
as $$
declare
 v_sale record;
 v_paid numeric;
 v_due numeric;
 v_remaining numeric := p_amount;
 v_allocate numeric;
begin
 if not coalesce(public.is_store_admin(),false) then raise exception 'Not authorized'; end if;
 if p_customer_id is null or not exists(select 1 from public.store_customers where id=p_customer_id) then raise exception 'Customer not found'; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount>9999999999.99 then raise exception 'Invalid payment amount'; end if;
 if p_method is null or p_method not in ('Cash','UPI','Bank transfer','Cheque') then raise exception 'Invalid payment method'; end if;

 -- Lock confirmed sales in oldest-first order and recompute balances after each lock.
 -- Unreconciled purchases are never treated as confirmed credit.
 for v_sale in
  select id,total_amount from public.store_sales
  where customer_id=p_customer_id and payment_verified=true
  order by created_at,id for update
 loop
  select coalesce(sum(amount),0) into v_paid
  from public.store_customer_payments where sale_id=v_sale.id;
  v_due := greatest(0,v_sale.total_amount-v_paid);
  v_allocate := least(v_remaining,v_due);
  if v_allocate>0 then
   perform public.record_customer_payment(gen_random_uuid(),v_sale.id,v_allocate,p_method,nullif(trim(p_reference),''));
   v_remaining := v_remaining-v_allocate;
  end if;
  if v_remaining=0 then exit; end if;
 end loop;
 -- Insufficient confirmed balance: roll back every allocation.
 if v_remaining>0 then raise exception 'Payment exceeds confirmed customer balance. Refresh and try again.'; end if;
end;
$$;
revoke all on function public.record_customer_balance_payment(uuid,numeric,text,text) from public;
grant execute on function public.record_customer_balance_payment(uuid,numeric,text,text) to authenticated;
commit;
notify pgrst, 'reload schema';
