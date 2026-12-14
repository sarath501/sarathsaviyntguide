begin;
alter table public.store_admin_settings add column if not exists admin_user_id uuid;
do $$ begin
update public.store_admin_settings s set admin_user_id=u.id from auth.users u where s.id=true and s.admin_user_id is null and lower(u.email)='avalasarath01@gmail.com' and u.email_confirmed_at is not null;
if not exists(select 1 from public.store_admin_settings where id=true and admin_user_id is not null) then raise exception 'Original confirmed admin account required'; end if;
end $$;
create or replace function public.is_store_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.store_admin_settings where id=true and admin_user_id=auth.uid()); $$;
revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to authenticated;
commit;
