-- Apply after aqua_store_schema.sql and aqua_customer_ledger.sql.
-- Additive: existing sales and payment records are not modified.
begin;
create or replace function public.record_store_sale_with_payment(
 p_customer_id uuid,
 p_items jsonb,
 p_amount_paid numeric,
 p_payment_method text,
 p_payment_reference text
) returns uuid
language plpgsql security definer set search_path=public
as $$
declare
 v_sale_id uuid;
 v_total numeric;
begin
 if not coalesce(public.is_store_admin(), false) then
  raise exception 'Not authorized';
 end if;
 if p_amount_paid is null or p_amount_paid < 0
    or p_amount_paid <> round(p_amount_paid,2)
    or p_amount_paid > 9999999999.99 then
  raise exception 'Invalid amount paid';
 end if;
 if p_amount_paid > 0 and (p_payment_method is null or p_payment_method not in ('Cash','UPI','Bank transfer','Cheque')) then
  raise exception 'Invalid payment method';
 end if;

 -- Existing routine handles stock locks, sale lines and stock movements.
 -- Any exception below rolls back the entire sale, including stock changes.
 v_sale_id := public.record_store_sale(p_customer_id,p_items);
 select total_amount into strict v_total from public.store_sales where id=v_sale_id;
 if p_amount_paid > v_total then
  raise exception 'Amount paid cannot exceed sale total';
 end if;

 if p_amount_paid > 0 then
  perform public.record_customer_payment(
   gen_random_uuid(),v_sale_id,p_amount_paid,p_payment_method,
   nullif(trim(p_payment_reference),'')
  );
 else
  -- Explicit credit sale: no zero-value payment record.
  perform public.confirm_store_credit(v_sale_id);
 end if;
 return v_sale_id;
end;
$$;
revoke all on function public.record_store_sale_with_payment(uuid,jsonb,numeric,text,text) from public;
grant execute on function public.record_store_sale_with_payment(uuid,jsonb,numeric,text,text) to authenticated;
commit;
