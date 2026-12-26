-- Apply in the Supabase SQL Editor before starting the server in cloud mode.
-- Only the Glitch backend, using a server-side secret key, may use this table.
begin;
create table if not exists public.glitch_workspaces (
  guild_id text primary key check (guild_id ~ '^[0-9]{17,20}$'),
  etag uuid not null default gen_random_uuid(),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['revision', 'flows', 'runs']
    and jsonb_typeof(payload->'revision') = 'number'
    and jsonb_typeof(payload->'flows') = 'array'
    and jsonb_typeof(payload->'runs') = 'array'
  )
);
alter table public.glitch_workspaces enable row level security;
revoke all on table public.glitch_workspaces from public, anon, authenticated;
grant select, insert, update on table public.glitch_workspaces to service_role;
commit;
