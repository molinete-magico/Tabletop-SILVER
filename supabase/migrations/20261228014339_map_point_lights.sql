alter table public.maps
  add column if not exists point_lights jsonb not null default '[]'::jsonb
  check (jsonb_typeof(point_lights) = 'array' and jsonb_array_length(point_lights) <= 32);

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
  update public.maps
    set revision = revision + 1, updated_at = now()
    where id = new.id
    returning revision into v_revision;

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
    'lightingIntensity', new.lighting_intensity,
    'pointLights', new.point_lights
  );
  insert into public.map_events (map_id, revision, kind, entity_id, payload)
    values (new.id, v_revision, 'map.updated', new.id, v_payload);
  return new;
end;
$$;

drop trigger if exists maps_record_event_update on public.maps;
create trigger maps_record_event_update
after update of name, grid_size, grid_offset_x, grid_offset_y, lighting_color, lighting_intensity, point_lights
on public.maps
for each row execute function public.record_map_event();
