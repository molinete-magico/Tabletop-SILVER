-- Ambient map tint is persisted per map and never modifies the uploaded image.
alter table public.maps
  add column if not exists lighting_color text not null default '#ffffff'
    check (lighting_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists lighting_intensity integer not null default 0
    check (lighting_intensity between 0 and 100);

-- Include lighting in revision deltas so connected players receive the same map state.
create or replace function public.record_map_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision bigint;
  v_payload jsonb;
begin
  if tg_op = 'INSERT' then
    update public.maps
      set revision = revision + 1, updated_at = now()
      where id = new.id
      returning revision into v_revision;
  else
    update public.maps
      set revision = revision + 1, updated_at = now()
      where id = new.id
      returning revision into v_revision;
  end if;

  v_payload := jsonb_build_object(
    'id', new.id,
    'name', new.name,
    'imagePath', new.image_path,
    'width', new.width,
    'height', new.height,
    'gridSize', new.grid_size,
    'gridOffsetX', new.grid_offset_x,
    'gridOffsetY', new.grid_offset_y,
    'lightingColor', new.lighting_color,
    'lightingIntensity', new.lighting_intensity
  );
  insert into public.map_events (map_id, revision, kind, entity_id, payload)
    values (new.id, v_revision, 'map.updated', new.id, v_payload);
  return new;
end;
$$;
