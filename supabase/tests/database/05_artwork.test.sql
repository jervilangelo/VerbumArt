-- Phase 4: artwork providers, ranking runs and the rights/threshold gates on recorded matches.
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

create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated;
create function pg_temp.id(p_key text) returns uuid language sql stable as $$ select v from pg_temp.ids where k = p_key $$;
create function pg_temp.join(p_ws text, p_email text, p_role text) returns void language plpgsql security definer as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role) select pg_temp.id(p_ws), id, p_role from auth.users where email = p_email;
end $$;

/** A ranked candidate as the application sends it. */
create function pg_temp.candidate(
  p_external text, p_passed boolean, p_score numeric default 85, p_semantic numeric default 80,
  p_eligibility text default 'eligible', p_code text default 'public-domain', p_provider text default 'aic', p_rank int default 1
) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'provider', p_provider, 'externalId', p_external,
    'metadata', jsonb_build_object('title', 'Stacks of Wheat', 'institution', 'Art Institute of Chicago'),
    'objectUrl', 'https://www.artic.edu/artworks/' || p_external,
    'imageUrl', 'https://www.artic.edu/iiif/2/x/full/1686,/0/default.jpg',
    'width', 1686, 'height', 1000,
    'license', jsonb_build_object('code', p_code, 'eligibility', p_eligibility,
      'evidenceUrl', 'https://www.artic.edu/artworks/' || p_external, 'evidence', jsonb_build_object('is_public_domain', true),
      'credit', 'Stacks of Wheat. Art Institute of Chicago. Public domain.'),
    'rank', p_rank, 'score', p_score,
    'subscores', jsonb_build_object('semantic', p_semantic, 'context', 90, 'crop', 85, 'quality', 85, 'recency', 100),
    'passed', p_passed, 'blockers', '[]'::jsonb,
    'rationale', jsonb_build_object('motif', 'wheat', 'mismatch', 'None noted', 'matchedMotifs', jsonb_build_array('wheat')),
    'crop', jsonb_build_object('x', 343, 'y', 0, 'size', 1000))
$$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'art-owner@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'art-viewer@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'art-outsider@test.local', now());

select pg_temp.login('art-owner@test.local');
insert into pg_temp.ids select 'ws', id from public.create_workspace('Art Test', 'art-test', 'UTC');
insert into pg_temp.ids select 'src', id from public.quotation_sources where workspace_id = pg_temp.id('ws');
insert into pg_temp.ids select 'q', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('src'), 'Small faithfulness makes great harvests.', 'Ada Penhallow');
insert into pg_temp.ids select 'unverified', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('src'), 'Not yet checked.', 'Ada Penhallow');
insert into pg_temp.ids select 'v', id from public.record_quote_verification(pg_temp.id('q'), 'verified_exact', 'Small faithfulness makes great harvests.',
  '{"locator":"p. 9","edition":{"title":"First edition"},"authorConfirmed":true}',
  '{"excerpt":"Small faithfulness makes great harvests.","rationale":"facsimile"}', 'cleared', '{}', 'test');
insert into pg_temp.ids select 'v-unverified', id from public.record_quote_verification(pg_temp.id('unverified'), 'unverified', null, '{}', '{"rationale":"not found"}', 'unknown', '{}', 'test');
reset role;
select pg_temp.join('ws', 'art-viewer@test.local', 'viewer');

select pg_temp.login('art-owner@test.local');
select is((select array_agg(adapter order by adapter) from public.artwork_providers where workspace_id = pg_temp.id('ws')),
  array['aic', 'cleveland'], 'new workspaces get the AIC and Cleveland providers');

-- Gates ---------------------------------------------------------------------------------------------
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-unverified-1', 'ranker@1', '{}', '[]') $$, pg_temp.id('ws'), pg_temp.id('v-unverified')),
  'PT409', 'quote_not_eligible', 'only eligible quotations can be matched');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-rights-1', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('64818', true, p_eligibility => 'blocked', p_code => 'restricted'))),
  'PT422', 'inconsistent_pass', 'a passing candidate must have eligible rights');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-rights-2', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('64818', false, p_code => 'restricted'))),
  'PT422', 'invalid_candidate', 'restricted licenses can never be recorded as eligible');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-score-1', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('64818', true, p_semantic => 70))),
  'PT422', 'inconsistent_pass', 'a passing candidate must clear the semantic threshold');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-score-2', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('64818', true, p_score => 77))),
  'PT422', 'inconsistent_pass', 'a passing candidate must clear the total threshold');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-dup-1', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('64818', false), pg_temp.candidate('64818', false, p_rank => 2))),
  'PT422', 'duplicate_candidate', 'the same artwork cannot appear twice in a run');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-many-1', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), (select jsonb_agg(pg_temp.candidate(g::text, false, p_rank => 1)) from generate_series(1, 25) g)),
  'PT422', 'invalid_candidates', 'at most 24 candidates per run');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-met-1', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('1', false, p_provider => 'met'))),
  'PT422', 'provider_unavailable', 'candidates from disabled providers are refused');
reset role;

select pg_temp.login('art-viewer@test.local');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-viewer-1', 'ranker@1', '{}', '[]') $$, pg_temp.id('ws'), pg_temp.id('v')),
  'PT403', 'insufficient_role', 'viewers cannot record matches');
reset role;

-- A valid run -------------------------------------------------------------------------------------
select pg_temp.login('art-owner@test.local');
insert into pg_temp.ids select 'run1', id from public.record_artwork_matches(pg_temp.id('ws'), pg_temp.id('v'), 'key-valid-0001', 'ranker@1',
  '{"primaryTheme":"labour"}', jsonb_build_array(pg_temp.candidate('64818', true), pg_temp.candidate('72183', false, p_score => 40, p_semantic => 10, p_rank => 2)));
select is((select state from public.pipeline_runs where id = pg_temp.id('run1')), 'succeeded', 'a run with a passing candidate succeeds');
select is((select count(*)::int from public.artwork_matches where run_id = pg_temp.id('run1')), 2, 'every ranked candidate is recorded');
select is((select passed from public.artwork_matches where run_id = pg_temp.id('run1') and rank = 1), true, 'the pass is recorded');
select is((select rationale #>> '{interpretation,primaryTheme}' from public.artwork_matches where run_id = pg_temp.id('run1') and rank = 1),
  'labour', 'the interpretation is kept with the rationale');
select is((select id from public.record_artwork_matches(pg_temp.id('ws'), pg_temp.id('v'), 'key-valid-0001', 'ranker@1', '{}', '[]')),
  pg_temp.id('run1'), 'retrying with the same request key returns the same run');

insert into pg_temp.ids select 'run2', id from public.record_artwork_matches(pg_temp.id('ws'), pg_temp.id('v'), 'key-valid-0002', 'ranker@1',
  '{}', jsonb_build_array(pg_temp.candidate('64818', false, p_score => 60, p_semantic => 50)));
select is((select state from public.pipeline_runs where id = pg_temp.id('run2')), 'review', 'a run without passes needs review');
select is((select count(*)::int from public.artworks where workspace_id = pg_temp.id('ws') and external_id = '64818'), 1,
  'artworks are upserted, not duplicated');
select is((select count(*)::int from public.artwork_licenses l join public.artworks a on a.id = l.artwork_id
  where a.workspace_id = pg_temp.id('ws') and a.external_id = '64818'), 2, 'license evidence is appended on every check');
select throws_ok(format($$ delete from public.artwork_licenses where workspace_id = %L $$, pg_temp.id('ws')),
  '42501', null, 'license evidence cannot be deleted');
select throws_ok(format($$ update public.artwork_matches set passed = true where run_id = %L $$, pg_temp.id('run2')),
  '42501', null, 'matches cannot be edited');
select lives_ok(format($$ select public.set_artwork_provider(%L, 'cleveland', false) $$, pg_temp.id('ws')), 'owners can disable a provider');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-cma-off-1', 'ranker@1', '{}', %L) $$,
  pg_temp.id('ws'), pg_temp.id('v'), jsonb_build_array(pg_temp.candidate('118116', false, p_provider => 'cleveland', p_code => 'CC0-1.0'))),
  'PT422', 'provider_unavailable', 'a disabled provider accepts nothing new');
reset role;

select pg_temp.login('art-viewer@test.local');
select is((select count(*)::int from public.artwork_matches where workspace_id = pg_temp.id('ws')), 3, 'viewers read matches');
select throws_ok(format($$ select public.set_artwork_provider(%L, 'met', true) $$, pg_temp.id('ws')), 'PT403', 'insufficient_role',
  'viewers cannot change providers');
reset role;

-- Tenancy -------------------------------------------------------------------------------------------
select pg_temp.login('art-outsider@test.local');
select is((select count(*)::int from public.artworks where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no artworks');
select is((select count(*)::int from public.artwork_matches where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no matches');
select is((select count(*)::int from public.pipeline_runs where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no runs');
select throws_ok(format($$ select public.record_artwork_matches(%L, %L, 'key-outsider-1', 'ranker@1', '{}', '[]') $$, pg_temp.id('ws'), pg_temp.id('v')),
  'PT404', 'workspace_not_found', 'outsiders cannot record matches');
select throws_ok(format($$ insert into public.artworks (workspace_id, provider_id, external_id, metadata, object_url, image_url)
  values (%L, gen_random_uuid(), 'x', '{}', 'https://x', 'https://x') $$, pg_temp.id('ws')), '42501', null, 'artworks cannot be written directly');
reset role;

select * from finish();
rollback;
