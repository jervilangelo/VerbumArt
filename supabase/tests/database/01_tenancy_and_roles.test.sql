-- Role matrix, cross-tenant isolation and last-owner protection, exercised directly against the
-- database as the `authenticated` role (MASTER_PLAN Phase 2 exit criteria).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Helpers -----------------------------------------------------------------------------------------
create function pg_temp.login(p_email text, p_auth_age interval default interval '0') returns void
language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where email = p_email;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', v_id, 'role', 'authenticated', 'email', p_email,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now() - p_auth_age)::bigint))
  )::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated;
create function pg_temp.id(p_key text) returns uuid language sql stable as $$ select v from pg_temp.ids where k = p_key $$;
create function pg_temp.member(p_ws text, p_email text) returns uuid language sql stable security definer as $$
  select m.id from public.workspace_members m join auth.users u on u.id = m.user_id
  where m.workspace_id = pg_temp.id(p_ws) and u.email = p_email $$;
create function pg_temp.branding_id(p_ws text, p_revision integer) returns uuid language sql stable security definer as $$
  select id from public.branding_configs where workspace_id = pg_temp.id(p_ws) and revision = p_revision $$;
create function pg_temp.member_version(p_id uuid) returns integer language sql stable security definer as $$
  select version from public.workspace_members where id = p_id $$;

insert into auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'alice@test.local', now(), '{"display_name":"Alice"}'),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'bob@test.local', now(), '{}'),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'erin@test.local', now(), '{}'),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'pat@test.local', now(), '{}'),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'vic@test.local', now(), '{}'),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'oscar@test.local', now(), '{}');

select is((select count(*)::int from public.profiles where id in (select id from auth.users where email like '%@test.local')), 6,
  'a profile is created for every new auth user');
select is((select display_name from public.profiles p join auth.users u on u.id = p.id where u.email = 'alice@test.local'), 'Alice',
  'display name comes from sign-up metadata');

-- Setup: Alice owns "alpha" and adds everyone through invitations. Oscar owns "omega". ---------
select pg_temp.login('alice@test.local');
insert into pg_temp.ids select 'alpha', id from public.create_workspace('Alpha Press', 'alpha-press', 'Asia/Manila');
insert into pg_temp.ids select 'inv_bob', invite_id from public.create_invite(pg_temp.id('alpha'), 'bob@test.local', 'admin', false);
reset role;

-- Tokens are only returned once, so the setup accepts invites through a direct definer path.
create function pg_temp.join(p_ws text, p_email text, p_role text, p_publish boolean) returns void
language plpgsql security definer as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role, can_publish)
  select pg_temp.id(p_ws), id, p_role, p_publish from auth.users where email = p_email;
end $$;
select pg_temp.join('alpha', 'bob@test.local', 'admin', false);
select pg_temp.join('alpha', 'erin@test.local', 'editor', false);
select pg_temp.join('alpha', 'pat@test.local', 'editor', true);
select pg_temp.join('alpha', 'vic@test.local', 'viewer', false);

select pg_temp.login('oscar@test.local');
insert into pg_temp.ids select 'omega', id from public.create_workspace('Omega Notes', 'omega-notes', 'UTC');
select throws_ok($$ select public.create_workspace('Dup', 'alpha-press', 'UTC') $$, 'PT409', 'slug_taken', 'slugs are globally unique');
select throws_ok($$ select public.create_workspace('Bad', 'Bad Slug!', 'UTC') $$, 'PT422', 'invalid_slug', 'slug format is validated');
select throws_ok($$ select public.create_workspace('Bad', 'bad-zone', 'Mars/Olympus') $$, 'PT422', 'invalid_timezone', 'time zone is validated');
reset role;

-- Cross-tenant isolation ------------------------------------------------------------------------
select pg_temp.login('oscar@test.local');
select is((select count(*)::int from public.workspaces), 1, 'outsider sees only their own workspace');
select is((select count(*)::int from public.workspaces where id = pg_temp.id('alpha')), 0, 'outsider cannot read another workspace');
select is((select count(*)::int from public.workspace_members where workspace_id = pg_temp.id('alpha')), 0, 'outsider cannot read another roster');
select is((select count(*)::int from public.branding_configs where workspace_id = pg_temp.id('alpha')), 0, 'outsider cannot read another branding');
select is((select count(*)::int from public.execution_logs where workspace_id = pg_temp.id('alpha')), 0, 'outsider cannot read another audit log');
select is((select count(*)::int from public.workspace_invites where workspace_id = pg_temp.id('alpha')), 0, 'outsider cannot read another invite list');
select is((select count(*)::int from public.profiles), 1, 'outsider sees only their own profile');
select throws_ok(format($$ select public.update_workspace(%L, 1, 'Hijack', 'UTC') $$, pg_temp.id('alpha')),
  'PT404', 'workspace_not_found', 'outsider cannot update another workspace and learns nothing');
select throws_ok(format($$ select public.create_invite(%L, 'x@test.local', 'viewer', false) $$, pg_temp.id('alpha')),
  'PT404', 'workspace_not_found', 'outsider cannot invite into another workspace');
select throws_ok(format($$ select public.update_member(%L, 'owner', false, 1) $$, pg_temp.member('alpha', 'vic@test.local')),
  'PT404', 'workspace_not_found', 'outsider cannot change another workspace''s members');
select throws_ok(format($$ select public.remove_member(%L) $$, pg_temp.member('alpha', 'vic@test.local')),
  'PT404', 'workspace_not_found', 'outsider cannot remove another workspace''s members');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#000000","paper":"#FFFFFF"}', '{"quote":"lora","attribution":"lora"}', '{}', null) $$, pg_temp.id('alpha')),
  'PT404', 'workspace_not_found', 'outsider cannot write another workspace''s branding');
select throws_ok(format($$ select public.reserve_asset_upload(%L, 'logo', 'image/png', 10, repeat('a', 64)) $$, pg_temp.id('alpha')),
  'PT404', 'workspace_not_found', 'outsider cannot reserve uploads in another workspace');
reset role;

-- Viewer ---------------------------------------------------------------------------------------
select pg_temp.login('vic@test.local');
select is((select count(*)::int from public.workspace_members where workspace_id = pg_temp.id('alpha')), 5, 'viewer reads the roster');
select is((select count(*)::int from public.profiles), 5, 'viewer reads co-member profiles');
select is((select count(*)::int from public.branding_configs where workspace_id = pg_temp.id('alpha')), 1, 'viewer reads branding');
select is((select count(*)::int from public.workspace_invites), 0, 'viewer cannot read invitations');
select is((select count(*)::int from public.execution_logs), 0, 'viewer cannot read the audit log');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#000000","paper":"#FFFFFF"}', '{"quote":"lora","attribution":"lora"}', '{}', null) $$, pg_temp.id('alpha')),
  'PT403', 'insufficient_role', 'viewer cannot create branding revisions');
select throws_ok(format($$ select public.reserve_asset_upload(%L, 'logo', 'image/png', 10, repeat('a', 64)) $$, pg_temp.id('alpha')),
  'PT403', 'insufficient_role', 'viewer cannot upload assets');
select throws_ok(format($$ select public.update_member(%L, 'owner', false, 1) $$, pg_temp.member('alpha', 'vic@test.local')),
  'PT403', 'insufficient_role', 'viewer cannot promote themselves');
select is((select private.has_publish_capability(pg_temp.id('alpha'))), false, 'viewer has no publisher capability');
reset role;

-- Editor and publisher -------------------------------------------------------------------------
select pg_temp.login('erin@test.local');
select lives_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#101010","paper":"#F5F5F0","accent":"#8B512E"}', '{"quote":"eb-garamond","attribution":"source-sans-3"}', '{"text":"Alpha","position":"bottom-right"}', null) $$, pg_temp.id('alpha')),
  'editor creates a branding revision');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"red","paper":"#FFFFFF"}', '{"quote":"lora","attribution":"lora"}', '{}', null) $$, pg_temp.id('alpha')),
  'PT422', 'invalid_branding', 'colours must be hex');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#000000","paper":"#FFFFFF"}', '{"quote":"comic-sans","attribution":"lora"}', '{}', null) $$, pg_temp.id('alpha')),
  'PT422', 'invalid_branding', 'font identifiers are allowlisted');
select throws_ok(format($$ select public.create_branding_revision(%L, '{"ink":"#000000","paper":"#FFFFFF"}', '{"quote":"lora","attribution":"lora"}', '[]', null) $$, pg_temp.id('alpha')),
  'PT422', 'invalid_branding', 'watermark must be an object');
select throws_ok(format($$ select public.activate_branding(%L, (select id from public.branding_configs where workspace_id = %L and revision = 2), 1) $$, pg_temp.id('alpha'), pg_temp.id('alpha')),
  'PT403', 'insufficient_role', 'editor cannot activate branding');
select throws_ok(format($$ select public.create_invite(%L, 'new@test.local', 'viewer', false) $$, pg_temp.id('alpha')),
  'PT403', 'insufficient_role', 'editor cannot invite');
select throws_ok(format($$ select public.update_workspace(%L, 1, 'Renamed', 'UTC') $$, pg_temp.id('alpha')),
  'PT403', 'insufficient_role', 'editor cannot change workspace settings');
select is((select private.has_publish_capability(pg_temp.id('alpha'))), false, 'editor without the grant cannot publish');
reset role;

select pg_temp.login('pat@test.local');
select is((select private.has_publish_capability(pg_temp.id('alpha'))), true, 'editor with the grant holds publisher capability');
reset role;

-- Admin ----------------------------------------------------------------------------------------
select pg_temp.login('bob@test.local');
select is((select private.has_publish_capability(pg_temp.id('alpha'))), true, 'admins hold publisher capability');
select ok((select count(*) from public.execution_logs where workspace_id = pg_temp.id('alpha')) > 0, 'admin reads the audit log');
select lives_ok(format($$ select public.update_member(%L, 'editor', true, %s) $$,
  pg_temp.member('alpha', 'vic@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'vic@test.local'))),
  'admin promotes a viewer to publishing editor');
select throws_ok(format($$ select public.update_member(%L, 'viewer', true, %s) $$,
  pg_temp.member('alpha', 'vic@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'vic@test.local'))),
  'PT422', 'invalid_publisher', 'viewers cannot hold the publishing grant');
select throws_ok(format($$ select public.update_member(%L, 'editor', false, 1) $$, pg_temp.member('alpha', 'vic@test.local')),
  'PT409', 'version_conflict', 'stale member versions are rejected');
select throws_ok(format($$ select public.update_member(%L, 'admin', false, %s) $$,
  pg_temp.member('alpha', 'erin@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'erin@test.local'))),
  'PT403', 'role_escalation', 'admin cannot grant admin');
select throws_ok(format($$ select public.update_member(%L, 'owner', false, %s) $$,
  pg_temp.member('alpha', 'bob@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'bob@test.local'))),
  'PT403', 'role_escalation', 'admin cannot make themselves owner');
select throws_ok(format($$ select public.update_member(%L, 'viewer', false, %s) $$,
  pg_temp.member('alpha', 'alice@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'alice@test.local'))),
  'PT403', 'role_escalation', 'admin cannot demote an owner');
select throws_ok(format($$ select public.remove_member(%L) $$, pg_temp.member('alpha', 'alice@test.local')),
  'PT403', 'role_escalation', 'admin cannot remove an owner');
select throws_ok(format($$ select public.create_invite(%L, 'boss@test.local', 'admin', false) $$, pg_temp.id('alpha')),
  'PT403', 'role_escalation', 'admin cannot invite admins');
select lives_ok(format($$ select public.create_invite(%L, 'helper@test.local', 'editor', true) $$, pg_temp.id('alpha')),
  'admin invites an editor');
select lives_ok(format($$ select public.update_workspace(%L, 1, 'Alpha Press Co', 'Asia/Manila') $$, pg_temp.id('alpha')),
  'admin updates workspace settings');
select throws_ok(format($$ select public.update_workspace(%L, 1, 'Again', 'UTC') $$, pg_temp.id('alpha')),
  'PT409', 'version_conflict', 'workspace updates use optimistic concurrency');
select lives_ok(format($$ select public.activate_branding(%L, (select id from public.branding_configs where workspace_id = %L and revision = 2), 1) $$, pg_temp.id('alpha'), pg_temp.id('alpha')),
  'admin activates a branding revision');
select is((select policy_version from public.workspaces where id = pg_temp.id('alpha')), 2, 'activation bumps the policy version');
select throws_ok(format($$ select public.activate_branding(%L, (select id from public.branding_configs where workspace_id = %L and revision = 1), 1) $$, pg_temp.id('alpha'), pg_temp.id('alpha')),
  'PT409', 'version_conflict', 'activation requires the current policy version');
select throws_ok(format($$ select public.delete_workspace(%L, 'alpha-press') $$, pg_temp.id('alpha')),
  'PT403', 'insufficient_role', 'admin cannot delete the workspace');
reset role;

-- Cross-tenant branding reference: Oscar cannot activate Alpha's revision in Omega.
select pg_temp.login('oscar@test.local');
select throws_ok(format($$ select public.activate_branding(%L, %L, 1) $$, pg_temp.id('omega'), pg_temp.branding_id('alpha', 1)),
  'PT404', 'branding_not_found', 'a revision from another workspace cannot be activated');
reset role;

-- Owner and last-owner protection ---------------------------------------------------------------
select pg_temp.login('alice@test.local');
select throws_ok(format($$ select public.remove_member(%L) $$, pg_temp.member('alpha', 'alice@test.local')),
  'PT409', 'last_owner', 'the last owner cannot leave');
select throws_ok(format($$ select public.update_member(%L, 'admin', false, %s) $$,
  pg_temp.member('alpha', 'alice@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'alice@test.local'))),
  'PT409', 'last_owner', 'the last owner cannot demote themselves');
select lives_ok(format($$ select public.update_member(%L, 'owner', false, %s) $$,
  pg_temp.member('alpha', 'bob@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'bob@test.local'))),
  'owner promotes an admin to owner');
select lives_ok(format($$ select public.update_member(%L, 'admin', false, %s) $$,
  pg_temp.member('alpha', 'alice@test.local'), pg_temp.member_version(pg_temp.member('alpha', 'alice@test.local'))),
  'an owner may step down while another owner remains');
reset role;

select pg_temp.login('bob@test.local');
select lives_ok(format($$ select public.remove_member(%L) $$, pg_temp.member('alpha', 'erin@test.local')),
  'owner removes an editor');
select throws_ok(format($$ select public.remove_member(%L) $$, pg_temp.member('alpha', 'bob@test.local')),
  'PT409', 'last_owner', 'the remaining owner cannot leave');
select throws_ok(format($$ select public.delete_workspace(%L, 'alpha') $$, pg_temp.id('alpha')),
  'PT422', 'confirmation_mismatch', 'deletion requires typing the exact address');
reset role;

select pg_temp.login('bob@test.local', interval '30 minutes');
select throws_ok(format($$ select public.delete_workspace(%L, 'alpha-press') $$, pg_temp.id('alpha')),
  'PT403', 'reauthentication_required', 'deletion requires a fresh sign-in');
reset role;

select pg_temp.login('bob@test.local');
select lives_ok(format($$ select public.delete_workspace(%L, 'alpha-press') $$, pg_temp.id('alpha')),
  'owner deletes the workspace with a fresh sign-in');
select is((select count(*)::int from public.workspaces where id = pg_temp.id('alpha')), 0, 'a deleted workspace disappears for its members');
select throws_ok(format($$ select public.update_workspace(%L, 2, 'Back', 'UTC') $$, pg_temp.id('alpha')),
  'PT404', 'workspace_not_found', 'a deleted workspace rejects changes');
reset role;

-- Audit trail records security events.
select ok((select count(*) from public.execution_logs where workspace_id = pg_temp.id('alpha') and level = 'security') >= 5,
  'role changes, invitations and deletion are audited as security events');

select * from finish();
rollback;
