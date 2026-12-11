-- Phase 1 · readiness probe
--
-- GET /api/v1/health/ready calls this function through the Data API with the publishable key
-- (MASTER_PLAN §8). A successful call proves that the API gateway, PostgREST and Postgres all answer.
-- It reads no tenant data, takes no arguments and returns a constant.

create function public.readiness_probe()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select true;
$$;

comment on function public.readiness_probe() is
  'VerbumArt readiness probe. Returns true when the Data API can reach Postgres. Exposes no data.';

-- Functions are executable by PUBLIC by default. Revoke that and grant only the API roles.
revoke all on function public.readiness_probe() from public;
grant execute on function public.readiness_probe() to anon, authenticated, service_role;
