create table if not exists public.map_fog (
  map_id uuid primary key references public.maps(id) on delete cascade,
  hidden_cells jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.map_fog enable row level security;
revoke all on table public.map_fog from anon, authenticated;
grant all on table public.map_fog to service_role;
