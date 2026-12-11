-- Phase 3: quotation sources, revisions and verifications, exercised as the authenticated role.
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
create function pg_temp.reasons(p_quote text) returns text[] language sql stable security definer as $$
  select block_reasons from public.quotation_overview where id = pg_temp.id(p_quote) $$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qa-owner@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qa-editor@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qa-viewer@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'qa-outsider@test.local', now());

-- Setup ---------------------------------------------------------------------------------------------
select pg_temp.login('qa-owner@test.local');
insert into pg_temp.ids select 'ws', id from public.create_workspace('Quote Test', 'quote-test', 'Asia/Manila');
reset role;
select pg_temp.join('ws', 'qa-editor@test.local', 'editor');
select pg_temp.join('ws', 'qa-viewer@test.local', 'viewer');
insert into pg_temp.ids select 'manual', id from public.quotation_sources where workspace_id = pg_temp.id('ws') and name = 'Manual entry';
select ok(pg_temp.id('manual') is not null, 'every workspace starts with a manual-entry source');

-- Fingerprint ---------------------------------------------------------------------------------------
select is(private.quote_fingerprint_text(U&'\201CPatience \2014 keeps\00A0watch\2026\201D'), 'patience - keeps watch...',
  'the fingerprint folds smart punctuation, dashes, spaces and ellipses');
select is(private.quote_fingerprint(U&'Re\0301sume\0301'), private.quote_fingerprint(U&'R\00E9sum\00E9'),
  'decomposed and composed accents fingerprint identically');
select isnt(private.quote_fingerprint('Hope!'), private.quote_fingerprint('Hope?'), 'other punctuation still matters');

-- Sources: admin only, and automation needs recorded permission ---------------------------------------
select pg_temp.login('qa-editor@test.local');
select throws_ok(format($$ select public.create_quotation_source(%L, 'Feed', 'manual', null, 'manual', '{"automatedAccess":"unknown","reuse":"unknown"}') $$, pg_temp.id('ws')),
  'PT403', 'insufficient_role', 'editors cannot add sources');
reset role;

select pg_temp.login('qa-owner@test.local');
select throws_ok(format($$ select public.create_quotation_source(%L, 'Scraper', 'manual', 'https://example.org', 'permitted_automation', '{"automatedAccess":"unknown","reuse":"unknown"}') $$, pg_temp.id('ws')),
  'PT422', 'access_not_permitted', 'automated access modes require recorded permission');
select throws_ok(format($$ select public.create_quotation_source(%L, 'Bad', 'manual', null, 'manual', '{"automatedAccess":"maybe","reuse":"unknown"}') $$, pg_temp.id('ws')),
  'PT422', 'invalid_permissions', 'permission values are validated');
insert into pg_temp.ids select 'licensed', id from public.create_quotation_source(pg_temp.id('ws'), 'Licensed feed', 'manual',
  'https://feed.example.org', 'feed', '{"automatedAccess":"granted","reuse":"granted","evidenceUrl":"https://feed.example.org/terms"}');
select ok(pg_temp.id('licensed') is not null, 'a feed with recorded permission can be added');
select throws_ok(format($$ insert into public.quotation_sources (workspace_id, adapter, name) values (%L, 'manual', 'Direct') $$, pg_temp.id('ws')),
  '42501', null, 'sources cannot be written directly');
reset role;

-- Quotations ------------------------------------------------------------------------------------------
select pg_temp.login('qa-viewer@test.local');
select throws_ok(format($$ select public.create_quotation(%L, %L, 'Viewer text.', 'Someone') $$, pg_temp.id('ws'), pg_temp.id('manual')),
  'PT403', 'insufficient_role', 'viewers cannot add quotations');
reset role;

select pg_temp.login('qa-editor@test.local');
insert into pg_temp.ids select 'q1', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('manual'),
  'A small lamp, kept faithfully, will outlast the brightest bonfire.', 'Ada Penhallow', 'The Lamp and the Road', null, 'ch. 3, p. 41',
  null, null, 'en', '["hope"]');
select is((select normalized_hash from public.quotations where id = pg_temp.id('q1')),
  private.quote_fingerprint('A small lamp, kept faithfully, will outlast the brightest bonfire.'), 'the database computes the fingerprint');
select is((select a.identity_key from public.authors a join public.quotations q on q.author_id = a.id where q.id = pg_temp.id('q1')),
  'ada penhallow', 'the claimed author resolves to an author record');
insert into pg_temp.ids select 'q-same-author', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('manual'), 'Another line.', 'ADA  Penhallow');
select is((select count(distinct author_id)::int from public.quotations where id in (pg_temp.id('q1'), pg_temp.id('q-same-author'))), 1,
  'the same author key reuses one record');
insert into pg_temp.ids select 'q-other-author', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('manual'), 'Third line.', 'J. Penhallow');
select is((select count(distinct author_id)::int from public.quotations where id in (pg_temp.id('q1'), pg_temp.id('q-other-author'))), 2,
  'uncertain author matches are not merged');

select throws_ok(format($$ select public.create_quotation(%L, %L, %L, 'Someone') $$, pg_temp.id('ws'), pg_temp.id('manual'), repeat('a', 2001)),
  'PT422', 'invalid_text', 'overlong quotations are rejected, never truncated');
select throws_ok(format($$ select public.create_quotation(%L, %L, 'Text.', 'Someone', p_topics => '["Not Valid!"]') $$, pg_temp.id('ws'), pg_temp.id('manual')),
  'PT422', 'invalid_topics', 'topics are validated');
insert into pg_temp.ids select 'q-feed', id from public.create_quotation(pg_temp.id('ws'), pg_temp.id('licensed'), 'Feed text.', 'Someone', p_external_key => 'feed-1');
select throws_ok(format($$ select public.create_quotation(%L, %L, 'Feed text again.', 'Someone', p_external_key => 'feed-1') $$, pg_temp.id('ws'), pg_temp.id('licensed')),
  'PT409', 'already_imported', 're-importing the same external record is refused');
select throws_ok(format($$ update public.quotations set raw_text = 'changed' where id = %L $$, pg_temp.id('q1')),
  '42501', null, 'quotation revisions are immutable');

-- Verification hard gates ------------------------------------------------------------------------------
select is(pg_temp.reasons('q1'), array['unverified'], 'a new quotation is not eligible');
select throws_ok(format($$ select public.record_quote_verification(%L, 'verified_exact', 'A small lamp will outlast the bonfire.',
  '{"locator":"p. 41","edition":{"title":"First edition"},"authorConfirmed":true}',
  '{"excerpt":"A small lamp will outlast the bonfire.","rationale":"checked"}', 'cleared', '{}', 'test') $$, pg_temp.id('q1')),
  'PT422', 'not_exact', '"exact" is refused unless the excerpt matches word for word');
select throws_ok(format($$ select public.record_quote_verification(%L, 'verified_exact', 'A small lamp, kept faithfully, will outlast the brightest bonfire.',
  '{"edition":{"title":"First edition"},"authorConfirmed":true}',
  '{"excerpt":"A small lamp, kept faithfully, will outlast the brightest bonfire.","rationale":"checked"}', 'cleared', '{}', 'test') $$, pg_temp.id('q1')),
  'PT422', 'citation_incomplete', 'a verified quotation needs a locator');
select throws_ok(format($$ select public.record_quote_verification(%L, 'unverified', null, '{}', '{}', 'unknown', '{}', 'test') $$, pg_temp.id('q1')),
  'PT422', 'rationale_required', 'every verification needs a rationale');
select lives_ok(format($$ select public.record_quote_verification(%L, 'verified_exact', %L,
  '{"locator":"ch. 3, p. 41","edition":{"title":"The Lamp and the Road (first edition)","translation":false,"modernized":false},"authorConfirmed":true}',
  %L, 'pending', '{}', 'test') $$, pg_temp.id('q1'), U&'\201CA small lamp, kept faithfully, will outlast the brightest bonfire.\201D',
  json_build_object('excerpt', U&'\201CA small lamp, kept faithfully, will outlast the brightest bonfire.\201D', 'rationale', 'facsimile')::text),
  'an exact verification with typographic quotes is accepted');
select is(pg_temp.reasons('q1'), array['reuse_pending'], 'pending reuse still blocks selection');
select ok((select evidence ? 'excerptSha256' from public.quotation_verifications where quote_id = pg_temp.id('q1')), 'the excerpt hash is stored with the evidence');
select lives_ok(format($$ select public.record_quote_verification(%L, 'verified_exact', 'A small lamp, kept faithfully, will outlast the brightest bonfire.',
  '{"locator":"ch. 3, p. 41","edition":{"title":"The Lamp and the Road (first edition)","translation":false,"modernized":false},"authorConfirmed":true}',
  '{"excerpt":"A small lamp, kept faithfully, will outlast the brightest bonfire.","rationale":"permission letter received"}', 'cleared', '{}', 'test') $$, pg_temp.id('q1')),
  'a later verification with cleared reuse is appended');
select is(pg_temp.reasons('q1'), '{}'::text[], 'the latest verification decides: exact, cleared and cited is eligible');
select is((select count(*)::int from public.quotation_verifications where quote_id = pg_temp.id('q1')), 2, 'verifications are append-only history');
select throws_ok(format($$ delete from public.quotation_verifications where quote_id = %L $$, pg_temp.id('q1')),
  '42501', null, 'verification evidence cannot be deleted');

-- Revisions keep provenance --------------------------------------------------------------------------
insert into pg_temp.ids select 'q1-r2', id from public.revise_quotation(pg_temp.id('q1'),
  'A small lamp, kept faithfully, will outlast the brightest bonfires.', 'Ada Penhallow', 'The Lamp and the Road', null, 'ch. 3, p. 41');
select is((select supersedes_id from public.quotations where id = pg_temp.id('q1-r2')), pg_temp.id('q1'), 'a revision links to its predecessor');
select is((select source_id from public.quotations where id = pg_temp.id('q1-r2')), pg_temp.id('manual'), 'a revision keeps its source');
select is(pg_temp.reasons('q1'), array['superseded'], 'the earlier revision leaves selection');
select is((select count(*)::int from public.quotation_verifications where quote_id = pg_temp.id('q1')), 2, 'the earlier revision keeps its evidence');
select is(pg_temp.reasons('q1-r2'), array['unverified'], 'the new revision must be verified again');
select throws_ok(format($$ select public.revise_quotation(%L, 'Again.', 'Ada Penhallow') $$, pg_temp.id('q1')),
  'PT409', 'not_current', 'only the current revision can be revised');
select throws_ok(format($$ select public.record_quote_verification(%L, 'unverified', null, '{}', '{"rationale":"x"}', 'unknown', '{}', 'test') $$, pg_temp.id('q1')),
  'PT409', 'not_current', 'old revisions cannot be re-verified');

-- Retirement and source disabling -------------------------------------------------------------------------
select lives_ok(format($$ select public.retire_quotation(%L, 'Duplicate of an earlier post') $$, pg_temp.id('q-same-author')), 'editors retire quotations');
select is(pg_temp.reasons('q-same-author'), array['retired', 'unverified'], 'retired quotations are blocked');
select throws_ok(format($$ select public.retire_quotation(%L, 'again') $$, pg_temp.id('q-same-author')), 'PT409', 'already_retired', 'retiring twice is refused');
reset role;

select pg_temp.login('qa-owner@test.local');
select lives_ok(format($$ select public.update_quotation_source(%L, 1, 'Licensed feed', 'https://feed.example.org', 'feed',
  '{"automatedAccess":"granted","reuse":"granted"}', false) $$, pg_temp.id('licensed')), 'admins disable a source');
select ok('source_disabled' = any (pg_temp.reasons('q-feed')), 'quotations from a disabled source are blocked');
select is((select count(*)::int from public.quotations where id = pg_temp.id('q-feed')), 1, 'disabling a source preserves its quotations');
select throws_ok(format($$ select public.create_quotation(%L, %L, 'New.', 'Someone') $$, pg_temp.id('ws'), pg_temp.id('licensed')),
  'PT422', 'source_unavailable', 'disabled sources accept no new quotations');
select throws_ok(format($$ select public.update_quotation_source(%L, 2, 'Licensed feed', null, 'api', '{"automatedAccess":"denied","reuse":"granted"}', true) $$, pg_temp.id('licensed')),
  'PT422', 'access_not_permitted', 'withdrawn permission forbids automated modes');
reset role;

-- Tenancy -----------------------------------------------------------------------------------------------
select pg_temp.login('qa-outsider@test.local');
select is((select count(*)::int from public.quotations where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no quotations');
select is((select count(*)::int from public.quotation_overview where workspace_id = pg_temp.id('ws')), 0, 'the overview view respects RLS');
select is((select count(*)::int from public.quotation_sources where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no sources');
select is((select count(*)::int from public.authors where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no authors');
select is((select count(*)::int from public.quotation_verifications where workspace_id = pg_temp.id('ws')), 0, 'outsiders see no evidence');
select throws_ok(format($$ select public.create_quotation(%L, %L, 'Intrusion.', 'Someone') $$, pg_temp.id('ws'), pg_temp.id('manual')),
  'PT404', 'workspace_not_found', 'outsiders cannot add quotations');
select throws_ok(format($$ select public.record_quote_verification(%L, 'unverified', null, '{}', '{"rationale":"x"}', 'unknown', '{}', 'test') $$, pg_temp.id('q1-r2')),
  'PT404', 'workspace_not_found', 'outsiders cannot verify');
insert into pg_temp.ids select 'outsider-ws', id from public.create_workspace('Outsider', 'outsider-ws', 'UTC');
select throws_ok(format($$ select public.create_quotation(%L, %L, 'Cross.', 'Someone') $$, pg_temp.id('outsider-ws'), pg_temp.id('manual')),
  'PT422', 'source_unavailable', 'a source from another workspace cannot be used');
reset role;

set local role anon;
select throws_ok($$ select count(*) from public.quotation_overview $$, '42501', null, 'anon cannot read quotations');
reset role;

select * from finish();
rollback;
