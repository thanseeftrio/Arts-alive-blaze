-- Arts alive — Blaze 8.0 (Faded Papyrus) Supabase Migration
-- Applied to project: eeantqytjlswoshcxfen

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admin_config (
  id text primary key default 'default',
  secret_hash text not null,
  updated_at timestamptz not null default now()
);

alter table private.admin_config enable row level security;

insert into private.admin_config (id, secret_hash)
values ('default', extensions.crypt('blaze8', extensions.gen_salt('bf')))
on conflict (id) do nothing;

create table if not exists public.fest_state (
  id text primary key default 'blaze-8',
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.fest_state enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.fest_state to anon, authenticated;
revoke insert, update, delete on public.fest_state from anon, authenticated;

drop policy if exists "Public can read fest_state" on public.fest_state;
create policy "Public can read fest_state"
  on public.fest_state
  for select
  to anon, authenticated
  using (true);

create or replace function public.upsert_fest_state(
  p_passcode text,
  p_expected_hash text,
  p_state jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_hash text;
begin
  select secret_hash into v_hash
  from private.admin_config
  where id = 'default';

  if v_hash is null or extensions.crypt(coalesce(trim(p_passcode), ''), v_hash) <> v_hash then
    raise exception 'Incorrect organizer passcode';
  end if;

  insert into public.fest_state (id, state, updated_at)
  values ('blaze-8', p_state, now())
  on conflict (id) do update
    set state = excluded.state,
        updated_at = now();

  return jsonb_build_object('ok', true, 'updated_at', now());
end;
$$;

grant execute on function public.upsert_fest_state(text, text, jsonb) to anon, authenticated;

create or replace function public.verify_fest_passcode(p_passcode text)
returns boolean
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_hash text;
begin
  select secret_hash into v_hash
  from private.admin_config
  where id = 'default';

  if v_hash is null then
    return false;
  end if;

  return extensions.crypt(coalesce(trim(p_passcode), ''), v_hash) = v_hash;
end;
$$;

grant execute on function public.verify_fest_passcode(text) to anon, authenticated;
