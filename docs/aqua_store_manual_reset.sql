-- MANUAL, DESTRUCTIVE RESET — NOT A MIGRATION.
-- Run only in the SR Aqua Needs database, after exporting/backing up business records.
-- This deletes ALL customer, product, transaction, stock-movement, and payment records,
-- including real data and outstanding balances. It does NOT delete administrator
-- settings, auth users, database schema, policies, functions, or unrelated portal data.
-- Do not run while anyone is recording sales or payments.
--
-- First run the read-only counts query in docs/aqua_store_reset_preview.sql.
-- If you have reviewed the counts and want ALL business records permanently removed,
-- uncomment the SET LOCAL confirmation line below before running the complete script.
begin;

-- SET LOCAL sr_aqua.confirm_reset = 'DELETE ALL SR AQUA BUSINESS DATA';

do $$
begin
 if current_setting('sr_aqua.confirm_reset',true) is distinct from 'DELETE ALL SR AQUA BUSINESS DATA' then
  raise exception 'Reset blocked: review backup and counts, then explicitly uncomment the confirmation line.';
 end if;
end $$;

-- Explicit tables only. RESTRICT (default) prevents deletion through unexpected foreign keys.
truncate table
 public.store_customer_payments,
 public.store_payments,
 public.store_stock_movements,
 public.store_sale_items,
 public.store_sales,
 public.store_customers,
 public.store_products
 restrict;

commit;

-- Confirm that business tables are empty. Refresh the website afterward.
select 'Customers' as record_type, count(*) as remaining from public.store_customers
union all select 'Products', count(*) from public.store_products
union all select 'Sales', count(*) from public.store_sales
union all select 'Sale items', count(*) from public.store_sale_items
union all select 'Stock movements', count(*) from public.store_stock_movements
union all select 'Customer payments', count(*) from public.store_customer_payments
union all select 'Legacy payments', count(*) from public.store_payments;
