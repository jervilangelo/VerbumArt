-- Invitation lifecycle: single use, intended verified email, expiry, revocation and replacement.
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
grant select on pg_temp.vals to anon;
create function pg_temp.val(p_key text) returns text language sql stable as $$ select v from pg_temp.vals where k = p_key $$;

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (gen_random_uuid(), 'authenticated', 'authenticated', 'owner@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'guest@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'other@test.local', now()),
  (gen_random_uuid(), 'authenticated', 'authenticated', 'unverified@test.local', null);

select pg_temp.login('owner@test.local');
insert into pg_temp.vals select 'ws', id::text from public.create_workspace('Invite Test', 'invite-test', 'UTC');
insert into pg_temp.vals select 'guest_token', token from public.create_invite(pg_temp.val('ws')::uuid, ' Guest@Test.Local ', 'editor', true);
insert into pg_temp.vals select 'unverified_token', token from public.create_invite(pg_temp.val('ws')::uuid, 'unverified@test.local', 'viewer', false);
insert into pg_temp.vals select 'revoked', invite_id::text from public.create_invite(pg_temp.val('ws')::uuid, 'revoked@test.local', 'viewer', false);
select ok(pg_temp.val('guest_token') ~ '^[A-Za-z0-9_-]{43}$', 'tokens are 256-bit URL-safe strings');
select is((select email_hint from public.workspace_invites where role = 'editor'), 'g***@test.local', 'owners see a masked email hint');
select throws_ok($$ select token_digest from public.workspace_invites $$, '42501', null, 'token digests are not readable');
select throws_ok($$ select email_digest from public.workspace_invites $$, '42501', null, 'email digests are not readable');
select throws_ok(format($$ select public.create_invite(%L, 'not-an-email', 'viewer', false) $$, pg_temp.val('ws')),
  'PT422', 'invalid_email', 'email format is validated');
select throws_ok(format($$ select public.create_invite(%L, 'owner@test.local', 'viewer', false) $$, pg_temp.val('ws')),
  'PT409', 'already_member', 'existing members cannot be invited');
select lives_ok(format($$ select public.revoke_invite(%L) $$, pg_temp.val('revoked')), 'owner revokes an invitation');
select throws_ok(format($$ select public.revoke_invite(%L) $$, pg_temp.val('revoked')),
  'PT409', 'invite_unavailable', 'an invitation cannot be revoked twice');
reset role;

-- Wrong person.
select pg_temp.login('other@test.local');
select throws_ok(format($$ select * from public.accept_invite(%L) $$, pg_temp.val('guest_token')),
  'PT403', 'invite_email_mismatch', 'only the invited address can accept');
select throws_ok($$ select * from public.accept_invite('not-a-token') $$, 'PT404', 'invite_not_found', 'malformed tokens are rejected');
select throws_ok(format($$ select * from public.accept_invite(%L) $$, repeat('A', 43)),
  'PT404', 'invite_not_found', 'unknown tokens are rejected');
reset role;

-- Unverified email.
select pg_temp.login('unverified@test.local');
select throws_ok(format($$ select * from public.accept_invite(%L) $$, pg_temp.val('unverified_token')),
  'PT403', 'email_unverified', 'accepting requires a verified email');
reset role;

-- Intended invitee accepts exactly once.
select pg_temp.login('guest@test.local');
select is((select slug from public.accept_invite(pg_temp.val('guest_token'))), 'invite-test', 'the invited address accepts');
select is((select role || ':' || can_publish from public.workspace_members where user_id = auth.uid()), 'editor:true',
  'the invitation grants its role and publishing capability');
select throws_ok(format($$ select * from public.accept_invite(%L) $$, pg_temp.val('guest_token')),
  'PT409', 'invite_unavailable', 'tokens are single use');
reset role;

-- Expiry and replacement.
select pg_temp.login('owner@test.local');
insert into pg_temp.vals select 'other_token', token from public.create_invite(pg_temp.val('ws')::uuid, 'other@test.local', 'viewer', false);
insert into pg_temp.vals select 'other_token_2', token from public.create_invite(pg_temp.val('ws')::uuid, 'other@test.local', 'viewer', false);
reset role;

select pg_temp.login('other@test.local');
select throws_ok(format($$ select * from public.accept_invite(%L) $$, pg_temp.val('other_token')),
  'PT409', 'invite_unavailable', 'a newer invitation replaces the previous one');
reset role;

update public.workspace_invites set expires_at = now() - interval '1 minute'
where consumed_at is null and revoked_at is null and email_hint = 'o***@test.local';

select pg_temp.login('other@test.local');
select throws_ok(format($$ select * from public.accept_invite(%L) $$, pg_temp.val('other_token_2')),
  'PT409', 'invite_expired', 'expired invitations cannot be accepted');
reset role;

-- Anonymous callers have no access at all.
set local role anon;
select throws_ok(format($$ select * from public.accept_invite(%L) $$, pg_temp.val('other_token_2')),
  '42501', null, 'anon cannot call RPCs');
reset role;

select * from finish();
rollback;
