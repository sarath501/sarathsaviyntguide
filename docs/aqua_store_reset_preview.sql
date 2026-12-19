-- Read-only counts. Review and back up before considering a full reset.
select 'Customers' as record_type, count(*) as records from public.store_customers
union all select 'Products', count(*) from public.store_products
union all select 'Sales', count(*) from public.store_sales
union all select 'Sale items', count(*) from public.store_sale_items
union all select 'Stock movements', count(*) from public.store_stock_movements
union all select 'Customer payments', count(*) from public.store_customer_payments
union all select 'Legacy payments', count(*) from public.store_payments;
