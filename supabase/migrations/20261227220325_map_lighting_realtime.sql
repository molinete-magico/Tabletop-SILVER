drop trigger if exists maps_record_event_update on public.maps;
create trigger maps_record_event_update
after update of name, grid_size, grid_offset_x, grid_offset_y, lighting_color, lighting_intensity
on public.maps
for each row execute function public.record_map_event();
