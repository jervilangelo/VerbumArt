-- Phase 5 · poster templates, generated posters and private poster storage.
--
-- Contract: MASTER_PLAN §3 (poster-designer), §4 (render gates), §5 (poster_templates,
-- generated_posters, posters bucket). Rendering happens in the worker, never in the web app;
-- registering a poster is a worker-only operation (service_role, reached through the Phase 9
-- broker). Members can read posters of their workspace; nobody can write them directly.

create table public.poster_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]{1,64}$'),
  revision integer not null check (revision > 0),
  -- lib/rendering/template.ts schema version 1; validated by the application before creation.
  spec jsonb not null check (jsonb_typeof(spec) = 'object'),
  enabled boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, slug, revision),
  unique (workspace_id, id)
);
create index poster_templates_creator_idx on public.poster_templates (created_by);

create table public.generated_posters (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_id uuid not null,
  template_id uuid not null,
  branding_id uuid not null,
  match_id uuid not null,
  -- Hash of every render input; identical inputs never render twice.
  render_key text not null check (render_key ~ '^[0-9a-f]{64}$'),
  renderer_version text not null check (char_length(renderer_version) between 1 and 40),
  asset_path text not null check (char_length(asset_path) <= 256),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  qc_status text not null default 'pending' check (qc_status in ('pending', 'passed', 'review', 'failed')),
  qc_metrics jsonb not null default '{}'::jsonb check (jsonb_typeof(qc_metrics) = 'object'),
  created_at timestamptz not null default now(),
  unique (workspace_id, render_key),
  unique (workspace_id, id),
  foreign key (workspace_id, run_id) references public.pipeline_runs (workspace_id, id),
  foreign key (workspace_id, template_id) references public.poster_templates (workspace_id, id),
  foreign key (workspace_id, branding_id) references public.branding_configs (workspace_id, id),
  foreign key (workspace_id, match_id) references public.artwork_matches (workspace_id, id),
  check (asset_path like workspace_id::text || '/%')
);
create index generated_posters_run_idx on public.generated_posters (workspace_id, run_id);
create index generated_posters_created_idx on public.generated_posters (workspace_id, created_at desc);
create index generated_posters_template_idx on public.generated_posters (workspace_id, template_id);
create index generated_posters_branding_idx on public.generated_posters (workspace_id, branding_id);
create index generated_posters_match_idx on public.generated_posters (workspace_id, match_id);

alter table public.poster_templates enable row level security;
alter table public.generated_posters enable row level security;

revoke all on table public.poster_templates, public.generated_posters from anon, authenticated;
grant select on table public.poster_templates, public.generated_posters to authenticated;
-- The worker reads what it registered. Explicit, so local (no auto-exposure) and hosted projects agree.
grant select on table public.poster_templates, public.generated_posters to service_role;

create policy poster_templates_select on public.poster_templates for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));
create policy generated_posters_select on public.generated_posters for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

-- Every workspace gets the independently styled fixture template while pilot references are
-- pending (§11 Phase 5). Mirrors FIXTURE_SQUARE_V1 in lib/rendering/template.ts.
create function private.fixture_template_spec()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{
    "schemaVersion": 1, "id": "fixture-square", "revision": 1,
    "size": {"width": 1080, "height": 1080}, "safeArea": 54,
    "regions": {"quote": {"x": 108, "y": 162, "width": 864, "height": 610},
                "attribution": {"x": 108, "y": 812, "width": 864, "height": 110}},
    "typography": {
      "quote": {"font": "source-serif-4", "style": "italic", "weight": 400, "startPx": 64, "floorPx": 36, "lineHeight": 1.25, "align": "center"},
      "attribution": {"font": "source-sans-3", "style": "normal", "weight": 600, "startPx": 30, "floorPx": 24, "lineHeight": 1.3, "align": "center"}},
    "overlay": {"maxOpacity": 0.72, "step": 0.04},
    "minContrast": 4.5,
    "watermark": {"sizePx": 22, "marginPx": 60}
  }'::jsonb;
$$;

create function private.create_default_templates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.poster_templates (workspace_id, slug, revision, spec)
  values (new.id, 'fixture-square', 1, private.fixture_template_spec())
  on conflict (workspace_id, slug, revision) do nothing;
  return new;
end;
$$;

create trigger workspaces_default_templates
  after insert on public.workspaces
  for each row execute function private.create_default_templates();

insert into public.poster_templates (workspace_id, slug, revision, spec)
select id, 'fixture-square', 1, private.fixture_template_spec() from public.workspaces
on conflict (workspace_id, slug, revision) do nothing;

-- Private poster storage: members read their workspace's prefix; there is no write policy for
-- users at all. The worker writes through scoped signed uploads issued by the broker.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posters', 'posters', false, 10485760, array['image/png'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "posters: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'posters' and private.has_role(private.object_workspace(name), 'viewer'));

/**
 * Registers a rendered poster (worker only). Re-checks what it stores: the artwork match must have
 * passed with eligible rights, the template and branding must belong to the workspace, the object
 * must sit under the workspace prefix, and the manifest must describe exactly this output.
 */
create function public.register_generated_poster(
  p_workspace_id uuid,
  p_run_id uuid,
  p_template_id uuid,
  p_branding_id uuid,
  p_match_id uuid,
  p_render_key text,
  p_renderer_version text,
  p_asset_path text,
  p_sha256 text,
  p_width integer,
  p_height integer,
  p_manifest jsonb
)
returns public.generated_posters
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poster public.generated_posters;
  v_spec jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    perform private.api_error(403, 'worker_only', 'Only the rendering worker registers posters.');
  end if;

  select * into v_poster from public.generated_posters where workspace_id = p_workspace_id and render_key = p_render_key;
  if found then
    return v_poster;
  end if;

  if not exists (
    select 1 from public.artwork_matches m
    join public.artwork_licenses l on l.workspace_id = m.workspace_id and l.id = m.license_id
    where m.workspace_id = p_workspace_id and m.id = p_match_id and m.passed and l.eligibility = 'eligible'
  ) then
    perform private.api_error(422, 'match_not_usable', 'Only a passing match with eligible rights can be rendered.');
  end if;
  select spec into v_spec from public.poster_templates where workspace_id = p_workspace_id and id = p_template_id;
  if v_spec is null then
    perform private.api_error(422, 'template_not_found', 'Unknown template for this workspace.');
  end if;
  if not exists (select 1 from public.branding_configs where workspace_id = p_workspace_id and id = p_branding_id) then
    perform private.api_error(422, 'branding_not_found', 'Unknown branding revision for this workspace.');
  end if;
  if p_asset_path is null or p_asset_path not like p_workspace_id::text || '/%' or p_asset_path like '%..%' then
    perform private.api_error(422, 'invalid_path', 'Poster objects live under the workspace prefix.');
  end if;
  if p_width is distinct from (v_spec #>> '{size,width}')::integer or p_height is distinct from (v_spec #>> '{size,height}')::integer then
    perform private.api_error(422, 'size_mismatch', 'The poster does not match the template size.');
  end if;
  if coalesce((p_manifest ->> 'schemaVersion')::integer, 0) <> 1
     or p_manifest #>> '{output,sha256}' is distinct from p_sha256
     or (p_manifest #>> '{output,width}')::integer is distinct from p_width
     or (p_manifest #>> '{output,height}')::integer is distinct from p_height
     or coalesce((p_manifest ->> 'networkRequests')::integer, -1) <> 0 then
    perform private.api_error(422, 'manifest_mismatch', 'The manifest does not describe this output.');
  end if;

  insert into public.generated_posters (
    workspace_id, run_id, template_id, branding_id, match_id, render_key, renderer_version, asset_path,
    sha256, width, height, manifest, qc_status
  ) values (
    p_workspace_id, p_run_id, p_template_id, p_branding_id, p_match_id, p_render_key, p_renderer_version, p_asset_path,
    p_sha256, p_width, p_height, p_manifest, 'pending'
  )
  returning * into v_poster;

  perform private.audit(p_workspace_id, 'poster.rendered', 'info',
    jsonb_build_object('posterId', v_poster.id, 'sha256', p_sha256, 'status', p_manifest ->> 'status'));
  return v_poster;
end;
$$;

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.proname <> 'readiness_probe'
  loop
    execute format('revoke all on function %s from public, anon', r.fn);
    execute format('grant execute on function %s to authenticated, service_role', r.fn);
  end loop;
end;
$$;

revoke execute on function private.create_default_templates() from authenticated;
-- Worker-only: not even signed-in members may call it.
revoke execute on function public.register_generated_poster(uuid, uuid, uuid, uuid, uuid, text, text, text, text, integer, integer, jsonb) from authenticated;
