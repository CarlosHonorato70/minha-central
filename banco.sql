-- Minha Central: banco da sincronização. Pode ser executado mais de uma vez.
create table if not exists public.registros (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  tipo text not null check (char_length(tipo) between 1 and 40),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) <= 200000),
  excluido boolean not null default false,
  alterado_em timestamptz not null,
  recebido_em timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists registros_recebidos on public.registros (user_id, recebido_em, id);

alter table public.registros enable row level security;
revoke all on public.registros from anon, authenticated;
grant select, insert, update, delete on public.registros to authenticated;

drop policy if exists registros_ver on public.registros;
drop policy if exists registros_criar on public.registros;
drop policy if exists registros_mudar on public.registros;
drop policy if exists registros_apagar on public.registros;
create policy registros_ver on public.registros for select to authenticated using ((select auth.uid()) = user_id);
create policy registros_criar on public.registros for insert to authenticated with check ((select auth.uid()) = user_id);
create policy registros_mudar on public.registros for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy registros_apagar on public.registros for delete to authenticated using ((select auth.uid()) = user_id);

-- Vale sempre a alteração mais recente; a hora de chegada é do servidor.
create or replace function public.registros_antes() returns trigger language plpgsql set search_path = '' as $f$
begin
  if tg_op = 'UPDATE' and new.alterado_em <= old.alterado_em then return null; end if;
  new.recebido_em := clock_timestamp();
  return new;
end $f$;
revoke all on function public.registros_antes() from public, anon, authenticated;
drop trigger if exists registros_antes on public.registros;
create trigger registros_antes before insert or update on public.registros for each row execute function public.registros_antes();

-- Fotos: pasta com o id da pessoa, sem acesso público.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists fotos_ver on storage.objects;
drop policy if exists fotos_criar on storage.objects;
drop policy if exists fotos_mudar on storage.objects;
drop policy if exists fotos_apagar on storage.objects;
create policy fotos_ver on storage.objects for select to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy fotos_criar on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy fotos_mudar on storage.objects for update to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy fotos_apagar on storage.objects for delete to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- A pessoa pode excluir a própria conta; os registros saem junto (on delete cascade).
create or replace function public.apagar_conta() returns void language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  delete from auth.users where id = auth.uid();
end $f$;
revoke all on function public.apagar_conta() from public, anon, authenticated;
grant execute on function public.apagar_conta() to authenticated;

select
  has_function_privilege('anon', 'public.apagar_conta()', 'execute') as anonimo_apaga,
  has_function_privilege('authenticated', 'public.apagar_conta()', 'execute') as pessoa_apaga,
  (select relrowsecurity from pg_class where oid = 'public.registros'::regclass) as rls,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'registros') as regras_registros,
  (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'fotos\_%') as regras_fotos,
  (select public from storage.buckets where id = 'fotos') as fotos_publicas,
  has_table_privilege('anon', 'public.registros', 'select') as anonimo_le;
