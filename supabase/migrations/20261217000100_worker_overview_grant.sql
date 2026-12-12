-- Phase 7 forward fix · the poster worker reads quotation_overview, a security-invoker view, so it
-- also needs SELECT on every table the view joins. quotation_sources was missing, which made every
-- worker run fail with quote_missing. Read-only; service_role still writes through RPCs only.
grant select on table public.quotation_sources to service_role;
