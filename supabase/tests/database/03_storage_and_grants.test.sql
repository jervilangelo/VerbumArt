-- Storage policies for reserved uploads, and deny-by-default privileges across the schema.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_email text) returns void language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where email = p_email;
  perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated', 'email', p_email,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create table pg_temp.vals (k text primary key, v text);
grant all on pg_temp.vals to authenticated;
create function pg_temp.val(p_key text) returns text language sql stable as $$ select v from pg_temp.vals where k = p_key $$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'editor@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'stranger@test.local', now());

-- Bucket configuration ----------------------------------------------------------------------------
select is((select public from storage.buckets where id = 'workspace-assets'), false, 'workspace-assets is private');
select is((select file_size_limit from storage.buckets where id = 'workspace-assets'), 2097152::bigint, 'bucket caps files at 2 MB');
select ok(not exists (select 1 from storage.buckets where id = 'workspace-assets' and 'image/svg+xml' = any (allowed_mime_types)),
  'SVG uploads are not allowed');

-- Reserved uploads --------------------------------------------------------------------------------
select pg_temp.login('editor@test.local');
insert into pg_temp.vals select 'ws', id::text from public.create_workspace('Upload Test', 'upload-test', 'UTC');
insert into pg_temp.vals select 'upload', id::text from public.reserve_asset_upload(pg_temp.val('ws')::uuid, 'logo', 'image/png', 1234, repeat('ab', 32));
insert into pg_temp.vals select 'path', object_path from public.asset_uploads where id = pg_temp.val('upload')::uuid;
select ok(pg_temp.val('path') = pg_temp.val('ws') || '/' || pg_temp.val('upload') || '/' || repeat('ab', 32) || '.png',
  'object paths follow workspace/entity/hash.ext');
select throws_ok(format($$ select public.reserve_asset_upload(%L, 'logo', 'image/svg+xml', 10, repeat('a', 64)) $$, pg_temp.val('ws')),
  'PT422', 'unsupported_type', 'SVG reservations are rejected');
select throws_ok(format($$ select public.reserve_asset_upload(%L, 'logo', 'image/png', 3000000, repeat('a', 64)) $$, pg_temp.val('ws')),
  'PT422', 'invalid_size', 'oversized reservations are rejected');
select throws_ok(format($$ select public.complete_asset_upload(%L) $$, pg_temp.val('upload')),
  'PT409', 'upload_missing', 'completion requires the uploaded object');
select throws_ok(format($$ insert into storage.objects (bucket_id, name, owner, metadata) values ('workspace-assets', %L, auth.uid(), '{}') $$,
  pg_temp.val('ws') || '/' || gen_random_uuid() || '/unreserved.png'),
  '42501', null, 'unreserved paths cannot be written');
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner, metadata) values ('workspace-assets', %L, auth.uid(), '{"size": 1234, "mimetype": "image/png"}') $$,
  pg_temp.val('path')), 'the reserving editor writes the reserved path');
select is((select status from public.complete_asset_upload(pg_temp.val('upload')::uuid)), 'uploaded', 'matching size and type completes the upload');
select is((select revision from public.create_branding_revision(pg_temp.val('ws')::uuid, '{"ink":"#000000","paper":"#FFFFFF"}',
  '{"quote":"lora","attribution":"lora"}', '{}', pg_temp.val('upload')::uuid)), 2, 'a completed logo can be used in a branding revision');
select is((select count(*)::int from storage.objects where bucket_id = 'workspace-assets'), 1, 'members can read workspace objects');

-- A mismatched object is rejected.
insert into pg_temp.vals select 'upload2', id::text from public.reserve_asset_upload(pg_temp.val('ws')::uuid, 'logo', 'image/png', 100, repeat('cd', 32));
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner, metadata) values ('workspace-assets', %L, auth.uid(), '{"size": 999, "mimetype": "image/png"}') $$,
  (select object_path from public.asset_uploads where id = pg_temp.val('upload2')::uuid)), 'a second reserved upload is written');
select is((select status from public.complete_asset_upload(pg_temp.val('upload2')::uuid)), 'rejected', 'a size mismatch rejects the upload');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#000000","paper":"#FFFFFF"}', '{"quote":"lora","attribution":"lora"}', '{}', %L) $$,
  pg_temp.val('ws'), pg_temp.val('upload2')), 'PT422', 'invalid_logo', 'rejected uploads cannot be used');
reset role;

select pg_temp.login('stranger@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'workspace-assets'), 0, 'outsiders cannot read workspace objects');
select throws_ok(format($$ insert into storage.objects (bucket_id, name, owner, metadata) values ('workspace-assets', %L, auth.uid(), '{}') $$,
  pg_temp.val('path') || '.copy'), '42501', null, 'outsiders cannot write into another workspace');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#000000","paper":"#FFFFFF"}', '{"quote":"lora","attribution":"lora"}', '{}', %L) $$,
  pg_temp.val('ws'), pg_temp.val('upload')), 'PT404', 'workspace_not_found', 'outsiders cannot reference another workspace''s uploads');
reset role;

-- Deny-by-default privileges ------------------------------------------------------------------------
select is(
  (select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'authenticated')
     and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
     and table_name in ('profiles', 'workspaces', 'workspace_members', 'workspace_invites', 'asset_uploads', 'branding_configs', 'execution_logs')),
  0, 'no direct write privileges for API roles');
select is(
  (select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and grantee = 'anon'
     and table_name in ('profiles', 'workspaces', 'workspace_members', 'workspace_invites', 'asset_uploads', 'branding_configs', 'execution_logs')),
  0, 'anon has no table privileges');
select is(
  (select count(*)::int from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'every public table enables RLS');
select is(
  (select count(*)::int from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=""')),
  0, 'every security definer function pins an empty search_path');
select is(
  (select count(*)::int from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.proname <> 'readiness_probe'
     and (has_function_privilege('anon', p.oid, 'execute'))),
  0, 'anon cannot execute any workspace function');

set local role anon;
select throws_ok($$ select count(*) from public.workspaces $$, '42501', null, 'anon cannot read workspaces');
select throws_ok($$ select public.create_workspace('x', 'anon-ws', 'UTC') $$, '42501', null, 'anon cannot create workspaces');
reset role;

select * from finish();
rollback;
