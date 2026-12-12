-- Phase 6: worker-only quality checks, soft-flag resolution, hard gates never overridable.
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

create function pg_temp.report(p_sha text, p_hard text[], p_soft text[], p_verdict text default null) returns jsonb language sql immutable as $$
  select jsonb_build_object('checkerVersion', 'quality@1', 'posterSha256', p_sha,
    'verdict', coalesce(p_verdict, case when cardinality(p_hard) > 0 then 'blocked' when cardinality(p_soft) > 0 then 'review' else 'eligible' end),
    'hardFailures', to_jsonb(p_hard), 'softFlags', to_jsonb(p_soft), 'results', '[]'::jsonb,
    'metrics', jsonb_build_object('measuredContrast', 7.2))
$$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qc-owner@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qc-viewer@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qc-outsider@test.local', now());

-- A registered poster, set up directly (registration itself is covered in 06_posters).
select pg_temp.login('qc-owner@test.local');
insert into pg_temp.ids select 'ws', id from public.create_workspace('QC Test', 'qc-test', 'UTC');
reset role;
insert into public.workspace_members (workspace_id, user_id, role)
select pg_temp.id('ws'), id, 'viewer' from auth.users where email = 'qc-viewer@test.local';

create function pg_temp.make_poster(p_key text, p_sha text) returns void language plpgsql security definer as $$
declare v_ws uuid := pg_temp.id('ws'); v_src uuid; v_q uuid; v_v uuid; v_run uuid; v_p uuid; v_a uuid; v_l uuid; v_m uuid; v_t uuid; v_b uuid;
begin
  select id into v_src from public.quotation_sources where workspace_id = v_ws limit 1;
  insert into public.quotations (workspace_id, source_id, claimed_author, raw_text, normalized_hash)
    values (v_ws, v_src, 'Ada', p_key, private.quote_fingerprint(p_key)) returning id into v_q;
  insert into public.quotation_verifications (workspace_id, quote_id, status, display_text, reuse_status, verifier_version)
    values (v_ws, v_q, 'verified_exact', p_key, 'cleared', 'test') returning id into v_v;
  insert into public.pipeline_runs (workspace_id, kind, mode, request_key, state) values (v_ws, 'poster', 'manual', 'run-' || p_key, 'running') returning id into v_run;
  select id into v_p from public.artwork_providers where workspace_id = v_ws and adapter = 'aic';
  insert into public.artworks (workspace_id, provider_id, external_id, metadata, object_url, image_url)
    values (v_ws, v_p, 'x' || md5(p_key), '{}', 'https://a', 'https://a') returning id into v_a;
  insert into public.artwork_licenses (workspace_id, artwork_id, license_code, evidence_url, evidence, credit, eligibility)
    values (v_ws, v_a, 'public-domain', 'https://a', '{}', 'Credit.', 'eligible') returning id into v_l;
  insert into public.artwork_matches (workspace_id, run_id, verification_id, artwork_id, license_id, ranker_version, rank, score, subscores, passed, rationale)
    values (v_ws, v_run, v_v, v_a, v_l, 'ranker@1', 1, 85, '{}', true, '{}') returning id into v_m;
  select id into v_t from public.poster_templates where workspace_id = v_ws;
  select active_branding_id into v_b from public.workspaces where id = v_ws;
  with ins as (
    insert into public.generated_posters (workspace_id, run_id, template_id, branding_id, match_id, render_key, renderer_version, asset_path, sha256, width, height, manifest)
    values (v_ws, v_run, v_t, v_b, v_m, p_sha, 'renderer@1', v_ws || '/p/' || p_sha || '.png', p_sha, 1080, 1080, '{}')
    returning id)
  insert into pg_temp.ids select p_key, id from ins;
end $$;
select pg_temp.make_poster('blocked', repeat('1', 64));
select pg_temp.make_poster('review', repeat('2', 64));
select pg_temp.make_poster('clean', repeat('3', 64));

-- Members cannot record checks ------------------------------------------------------------------------
select pg_temp.login('qc-owner@test.local');
select throws_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('clean'),
  pg_temp.report(repeat('3', 64), '{}', '{}')), '42501', null, 'members cannot record quality checks');
reset role;

-- Worker records, with integrity checks -------------------------------------------------------------
select pg_temp.as_worker();
select throws_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('clean'),
  pg_temp.report(repeat('9', 64), '{}', '{}')), 'PT422', 'report_mismatch', 'a report must describe this poster''s bytes');
select throws_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('clean'),
  pg_temp.report(repeat('3', 64), '{made_up}', '{}')), 'PT422', 'unknown_gate', 'unknown gates are refused');
select throws_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('blocked'),
  pg_temp.report(repeat('1', 64), '{quote_text_mismatch}', '{}', 'eligible')), 'PT422', 'inconsistent_verdict',
  'a hard failure can never be reported as eligible');
select throws_ok(format($$ select public.record_quality_check(%L, %L, 3, %L) $$, pg_temp.id('ws'), pg_temp.id('clean'),
  pg_temp.report(repeat('3', 64), '{}', '{}')), 'PT422', 'invalid_report', 'attempts beyond the rerender budget are refused');

select lives_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('blocked'),
  pg_temp.report(repeat('1', 64), '{quote_text_mismatch,rights_not_eligible}', '{weak_pairing}')), 'a blocked check is recorded');
select is((select qc_status from public.generated_posters where id = pg_temp.id('blocked')), 'failed', 'hard failures fail the poster');
select lives_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('review'),
  pg_temp.report(repeat('2', 64), '{}', '{weak_pairing,quote_at_floor_size}')), 'a review check is recorded');
select is((select qc_status from public.generated_posters where id = pg_temp.id('review')), 'review', 'soft flags put the poster in review');
select lives_ok(format($$ select public.record_quality_check(%L, %L, 0, %L) $$, pg_temp.id('ws'), pg_temp.id('clean'),
  pg_temp.report(repeat('3', 64), '{}', '{}')), 'a clean check is recorded');
select is((select qc_status from public.generated_posters where id = pg_temp.id('clean')), 'passed', 'a clean poster passes');
reset role;

-- Resolution -------------------------------------------------------------------------------------------
select pg_temp.login('qc-viewer@test.local');
select throws_ok(format($$ select public.resolve_quality_flag(%L, 'weak_pairing', 'Editor reviewed the pairing carefully.') $$, pg_temp.id('review')),
  'PT403', 'insufficient_role', 'viewers cannot resolve flags');
reset role;

select pg_temp.login('qc-owner@test.local');
select throws_ok(format($$ select public.resolve_quality_flag(%L, 'quote_text_mismatch', 'I am sure the text is fine really.') $$, pg_temp.id('blocked')),
  'PT422', 'hard_gate_not_overridable', 'hard failures cannot be overridden, even by an owner');
select throws_ok(format($$ select public.resolve_quality_flag(%L, 'weak_pairing', 'Editor reviewed the pairing carefully.') $$, pg_temp.id('blocked')),
  'PT409', 'flag_not_open', 'soft flags on a blocked poster cannot make it approvable');
select throws_ok(format($$ select public.resolve_quality_flag(%L, 'weak_pairing', 'ok') $$, pg_temp.id('review')),
  'PT422', 'evidence_required', 'resolving a flag needs evidence');
select lives_ok(format($$ select public.resolve_quality_flag(%L, 'weak_pairing', 'The ship and storm motifs match the quotation directly.') $$, pg_temp.id('review')),
  'an editor resolves one soft flag with evidence');
select is((select qc_status from public.generated_posters where id = pg_temp.id('review')), 'review', 'the poster stays in review while flags remain');
select throws_ok(format($$ select public.resolve_quality_flag(%L, 'weak_pairing', 'Second time around, same reasoning.') $$, pg_temp.id('review')),
  'PT409', 'already_resolved', 'a flag is resolved once');
select lives_ok(format($$ select public.resolve_quality_flag(%L, 'quote_at_floor_size', 'Long verse; 36 px remains legible on mobile.') $$, pg_temp.id('review')),
  'the last soft flag is resolved');
select is((select qc_status from public.generated_posters where id = pg_temp.id('review')), 'passed', 'with every flag resolved the poster passes');
select throws_ok(format($$ update public.generated_posters set qc_status = 'passed' where id = %L $$, pg_temp.id('blocked')),
  '42501', null, 'quality status cannot be set directly');
reset role;

select pg_temp.login('qc-outsider@test.local');
select is((select count(*)::int from public.poster_quality_checks where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no checks');
select throws_ok(format($$ select public.resolve_quality_flag(%L, 'weak_pairing', 'Outsider attempting a resolution.') $$, pg_temp.id('review')),
  'PT404', 'workspace_not_found', 'outsiders cannot resolve flags');
reset role;

-- Internal functions stay internal ------------------------------------------------------------------------
select is(
  (select array_agg(fn order by fn) from unnest(array[
    'private.handle_new_user()', 'private.touch_updated_at()', 'private.create_default_sources()',
    'private.create_default_artwork_providers()', 'private.create_default_templates()',
    'private.insert_quotation(uuid,uuid,text,text,text,text,text,text,text,text,jsonb,uuid,timestamp with time zone)',
    'private.resolve_author(uuid,text)',
    'public.register_generated_poster(uuid,uuid,uuid,uuid,uuid,text,text,text,text,integer,integer,jsonb)',
    'public.record_quality_check(uuid,uuid,integer,jsonb)'
  ]) fn where has_function_privilege('authenticated', fn, 'execute')),
  null, 'no internal or worker-only function is executable by signed-in users');

select * from finish();
rollback;
