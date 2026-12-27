-- A shared session owns multiple independent maps. Existing maps become one-map sessions.
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  active_map_id uuid,
  share_token_hash text unique,
  realtime_topic text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.maps add column if not exists session_id uuid;
alter table public.maps add column if not exists sort_order integer not null default 0;

insert into public.sessions (name, active_map_id, share_token_hash, realtime_topic, created_at, updated_at)
select m.name, m.id, m.share_token_hash, replace(gen_random_uuid()::text, '-', ''), m.created_at, m.updated_at
from public.maps m where m.session_id is null;

update public.maps m set session_id = s.id
from public.sessions s where s.active_map_id = m.id and m.session_id is null;

alter table public.maps alter column session_id set not null;
alter table public.maps add constraint maps_session_id_fkey
  foreign key (session_id) references public.sessions(id) on delete cascade;
alter table public.sessions add constraint sessions_active_map_id_fkey
  foreign key (active_map_id) references public.maps(id) on delete set null;
create index if not exists maps_session_sort_idx on public.maps(session_id, sort_order, created_at, id);
create index if not exists sessions_updated_idx on public.sessions(updated_at desc);
alter table public.maps drop column if exists share_token_hash;

alter table public.sessions enable row level security;
revoke all on public.sessions from anon, authenticated;
grant all on public.sessions to service_role;

-- All map-list mutations lock the session first, preventing interleaved create/reorder/delete.
create or replace function public.create_session_map(
  p_session_id uuid, p_name text, p_image_path text, p_width integer, p_height integer,
  p_grid_size numeric, p_grid_offset_x numeric, p_grid_offset_y numeric, p_realtime_topic text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_session public.sessions;
  v_map public.maps;
  v_order integer;
begin
  select * into v_session from public.sessions where id = p_session_id for update;
  if not found then raise exception 'session_not_found' using errcode = 'P0002'; end if;
  select count(*) into v_order from public.maps where session_id = p_session_id;
  insert into public.maps (session_id, sort_order, name, image_path, width, height, grid_size, grid_offset_x, grid_offset_y, realtime_topic)
  values (p_session_id, v_order, p_name, p_image_path, p_width, p_height, p_grid_size, p_grid_offset_x, p_grid_offset_y, p_realtime_topic)
  returning * into v_map;
  update public.sessions set active_map_id = v_map.id, updated_at = now() where id = p_session_id;
  return jsonb_build_object('map', to_jsonb(v_map), 'sessionTopic', v_session.realtime_topic);
end;
$$;
revoke all on function public.create_session_map(uuid,text,text,integer,integer,numeric,numeric,numeric,text) from public, anon, authenticated;
grant execute on function public.create_session_map(uuid,text,text,integer,integer,numeric,numeric,numeric,text) to service_role;

create or replace function public.reorder_session_maps(p_session_id uuid, p_map_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_count integer; v_distinct integer;
begin
  perform 1 from public.sessions where id = p_session_id for update;
  if not found then raise exception 'session_not_found' using errcode = 'P0002'; end if;
  select count(*) into v_count from public.maps where session_id = p_session_id;
  select count(distinct id) into v_distinct from unnest(coalesce(p_map_ids, array[]::uuid[])) ids(id);
  if p_map_ids is null or cardinality(p_map_ids) <> v_count or v_distinct <> v_count then
    raise exception 'stale_map_order' using errcode = 'P0001';
  end if;
  if exists (select id from public.maps where session_id = p_session_id except select unnest(p_map_ids)) then
    raise exception 'stale_map_order' using errcode = 'P0001';
  end if;
  update public.maps m set sort_order = ordering.ordinality - 1
  from unnest(p_map_ids) with ordinality ordering(id, ordinality)
  where m.id = ordering.id and m.session_id = p_session_id;
  update public.sessions set updated_at = now() where id = p_session_id;
end;
$$;
revoke all on function public.reorder_session_maps(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_session_maps(uuid,uuid[]) to service_role;

create or replace function public.delete_map(p_map_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_map public.maps;
  v_session public.sessions;
  v_paths text[];
  v_next uuid;
  v_session_deleted boolean := false;
begin
  select * into v_map from public.maps where id = p_map_id;
  if not found then return null; end if;
  select * into v_session from public.sessions where id = v_map.session_id for update;
  if not found then raise exception 'session_not_found' using errcode = 'P0002'; end if;
  select * into v_map from public.maps where id = p_map_id and session_id = v_session.id for update;
  if not found then return null; end if;
  select coalesce(array_agg(image_path), array[]::text[]) into v_paths from public.tokens where map_id = p_map_id;
  v_paths := array_prepend(v_map.image_path, v_paths);
  if v_session.active_map_id = p_map_id then
    select id into v_next from public.maps where session_id = v_session.id and id <> p_map_id
      order by sort_order, created_at, id limit 1;
    update public.sessions set active_map_id = v_next, updated_at = now() where id = v_session.id;
  else v_next := v_session.active_map_id;
  end if;
  delete from public.maps where id = p_map_id;
  if not exists (select 1 from public.maps where session_id = v_session.id) then
    delete from public.sessions where id = v_session.id;
    v_session_deleted := true; v_next := null;
  end if;
  return jsonb_build_object('realtimeTopic',v_map.realtime_topic,'sessionId',v_session.id,
    'sessionTopic',v_session.realtime_topic,'activeMapId',v_next,'sessionDeleted',v_session_deleted,'assets',to_jsonb(v_paths));
end;
$$;
revoke all on function public.delete_map(uuid) from public, anon, authenticated;
grant execute on function public.delete_map(uuid) to service_role;
