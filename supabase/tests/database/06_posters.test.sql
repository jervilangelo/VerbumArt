-- Phase 5: poster templates, worker-only poster registration and private poster storage.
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
create function pg_temp.as_worker() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;

create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated, service_role;
create function pg_temp.id(p_key text) returns uuid language sql stable as $$ select v from pg_temp.ids where k = p_key $$;

create function pg_temp.candidate(p_external text, p_passed boolean) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'provider', 'aic', 'externalId', p_external,
    'metadata', jsonb_build_object('title', 'Stacks of Wheat'),
    'objectUrl', 'https://www.artic.edu/artworks/' || p_external,
    'imageUrl', 'https://www.artic.edu/iiif/2/x/full/1686,/0/default.jpg', 'width', 1686, 'height', 1000,
    'license', jsonb_build_object('code', 'public-domain', 'eligibility', 'eligible',
      'evidenceUrl', 'https://www.artic.edu/artworks/' || p_external, 'evidence', '{}'::jsonb, 'credit', 'Stacks of Wheat. Public domain.'),
    'rank', case when p_passed then 1 else 2 end, 'score', case when p_passed then 85 else 40 end,
    'subscores', jsonb_build_object('semantic', case when p_passed then 80 else 10 end, 'context', 90, 'crop', 85, 'quality', 85, 'recency', 100),
    'passed', p_passed, 'blockers', '[]'::jsonb, 'rationale', jsonb_build_object('motif', 'wheat', 'mismatch', 'None'))
$$;

create function pg_temp.manifest(p_sha text, p_w int default 1080, p_h int default 1080, p_requests int default 0) returns jsonb language sql immutable as $$
  select jsonb_build_object('schemaVersion', 1, 'status', 'ok', 'networkRequests', p_requests,
    'output', jsonb_build_object('sha256', p_sha, 'width', p_w, 'height', p_h, 'bytes', 1000))
$$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'poster-owner@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'poster-outsider@test.local', now());

select pg_temp.login('poster-owner@test.local');
insert into pg_temp.ids select 'ws', id from public.create_workspace('Poster Test', 'poster-test', 'UTC');
insert into pg_temp.ids select 'src', id from public.quotation_sources where workspace_id = pg_temp.id('ws');
insert into pg_temp.ids select 'q', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('src'), 'Small faithfulness makes great harvests.', 'Ada Penhallow');
insert into pg_temp.ids select 'v', id from public.record_quote_verification(pg_temp.id('q'), 'verified_exact', 'Small faithfulness makes great harvests.',
  '{"locator":"p. 9","edition":{"title":"First edition"},"authorConfirmed":true}',
  '{"excerpt":"Small faithfulness makes great harvests.","rationale":"facsimile"}', 'cleared', '{}', 'test');
insert into pg_temp.ids select 'run', id from public.record_artwork_matches(pg_temp.id('ws'), pg_temp.id('v'), 'poster-test-run-1', 'ranker@1', '{}',
  jsonb_build_array(pg_temp.candidate('64818', true), pg_temp.candidate('72183', false)));
reset role;
insert into pg_temp.ids select 'pass', id from public.artwork_matches where run_id = pg_temp.id('run') and passed;
insert into pg_temp.ids select 'fail', id from public.artwork_matches where run_id = pg_temp.id('run') and not passed;
insert into pg_temp.ids select 'template', id from public.poster_templates where workspace_id = pg_temp.id('ws') and slug = 'fixture-square';
insert into pg_temp.ids select 'branding', active_branding_id from public.workspaces where id = pg_temp.id('ws');

select ok(pg_temp.id('template') is not null, 'every workspace gets the fixture template');
select is((select spec #>> '{typography,quote,floorPx}' from public.poster_templates where id = pg_temp.id('template')), '36',
  'the fixture template keeps the 36 px quotation floor');
select is((select public from storage.buckets where id = 'posters'), false, 'the posters bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'posters'), array['image/png'], 'posters are PNG only');

-- Members cannot register posters ------------------------------------------------------------------
select pg_temp.login('poster-owner@test.local');
select throws_ok(format($$ select public.register_generated_poster(%L, %L, %L, %L, %L, %L, 'renderer@1', %L, %L, 1080, 1080, %L) $$,
  pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'), pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64),
  pg_temp.id('ws') || '/x/a.png', repeat('b', 64), pg_temp.manifest(repeat('b', 64))),
  '42501', null, 'signed-in members cannot register posters');
select throws_ok(format($$ insert into storage.objects (bucket_id, name, owner) values ('posters', %L, auth.uid()) $$, pg_temp.id('ws') || '/x/a.png'),
  '42501', null, 'members cannot write poster objects');
reset role;

-- The worker registers, with gates -----------------------------------------------------------------
select pg_temp.as_worker();
select throws_ok(format($$ select public.register_generated_poster(%L, %L, %L, %L, %L, %L, 'renderer@1', %L, %L, 1080, 1080, %L) $$,
  pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'), pg_temp.id('branding'), pg_temp.id('fail'), repeat('a', 64),
  pg_temp.id('ws') || '/x/a.png', repeat('b', 64), pg_temp.manifest(repeat('b', 64))),
  'PT422', 'match_not_usable', 'a failing match cannot be rendered');
select throws_ok(format($$ select public.register_generated_poster(%L, %L, %L, %L, %L, %L, 'renderer@1', %L, %L, 1080, 1080, %L) $$,
  pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'), pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64),
  gen_random_uuid() || '/x/a.png', repeat('b', 64), pg_temp.manifest(repeat('b', 64))),
  'PT422', 'invalid_path', 'objects must live under the workspace prefix');
select throws_ok(format($$ select public.register_generated_poster(%L, %L, %L, %L, %L, %L, 'renderer@1', %L, %L, 1080, 1080, %L) $$,
  pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'), pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64),
  pg_temp.id('ws') || '/x/a.png', repeat('b', 64), pg_temp.manifest(repeat('c', 64))),
  'PT422', 'manifest_mismatch', 'the manifest must describe the registered output');
select throws_ok(format($$ select public.register_generated_poster(%L, %L, %L, %L, %L, %L, 'renderer@1', %L, %L, 1080, 1080, %L) $$,
  pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'), pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64),
  pg_temp.id('ws') || '/x/a.png', repeat('b', 64), pg_temp.manifest(repeat('b', 64), p_requests => 2)),
  'PT422', 'manifest_mismatch', 'a render that touched the network is refused');
select throws_ok(format($$ select public.register_generated_poster(%L, %L, %L, %L, %L, %L, 'renderer@1', %L, %L, 1200, 1080, %L) $$,
  pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'), pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64),
  pg_temp.id('ws') || '/x/a.png', repeat('b', 64), pg_temp.manifest(repeat('b', 64), 1200, 1080)),
  'PT422', 'size_mismatch', 'the output must match the template size');
insert into pg_temp.ids select 'poster', id from public.register_generated_poster(pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'),
  pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64), 'renderer@1', pg_temp.id('ws') || '/x/a.png', repeat('b', 64), 1080, 1080,
  pg_temp.manifest(repeat('b', 64)));
select is((select qc_status from public.generated_posters where id = pg_temp.id('poster')), 'pending', 'a registered poster awaits quality gates');
select is((select id from public.register_generated_poster(pg_temp.id('ws'), pg_temp.id('run'), pg_temp.id('template'),
  pg_temp.id('branding'), pg_temp.id('pass'), repeat('a', 64), 'renderer@1', pg_temp.id('ws') || '/x/b.png', repeat('d', 64), 1080, 1080,
  pg_temp.manifest(repeat('d', 64)))), pg_temp.id('poster'), 'the same render key never registers twice');
reset role;

-- Reading -------------------------------------------------------------------------------------------
select pg_temp.login('poster-owner@test.local');
select is((select count(*)::int from public.generated_posters where workspace_id = pg_temp.id('ws')), 1, 'members read their posters');
select throws_ok(format($$ update public.generated_posters set qc_status = 'passed' where id = %L $$, pg_temp.id('poster')),
  '42501', null, 'members cannot change quality status directly');
reset role;

select pg_temp.login('poster-outsider@test.local');
select is((select count(*)::int from public.generated_posters where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no posters');
select is((select count(*)::int from public.poster_templates where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no templates');
reset role;

select * from finish();
rollback;
