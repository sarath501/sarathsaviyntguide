begin;
do $$ begin
if not exists(select 1 from auth.users where lower(email)='avalasarath01@gmail.com' and email_confirmed_at is not null) then raise exception 'Original administrator account must exist and be confirmed'; end if;
update public.store_admin_settings set admin_email='avalasarath01@gmail.com' where id=true;
if not found then raise exception 'Admin settings missing'; end if;
end $$;
commit;
