-- Phase 2 · identity, workspaces, roles, invitations, branding revisions, asset uploads and audit.
--
-- Contract: MASTER_PLAN §5 (tables, policy shorthand) and §9 (security).
-- Principles applied throughout:
--   * Deny by default. Every table enables RLS and revokes all grants from anon and authenticated;
--     authenticated receives SELECT only, filtered by policies. No direct writes.
--   * Writes go through SECURITY DEFINER RPCs that derive the caller from auth.uid(), lock the
--     workspace row, check role, current state and tenant, and append an audit record.
--   * Definer functions pin `search_path = ''` and fully qualify every relation.
--   * RPC failures use PostgREST status codes (SQLSTATE PTnnn), with a stable snake_case code in
--     MESSAGE and human text in DETAIL. lib/http/errors.ts maps them to the §8 error envelope.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
-- RLS policies evaluate private helpers with the caller's privileges, so API roles need USAGE.
-- The schema is not exposed through the Data API, and only the helpers below are executable.
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------------------------

create function private.api_error(p_status integer, p_code text, p_detail text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  raise exception using errcode = 'PT' || p_status::text, message = p_code, detail = p_detail;
end;
$$;

create function private.role_rank(p_role text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_role when 'viewer' then 1 when 'editor' then 2 when 'admin' then 3 when 'owner' then 4 else 0 end;
$$;

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function private.is_valid_timezone(p_timezone text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_timezone is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone);
$$;

create function private.is_hex_color(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'string' and (p_value #>> '{}') ~ '^#[0-9A-Fa-f]{6}$';
$$;

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  locale text not null default 'en' check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 512),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0)
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  timezone text not null default 'UTC' check (char_length(timezone) <= 64),
  policy jsonb not null default '{}'::jsonb check (jsonb_typeof(policy) = 'object'),
  policy_version integer not null default 1 check (policy_version > 0),
  active_branding_id uuid,
  disabled_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0)
);
create index workspaces_active_idx on public.workspaces (id) where deleted_at is null;

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('viewer', 'editor', 'admin', 'owner')),
  -- Publisher capability (§5 "P") is granted separately to editors; admins and owners hold it implicitly.
  can_publish boolean not null default false check (not can_publish or role = 'editor'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (workspace_id, user_id),
  unique (workspace_id, id)
);
create index workspace_members_user_idx on public.workspace_members (user_id, workspace_id);

create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email_digest text not null check (email_digest ~ '^[0-9a-f]{64}$'),
  email_hint text not null check (char_length(email_hint) between 3 and 120),
  token_digest text not null unique check (token_digest ~ '^[0-9a-f]{64}$'),
  role text not null check (role in ('viewer', 'editor', 'admin', 'owner')),
  can_publish boolean not null default false check (not can_publish or role = 'editor'),
  expires_at timestamptz not null default now() + interval '7 days',
  inviter_id uuid references public.profiles (id) on delete set null,
  consumed_at timestamptz,
  consumed_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  check (consumed_at is null or revoked_at is null)
);
create index workspace_invites_active_idx on public.workspace_invites (workspace_id, email_digest)
  where consumed_at is null and revoked_at is null;
create index workspace_invites_inviter_idx on public.workspace_invites (inviter_id);
create index workspace_invites_consumer_idx on public.workspace_invites (consumed_by);

create table public.asset_uploads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  purpose text not null check (purpose in ('logo')),
  content_type text not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 2097152),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  object_path text not null unique check (char_length(object_path) <= 256),
  status text not null default 'pending' check (status in ('pending', 'uploaded', 'rejected')),
  reserved_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '2 hours',
  uploaded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  check ((status = 'uploaded') = (uploaded_at is not null))
);
create index asset_uploads_workspace_idx on public.asset_uploads (workspace_id, created_at desc);
create index asset_uploads_reserver_idx on public.asset_uploads (reserved_by);

create table public.branding_configs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  revision integer not null check (revision > 0),
  palette jsonb not null check (jsonb_typeof(palette) = 'object'),
  typography jsonb not null check (jsonb_typeof(typography) = 'object'),
  logo_upload_id uuid,
  logo_path text,
  watermark jsonb not null default '{}'::jsonb check (jsonb_typeof(watermark) = 'object'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, revision),
  unique (workspace_id, id),
  foreign key (workspace_id, logo_upload_id) references public.asset_uploads (workspace_id, id),
  check ((logo_upload_id is null) = (logo_path is null))
);
create index branding_configs_creator_idx on public.branding_configs (created_by);
create index branding_configs_logo_idx on public.branding_configs (workspace_id, logo_upload_id);

-- The active revision must belong to the same workspace (tenant-safe composite FK).
alter table public.workspaces
  add constraint workspaces_active_branding_fk
  foreign key (id, active_branding_id) references public.branding_configs (workspace_id, id);

create table public.execution_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role text check (actor_role is null or actor_role in ('viewer', 'editor', 'admin', 'owner')),
  event text not null check (event ~ '^[a-z]+(\.[a-z_]+)+$'),
  level text not null default 'info' check (level in ('debug', 'info', 'warn', 'error', 'security')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  trace_id text check (trace_id is null or char_length(trace_id) <= 64),
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create index execution_logs_workspace_time_idx on public.execution_logs (workspace_id, created_at desc);
create index execution_logs_actor_idx on public.execution_logs (actor_id);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger workspaces_touch before update on public.workspaces
  for each row execute function private.touch_updated_at();
create trigger workspace_members_touch before update on public.workspace_members
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------------
-- Authorization helpers (hardened definer functions; §5 "active membership lookup")
-- ---------------------------------------------------------------------------------------------

create function private.member_role(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.workspace_id = p_workspace_id
    and m.user_id = (select auth.uid())
    and w.deleted_at is null;
$$;

create function private.has_role(p_workspace_id uuid, p_min_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.role_rank(private.member_role(p_workspace_id)) >= private.role_rank(p_min_role), false);
$$;

-- §5 "P": publisher capability = editors with the separate grant, plus admins and owners.
create function private.has_publish_capability(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select m.role in ('admin', 'owner') or (m.role = 'editor' and m.can_publish)
    from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id
    where m.workspace_id = p_workspace_id and m.user_id = (select auth.uid()) and w.deleted_at is null
  ), false);
$$;

create function private.shares_workspace(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
    join public.workspaces w on w.id = mine.workspace_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = p_user_id
      and w.deleted_at is null
  );
$$;

-- Storage object names are `<workspace uuid>/<entity uuid>/<hash>.<ext>`.
create function private.object_workspace(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

create function private.can_upload_reserved(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.asset_uploads u
    where u.object_path = p_name
      and u.status = 'pending'
      and u.reserved_by = (select auth.uid())
      and u.expires_at > now()
      and private.has_role(u.workspace_id, 'editor')
  );
$$;

-- Fresh verified identity for ownership, credential and deletion actions (§2): the most recent
-- authentication method recorded in the JWT `amr` claim must be newer than p_max_age.
create function private.assert_fresh_session(p_max_age interval)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_latest bigint;
begin
  select max((entry ->> 'timestamp')::bigint) into v_latest
  from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) entry;

  if v_latest is null or to_timestamp(v_latest) < now() - p_max_age then
    perform private.api_error(403, 'reauthentication_required', 'Sign in again to confirm this action.');
  end if;
end;
$$;

create function private.require_user()
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform private.api_error(401, 'unauthenticated', 'Sign in to continue.');
  end if;
  return v_uid;
end;
$$;

-- Locks the workspace row (serializing membership and policy changes) and returns the caller's
-- role. Unknown or invisible workspaces are indistinguishable: both raise 404 (§8).
create function private.lock_workspace_for(p_workspace_id uuid, p_min_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  perform private.require_user();
  perform 1 from public.workspaces where id = p_workspace_id and deleted_at is null for update;
  v_role := private.member_role(p_workspace_id);
  if v_role is null then
    perform private.api_error(404, 'workspace_not_found', 'No such workspace.');
  end if;
  if private.role_rank(v_role) < private.role_rank(p_min_role) then
    perform private.api_error(403, 'insufficient_role', 'Your role does not allow this action.');
  end if;
  return v_role;
end;
$$;

create function private.audit(
  p_workspace_id uuid,
  p_event text,
  p_level text,
  p_details jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.execution_logs (workspace_id, actor_id, actor_role, event, level, details)
  values (p_workspace_id, auth.uid(), private.member_role(p_workspace_id), p_event, p_level, coalesce(p_details, '{}'::jsonb));
$$;

create function private.digest_hex(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(convert_to(p_value, 'UTF8'), 'sha256'), 'hex');
$$;

-- Workspace poster branding. Font identifiers are restricted to bundled OFL families until the
-- Phase 5 renderer adds licensed font uploads.
create function private.is_valid_branding(p_palette jsonb, p_typography jsonb, p_watermark jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_fonts constant text[] := array['source-serif-4', 'source-sans-3', 'eb-garamond', 'libre-baskerville', 'lora', 'cormorant-garamond'];
  v_positions constant text[] := array['none', 'bottom-right', 'bottom-left', 'top-right', 'top-left'];
begin
  -- Each check runs in order, so key inspection never sees a non-object.
  if coalesce(jsonb_typeof(p_palette), '') <> 'object'
     or coalesce(jsonb_typeof(p_typography), '') <> 'object'
     or coalesce(jsonb_typeof(p_watermark), '') <> 'object' then
    return false;
  end if;

  if exists (select 1 from jsonb_object_keys(p_palette) k where k not in ('ink', 'paper', 'accent'))
     or not private.is_hex_color(p_palette -> 'ink')
     or not private.is_hex_color(p_palette -> 'paper')
     or (p_palette ? 'accent' and not private.is_hex_color(p_palette -> 'accent')) then
    return false;
  end if;

  if exists (select 1 from jsonb_object_keys(p_typography) k where k not in ('quote', 'attribution'))
     or not coalesce((p_typography ->> 'quote') = any (v_fonts), false)
     or not coalesce((p_typography ->> 'attribution') = any (v_fonts), false) then
    return false;
  end if;

  if exists (select 1 from jsonb_object_keys(p_watermark) k where k not in ('text', 'position')) then
    return false;
  end if;
  if p_watermark ? 'text' and jsonb_typeof(p_watermark -> 'text') <> 'null'
     and (jsonb_typeof(p_watermark -> 'text') <> 'string' or char_length(p_watermark ->> 'text') not between 1 and 80) then
    return false;
  end if;
  if p_watermark ? 'position'
     and (jsonb_typeof(p_watermark -> 'position') <> 'string' or not (p_watermark ->> 'position') = any (v_positions)) then
    return false;
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Profiles are created with the auth user
-- ---------------------------------------------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Member'
    ), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------------------------
-- Row level security and grants
-- ---------------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;
alter table public.asset_uploads enable row level security;
alter table public.branding_configs enable row level security;
alter table public.execution_logs enable row level security;

revoke all on table
  public.profiles, public.workspaces, public.workspace_members, public.workspace_invites,
  public.asset_uploads, public.branding_configs, public.execution_logs
from anon, authenticated;

grant select on table
  public.profiles, public.workspaces, public.workspace_members, public.asset_uploads,
  public.branding_configs, public.execution_logs
to authenticated;

-- Invite tokens and email digests never leave the database.
grant select (id, workspace_id, email_hint, role, can_publish, expires_at, inviter_id, consumed_at, revoked_at, created_at)
  on table public.workspace_invites to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_workspace(id));

create policy workspaces_select on public.workspaces for select to authenticated
  using (private.has_role(id, 'viewer'));

create policy workspace_members_select on public.workspace_members for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

create policy workspace_invites_select on public.workspace_invites for select to authenticated
  using (private.has_role(workspace_id, 'admin'));

create policy asset_uploads_select on public.asset_uploads for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

create policy branding_configs_select on public.branding_configs for select to authenticated
  using (private.has_role(workspace_id, 'viewer'));

create policy execution_logs_select on public.execution_logs for select to authenticated
  using (private.has_role(workspace_id, 'admin'));

-- ---------------------------------------------------------------------------------------------
-- RPCs: profile
-- ---------------------------------------------------------------------------------------------

create function public.update_profile(p_display_name text, p_locale text, p_expected_version integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_profile public.profiles;
begin
  if p_display_name is null or char_length(btrim(p_display_name)) not between 1 and 80 then
    perform private.api_error(422, 'invalid_display_name', 'Display name must be 1 to 80 characters.');
  end if;
  if p_locale is null or p_locale !~ '^[a-z]{2,3}(-[A-Z]{2})?$' then
    perform private.api_error(422, 'invalid_locale', 'Locale must look like "en" or "en-PH".');
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    perform private.api_error(404, 'profile_not_found', 'No profile for this account.');
  end if;
  if v_profile.version <> p_expected_version then
    perform private.api_error(409, 'version_conflict', 'The profile changed since it was loaded.');
  end if;

  update public.profiles
  set display_name = btrim(p_display_name), locale = p_locale, version = version + 1
  where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: workspaces
-- ---------------------------------------------------------------------------------------------

create function public.create_workspace(p_name text, p_slug text, p_timezone text)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_workspace public.workspaces;
  v_branding_id uuid;
  v_owned integer;
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then
    perform private.api_error(422, 'invalid_name', 'Name must be 1 to 80 characters.');
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$' then
    perform private.api_error(422, 'invalid_slug', 'Use 3 to 48 lowercase letters, digits and hyphens.');
  end if;
  if not private.is_valid_timezone(p_timezone) then
    perform private.api_error(422, 'invalid_timezone', 'Choose an IANA time zone such as Asia/Manila.');
  end if;

  select count(*) into v_owned
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = v_uid and m.role = 'owner' and w.deleted_at is null;
  if v_owned >= 10 then
    perform private.api_error(429, 'workspace_limit', 'You can own at most 10 workspaces.');
  end if;

  begin
    insert into public.workspaces (name, slug, timezone)
    values (btrim(p_name), p_slug, p_timezone)
    returning * into v_workspace;
  exception when unique_violation then
    perform private.api_error(409, 'slug_taken', 'That address is already in use.');
  end;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace.id, v_uid, 'owner');

  insert into public.branding_configs (workspace_id, revision, palette, typography, watermark, created_by)
  values (
    v_workspace.id, 1,
    '{"ink": "#201D18", "paper": "#F3ECDD"}'::jsonb,
    '{"quote": "source-serif-4", "attribution": "source-sans-3"}'::jsonb,
    '{"position": "none"}'::jsonb,
    v_uid
  )
  returning id into v_branding_id;

  update public.workspaces set active_branding_id = v_branding_id
  where id = v_workspace.id
  returning * into v_workspace;

  perform private.audit(v_workspace.id, 'workspace.created', 'info', jsonb_build_object('slug', v_workspace.slug));
  return v_workspace;
end;
$$;

create function public.update_workspace(
  p_workspace_id uuid,
  p_expected_version integer,
  p_name text,
  p_timezone text
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace public.workspaces;
begin
  perform private.lock_workspace_for(p_workspace_id, 'admin');

  if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then
    perform private.api_error(422, 'invalid_name', 'Name must be 1 to 80 characters.');
  end if;
  if not private.is_valid_timezone(p_timezone) then
    perform private.api_error(422, 'invalid_timezone', 'Choose an IANA time zone such as Asia/Manila.');
  end if;

  select * into v_workspace from public.workspaces where id = p_workspace_id;
  if v_workspace.version <> p_expected_version then
    perform private.api_error(409, 'version_conflict', 'The workspace changed since it was loaded.');
  end if;

  update public.workspaces
  set name = btrim(p_name), timezone = p_timezone, version = version + 1
  where id = p_workspace_id
  returning * into v_workspace;

  perform private.audit(p_workspace_id, 'workspace.updated', 'info',
    jsonb_build_object('name', v_workspace.name, 'timezone', v_workspace.timezone));
  return v_workspace;
end;
$$;

create function public.delete_workspace(p_workspace_id uuid, p_confirm_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
begin
  perform private.lock_workspace_for(p_workspace_id, 'owner');
  perform private.assert_fresh_session(interval '10 minutes');

  select slug into v_slug from public.workspaces where id = p_workspace_id;
  if p_confirm_slug is distinct from v_slug then
    perform private.api_error(422, 'confirmation_mismatch', 'Type the workspace address exactly to confirm.');
  end if;

  perform private.audit(p_workspace_id, 'workspace.deleted', 'security', jsonb_build_object('slug', v_slug));

  update public.workspace_invites
  set revoked_at = now()
  where workspace_id = p_workspace_id and consumed_at is null and revoked_at is null;

  -- Soft deletion hides the workspace immediately. Purge after the 30-day recovery window is a
  -- scheduled job (Phase 9).
  update public.workspaces
  set deleted_at = now(), disabled_at = coalesce(disabled_at, now()), version = version + 1
  where id = p_workspace_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: members
-- ---------------------------------------------------------------------------------------------

create function public.update_member(
  p_member_id uuid,
  p_role text,
  p_can_publish boolean,
  p_expected_version integer
)
returns public.workspace_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.workspace_members;
  v_actor_role text;
  v_owners integer;
begin
  perform private.require_user();
  select workspace_id into v_target.workspace_id from public.workspace_members where id = p_member_id;
  if v_target.workspace_id is null then
    perform private.api_error(404, 'member_not_found', 'No such member.');
  end if;

  v_actor_role := private.lock_workspace_for(v_target.workspace_id, 'admin');

  select * into v_target from public.workspace_members where id = p_member_id;
  if v_target.version <> p_expected_version then
    perform private.api_error(409, 'version_conflict', 'The member changed since it was loaded.');
  end if;
  if p_role is null or p_role not in ('viewer', 'editor', 'admin', 'owner') then
    perform private.api_error(422, 'invalid_role', 'Role must be viewer, editor, admin or owner.');
  end if;
  if coalesce(p_can_publish, false) and p_role <> 'editor' then
    perform private.api_error(422, 'invalid_publisher', 'Only editors receive a separate publishing grant.');
  end if;

  -- Admins manage lower roles only and cannot grant admin or owner. Owners manage everyone.
  if v_actor_role <> 'owner'
     and (private.role_rank(v_target.role) >= private.role_rank('admin')
          or private.role_rank(p_role) >= private.role_rank('admin')) then
    perform private.api_error(403, 'role_escalation', 'Only an owner can manage admins and owners.');
  end if;

  if v_target.role = 'owner' and p_role <> 'owner' then
    select count(*) into v_owners from public.workspace_members
    where workspace_id = v_target.workspace_id and role = 'owner';
    if v_owners <= 1 then
      perform private.api_error(409, 'last_owner', 'A workspace must keep at least one owner.');
    end if;
  end if;

  update public.workspace_members
  set role = p_role, can_publish = coalesce(p_can_publish, false), version = version + 1
  where id = p_member_id
  returning * into v_target;

  perform private.audit(v_target.workspace_id, 'member.role_changed', 'security',
    jsonb_build_object('memberId', v_target.id, 'userId', v_target.user_id, 'role', v_target.role, 'canPublish', v_target.can_publish));
  return v_target;
end;
$$;

create function public.remove_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_target public.workspace_members;
  v_actor_role text;
  v_owners integer;
begin
  select workspace_id into v_target.workspace_id from public.workspace_members where id = p_member_id;
  if v_target.workspace_id is null then
    perform private.api_error(404, 'member_not_found', 'No such member.');
  end if;

  v_actor_role := private.lock_workspace_for(v_target.workspace_id, 'viewer');
  select * into v_target from public.workspace_members where id = p_member_id;

  if v_target.user_id <> v_uid then
    if private.role_rank(v_actor_role) < private.role_rank('admin') then
      perform private.api_error(403, 'insufficient_role', 'Your role does not allow this action.');
    end if;
    if v_actor_role <> 'owner' and private.role_rank(v_target.role) >= private.role_rank('admin') then
      perform private.api_error(403, 'role_escalation', 'Only an owner can remove admins and owners.');
    end if;
  end if;

  if v_target.role = 'owner' then
    select count(*) into v_owners from public.workspace_members
    where workspace_id = v_target.workspace_id and role = 'owner';
    if v_owners <= 1 then
      perform private.api_error(409, 'last_owner', 'A workspace must keep at least one owner.');
    end if;
  end if;

  perform private.audit(v_target.workspace_id,
    case when v_target.user_id = v_uid then 'member.left' else 'member.removed' end, 'security',
    jsonb_build_object('memberId', v_target.id, 'userId', v_target.user_id, 'role', v_target.role));

  delete from public.workspace_members where id = p_member_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: invitations
-- ---------------------------------------------------------------------------------------------

create function public.create_invite(
  p_workspace_id uuid,
  p_email text,
  p_role text,
  p_can_publish boolean
)
returns table (invite_id uuid, token text, expires_at timestamptz, email_hint text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_role text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text;
  v_active integer;
  v_invite public.workspace_invites;
begin
  v_actor_role := private.lock_workspace_for(p_workspace_id, 'admin');

  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform private.api_error(422, 'invalid_email', 'Enter a valid email address.');
  end if;
  if p_role is null or p_role not in ('viewer', 'editor', 'admin', 'owner') then
    perform private.api_error(422, 'invalid_role', 'Role must be viewer, editor, admin or owner.');
  end if;
  if coalesce(p_can_publish, false) and p_role <> 'editor' then
    perform private.api_error(422, 'invalid_publisher', 'Only editors receive a separate publishing grant.');
  end if;
  if v_actor_role <> 'owner' and private.role_rank(p_role) >= private.role_rank('admin') then
    perform private.api_error(403, 'role_escalation', 'Only an owner can invite admins and owners.');
  end if;

  if exists (
    select 1 from public.workspace_members m join auth.users u on u.id = m.user_id
    where m.workspace_id = p_workspace_id and lower(u.email) = v_email
  ) then
    perform private.api_error(409, 'already_member', 'That person is already a member.');
  end if;

  select count(*) into v_active from public.workspace_invites i
  where i.workspace_id = p_workspace_id and i.consumed_at is null and i.revoked_at is null and i.expires_at > now();
  if v_active >= 50 then
    perform private.api_error(429, 'invite_limit', 'Revoke some pending invitations first.');
  end if;

  -- A new invitation replaces any pending one for the same address.
  update public.workspace_invites i
  set revoked_at = now()
  where i.workspace_id = p_workspace_id and i.email_digest = private.digest_hex(v_email)
    and i.consumed_at is null and i.revoked_at is null;

  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');

  insert into public.workspace_invites (workspace_id, email_digest, email_hint, token_digest, role, can_publish, inviter_id)
  values (
    p_workspace_id,
    private.digest_hex(v_email),
    left(v_email, 1) || '***@' || split_part(v_email, '@', 2),
    private.digest_hex(v_token),
    p_role,
    coalesce(p_can_publish, false),
    auth.uid()
  )
  returning * into v_invite;

  perform private.audit(p_workspace_id, 'invite.created', 'security',
    jsonb_build_object('inviteId', v_invite.id, 'role', v_invite.role, 'emailHint', v_invite.email_hint));

  return query select v_invite.id, v_token, v_invite.expires_at, v_invite.email_hint;
end;
$$;

create function public.revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.workspace_invites;
  v_actor_role text;
begin
  perform private.require_user();
  select * into v_invite from public.workspace_invites where id = p_invite_id;
  if not found then
    perform private.api_error(404, 'invite_not_found', 'No such invitation.');
  end if;

  v_actor_role := private.lock_workspace_for(v_invite.workspace_id, 'admin');
  if v_actor_role <> 'owner' and private.role_rank(v_invite.role) >= private.role_rank('admin') then
    perform private.api_error(403, 'role_escalation', 'Only an owner can revoke admin and owner invitations.');
  end if;

  update public.workspace_invites set revoked_at = now()
  where id = p_invite_id and consumed_at is null and revoked_at is null;
  if not found then
    perform private.api_error(409, 'invite_unavailable', 'This invitation was already used or revoked.');
  end if;

  perform private.audit(v_invite.workspace_id, 'invite.revoked', 'security', jsonb_build_object('inviteId', p_invite_id));
end;
$$;

create function public.accept_invite(p_token text)
returns table (workspace_id uuid, slug text, name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_email text;
  v_confirmed timestamptz;
  v_invite public.workspace_invites;
  v_workspace public.workspaces;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    perform private.api_error(404, 'invite_not_found', 'This invitation link is not valid.');
  end if;

  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed from auth.users u where u.id = v_uid;
  if v_confirmed is null then
    perform private.api_error(403, 'email_unverified', 'Verify your email address before accepting.');
  end if;

  select * into v_invite from public.workspace_invites i where i.token_digest = private.digest_hex(p_token) for update;
  if not found then
    perform private.api_error(404, 'invite_not_found', 'This invitation link is not valid.');
  end if;
  if v_invite.consumed_at is not null or v_invite.revoked_at is not null then
    perform private.api_error(409, 'invite_unavailable', 'This invitation was already used or revoked.');
  end if;
  if v_invite.expires_at <= now() then
    perform private.api_error(409, 'invite_expired', 'This invitation has expired. Ask for a new one.');
  end if;
  if v_invite.email_digest <> private.digest_hex(v_email) then
    perform private.api_error(403, 'invite_email_mismatch', 'This invitation was sent to a different email address.');
  end if;

  select * into v_workspace from public.workspaces w where w.id = v_invite.workspace_id and w.deleted_at is null for update;
  if not found then
    perform private.api_error(404, 'invite_not_found', 'This invitation link is not valid.');
  end if;
  if exists (select 1 from public.workspace_members m where m.workspace_id = v_workspace.id and m.user_id = v_uid) then
    perform private.api_error(409, 'already_member', 'You are already a member of this workspace.');
  end if;

  insert into public.workspace_members (workspace_id, user_id, role, can_publish)
  values (v_workspace.id, v_uid, v_invite.role, v_invite.can_publish);

  update public.workspace_invites set consumed_at = now(), consumed_by = v_uid where id = v_invite.id;

  perform private.audit(v_workspace.id, 'member.joined', 'security',
    jsonb_build_object('inviteId', v_invite.id, 'role', v_invite.role));

  return query select v_workspace.id, v_workspace.slug, v_workspace.name;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- RPCs: asset uploads and branding
-- ---------------------------------------------------------------------------------------------

create function public.reserve_asset_upload(
  p_workspace_id uuid,
  p_purpose text,
  p_content_type text,
  p_size_bytes integer,
  p_sha256 text
)
returns public.asset_uploads
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_upload public.asset_uploads;
  v_recent integer;
  v_id uuid := gen_random_uuid();
  v_sha text := lower(coalesce(p_sha256, ''));
begin
  perform private.lock_workspace_for(p_workspace_id, 'editor');

  if p_purpose is distinct from 'logo' then
    perform private.api_error(422, 'invalid_purpose', 'Only logo uploads are supported.');
  end if;
  if p_content_type is null or p_content_type not in ('image/png', 'image/jpeg', 'image/webp') then
    perform private.api_error(422, 'unsupported_type', 'Upload a PNG, JPEG or WebP image. SVG is not accepted.');
  end if;
  if p_size_bytes is null or p_size_bytes not between 1 and 2097152 then
    perform private.api_error(422, 'invalid_size', 'Logos must be at most 2 MB.');
  end if;
  if v_sha !~ '^[0-9a-f]{64}$' then
    perform private.api_error(422, 'invalid_checksum', 'Provide the SHA-256 checksum of the file.');
  end if;

  select count(*) into v_recent from public.asset_uploads u
  where u.workspace_id = p_workspace_id and u.created_at > now() - interval '1 hour';
  if v_recent >= 30 then
    perform private.api_error(429, 'upload_limit', 'Too many uploads. Try again later.');
  end if;

  insert into public.asset_uploads (id, workspace_id, purpose, content_type, size_bytes, sha256, object_path, reserved_by)
  values (
    v_id, p_workspace_id, p_purpose, p_content_type, p_size_bytes, v_sha,
    p_workspace_id::text || '/' || v_id::text || '/' || v_sha || '.' ||
      case p_content_type when 'image/png' then 'png' when 'image/jpeg' then 'jpg' else 'webp' end,
    auth.uid()
  )
  returning * into v_upload;
  return v_upload;
end;
$$;

-- Confirms that the reserved object exists with the reserved size and type. The API verifies the
-- checksum and file signature before calling this; renderers re-verify bytes before use.
create function public.complete_asset_upload(p_upload_id uuid)
returns public.asset_uploads
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_upload public.asset_uploads;
  v_meta jsonb;
begin
  perform private.require_user();
  select * into v_upload from public.asset_uploads where id = p_upload_id;
  if not found then
    perform private.api_error(404, 'upload_not_found', 'No such upload.');
  end if;
  perform private.lock_workspace_for(v_upload.workspace_id, 'editor');

  select * into v_upload from public.asset_uploads where id = p_upload_id for update;
  if v_upload.status <> 'pending' then
    perform private.api_error(409, 'upload_not_pending', 'This upload was already completed or rejected.');
  end if;

  select o.metadata into v_meta from storage.objects o
  where o.bucket_id = 'workspace-assets' and o.name = v_upload.object_path;
  if v_meta is null then
    perform private.api_error(409, 'upload_missing', 'The file has not been uploaded yet.');
  end if;
  if (v_meta ->> 'size')::bigint is distinct from v_upload.size_bytes::bigint
     or (v_meta ->> 'mimetype') is distinct from v_upload.content_type then
    update public.asset_uploads set status = 'rejected' where id = p_upload_id;
    perform private.audit(v_upload.workspace_id, 'asset.rejected', 'warn', jsonb_build_object('uploadId', p_upload_id));
    return (select u from public.asset_uploads u where u.id = p_upload_id);
  end if;

  update public.asset_uploads set status = 'uploaded', uploaded_at = now()
  where id = p_upload_id
  returning * into v_upload;

  perform private.audit(v_upload.workspace_id, 'asset.uploaded', 'info',
    jsonb_build_object('uploadId', p_upload_id, 'purpose', v_upload.purpose, 'sha256', v_upload.sha256));
  return v_upload;
end;
$$;

create function public.reject_asset_upload(p_upload_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
begin
  perform private.require_user();
  select workspace_id into v_workspace_id from public.asset_uploads where id = p_upload_id;
  if v_workspace_id is null then
    perform private.api_error(404, 'upload_not_found', 'No such upload.');
  end if;
  perform private.lock_workspace_for(v_workspace_id, 'editor');
  update public.asset_uploads set status = 'rejected' where id = p_upload_id and status = 'pending';
  perform private.audit(v_workspace_id, 'asset.rejected', 'warn', jsonb_build_object('uploadId', p_upload_id));
end;
$$;

create function public.create_branding_revision(
  p_workspace_id uuid,
  p_palette jsonb,
  p_typography jsonb,
  p_watermark jsonb,
  p_logo_upload_id uuid default null
)
returns public.branding_configs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_branding public.branding_configs;
  v_logo_path text;
  v_revision integer;
begin
  perform private.lock_workspace_for(p_workspace_id, 'editor');

  if not coalesce(private.is_valid_branding(p_palette, p_typography, coalesce(p_watermark, '{}'::jsonb)), false) then
    perform private.api_error(422, 'invalid_branding', 'Check the colours, fonts and watermark settings.');
  end if;

  if p_logo_upload_id is not null then
    select u.object_path into v_logo_path from public.asset_uploads u
    where u.id = p_logo_upload_id and u.workspace_id = p_workspace_id and u.purpose = 'logo' and u.status = 'uploaded';
    if v_logo_path is null then
      perform private.api_error(422, 'invalid_logo', 'The logo upload is missing, unfinished or belongs elsewhere.');
    end if;
  end if;

  select coalesce(max(revision), 0) + 1 into v_revision from public.branding_configs where workspace_id = p_workspace_id;

  insert into public.branding_configs (workspace_id, revision, palette, typography, watermark, logo_upload_id, logo_path, created_by)
  values (p_workspace_id, v_revision, p_palette, p_typography, coalesce(p_watermark, '{}'::jsonb), p_logo_upload_id, v_logo_path, auth.uid())
  returning * into v_branding;

  perform private.audit(p_workspace_id, 'branding.revision_created', 'info',
    jsonb_build_object('brandingId', v_branding.id, 'revision', v_branding.revision));
  return v_branding;
end;
$$;

create function public.activate_branding(
  p_workspace_id uuid,
  p_branding_id uuid,
  p_expected_policy_version integer
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace public.workspaces;
  v_revision integer;
begin
  perform private.lock_workspace_for(p_workspace_id, 'admin');

  select * into v_workspace from public.workspaces where id = p_workspace_id;
  if v_workspace.policy_version <> p_expected_policy_version then
    perform private.api_error(409, 'version_conflict', 'Workspace policy changed since it was loaded.');
  end if;

  select revision into v_revision from public.branding_configs
  where id = p_branding_id and workspace_id = p_workspace_id;
  if v_revision is null then
    perform private.api_error(404, 'branding_not_found', 'No such branding revision.');
  end if;

  update public.workspaces
  set active_branding_id = p_branding_id, policy_version = policy_version + 1, version = version + 1
  where id = p_workspace_id
  returning * into v_workspace;

  perform private.audit(p_workspace_id, 'branding.activated', 'info',
    jsonb_build_object('brandingId', p_branding_id, 'revision', v_revision, 'policyVersion', v_workspace.policy_version));
  return v_workspace;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Storage: private workspace assets
-- ---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workspace-assets', 'workspace-assets', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "workspace-assets: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'workspace-assets' and private.has_role(private.object_workspace(name), 'viewer'));

create policy "workspace-assets: reserved upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'workspace-assets' and private.can_upload_reserved(name));

-- No update or delete policies: uploaded objects are immutable. Unreferenced uploads are swept by
-- a scheduled job (Phase 9).

-- ---------------------------------------------------------------------------------------------
-- Function privileges: nothing is executable by PUBLIC or anon
-- ---------------------------------------------------------------------------------------------

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn, n.nspname as schema
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.proname <> 'readiness_probe'
  loop
    execute format('revoke all on function %s from public, anon', r.fn);
    execute format('grant execute on function %s to authenticated, service_role', r.fn);
  end loop;
end;
$$;

-- Trigger functions are never called directly.
revoke execute on function private.handle_new_user() from authenticated;
revoke execute on function private.touch_updated_at() from authenticated;
