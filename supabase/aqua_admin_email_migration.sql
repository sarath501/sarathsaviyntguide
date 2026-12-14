begin;
do $$
begin
 if not exists (select 1 from auth.users where lower(email) = 'sraqua34333@gmail.com' and email_confirmed_at is not null) then
  raise exception 'Create and confirm the new administrator Auth account before running this migration';
 end if;
 update public.store_admin_settings set admin_email = 'sraqua34333@gmail.com' where id = true;
 if not found then raise exception 'Store admin settings row missing'; end if;
end $$;
commit;
