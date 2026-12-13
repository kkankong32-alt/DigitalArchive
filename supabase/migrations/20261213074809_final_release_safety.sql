begin;
-- Preserve both authorized login methods; require a live server session for either.
create or replace function community_private.admin_session(p_actor uuid,p_aal text,p_anonymous boolean,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_anonymous=false and exists(
  select 1 from public.community_admins a join auth.users u on u.id=a.user_id
  join auth.sessions s on s.user_id=a.user_id and s.id=p_session
  where a.user_id=p_actor and a.active and not u.is_anonymous and u.email_confirmed_at is not null
  and (s.not_after is null or s.not_after>now()) and (
   p_aal='aal2' or (p_aal='aal1' and a.role='owner' and a.google_login_allowed
    and exists(select 1 from auth.mfa_amr_claims m where m.session_id=s.id and m.authentication_method='oauth')
    and not exists(select 1 from auth.mfa_amr_claims m where m.session_id=s.id and m.authentication_method not in('oauth','totp'))
    and exists(select 1 from auth.identities i where i.user_id=p_actor and i.provider='google' and i.identity_data->>'email_verified'='true')
    and not exists(select 1 from auth.identities i where i.user_id=p_actor and i.provider not in('google','email'))
   ))),false);
$$;

-- Keep last successful data privately on transient errors. Do not republish unverified stale posts.
create or replace function public.social_server_feed() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_object_agg(p.platform,jsonb_build_object(
 'state',case when c.platform is null then 'not_connected' when c.state='reconnect_required' or c.expires_at<=now() then 'reconnect_required' when c.last_checked_at is null then 'pending' when c.last_checked_at<now()-interval '35 minutes' or c.last_error is not null then 'stale' else 'connected' end,
 'checkedAt',c.last_checked_at,
 'posts',case when c.state='connected' and c.expires_at>now() and c.last_error is null and c.last_checked_at>now()-interval '35 minutes' then c.posts else '[]'::jsonb end))
 from (values('instagram'),('threads')) p(platform) left join community_private.social_connections c on c.platform=p.platform;
$$;

-- OAuth state is random, hash-only, owner/session-bound, one-use, and short-lived.
create table community_private.social_oauth_states(
 state_hash text primary key check(state_hash ~ '^[a-f0-9]{64}$'),
 platform text not null check(platform in('instagram','threads')),
 owner_id uuid not null references auth.users(id),session_id uuid not null,
 aal text not null,expires_at timestamptz not null default now()+interval '10 minutes',
 consumed_at timestamptz,completed_at timestamptz,
 generation uuid
);
alter table community_private.social_oauth_states enable row level security;
revoke all on community_private.social_oauth_states from public,anon,authenticated,service_role;
create function public.social_oauth_begin(p_hash text,p_platform text,p_actor uuid,p_session uuid,p_aal text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not community_private.admin_session(p_actor,p_aal,false,p_session) or not exists(select 1 from public.community_admins where user_id=p_actor and active and role='owner') then raise exception 'forbidden';end if;
 delete from community_private.social_oauth_states where expires_at<now() or (owner_id=p_actor and platform=p_platform);
 insert into community_private.social_oauth_states(state_hash,platform,owner_id,session_id,aal,generation)
 values(p_hash,p_platform,p_actor,p_session,p_aal,(select generation from community_private.social_connections where platform=p_platform));
end;$$;
create function public.social_oauth_consume(p_hash text,p_platform text) returns boolean
language plpgsql security definer set search_path='' as $$
declare s community_private.social_oauth_states;begin
 select * into s from community_private.social_oauth_states where state_hash=p_hash and platform=p_platform and expires_at>now() and consumed_at is null for update;
 if not found or not community_private.admin_session(s.owner_id,s.aal,false,s.session_id) or not exists(select 1 from public.community_admins where user_id=s.owner_id and active and role='owner') then return false;end if;
 update community_private.social_oauth_states set consumed_at=now() where state_hash=p_hash;return true;
end;$$;
create function public.social_oauth_complete(p_hash text,p_platform text,p_user text,p_token text,p_issued timestamptz,p_expires timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare s community_private.social_oauth_states;c community_private.social_connections;sid uuid;begin
 select * into s from community_private.social_oauth_states where state_hash=p_hash and platform=p_platform and expires_at>now() and consumed_at is not null and completed_at is null for update;
 if not found or not community_private.admin_session(s.owner_id,s.aal,false,s.session_id) or not exists(select 1 from public.community_admins where user_id=s.owner_id and active and role='owner') then raise exception 'forbidden';end if;
 if p_user !~ '^[0-9]+$' or length(p_token)<16 or length(p_token)>4096 or p_issued>now()+interval '5 minutes' or p_expires<=now() or p_expires>now()+interval '61 days' then raise exception 'invalid_connection';end if;
 perform pg_advisory_xact_lock(hashtext('social-'||p_platform));
 select * into c from community_private.social_connections where platform=p_platform for update;
 if c.generation is distinct from s.generation then raise exception 'connection_changed';end if;
 if c.user_id is not null and c.user_id<>p_user then raise exception 'wrong_account';end if;
 if c.secret_id is not null then perform vault.update_secret(c.secret_id,p_token);sid:=c.secret_id;
 else sid:=vault.create_secret(p_token,'archive-social-'||p_platform,'Official owner read token; server only');end if;
 insert into community_private.social_connections(platform,user_id,username,secret_id,issued_at,expires_at)
 values(p_platform,p_user,'throin_hoon',sid,p_issued,p_expires)
 on conflict(platform) do update set secret_id=excluded.secret_id,issued_at=excluded.issued_at,expires_at=excluded.expires_at,generation=gen_random_uuid(),state='connected',posts='[]',last_checked_at=null,last_attempt_at=null,last_error=null;
 update community_private.social_oauth_states set completed_at=now() where state_hash=p_hash;
end;$$;
revoke all on function public.social_oauth_begin(text,text,uuid,uuid,text),public.social_oauth_consume(text,text),public.social_oauth_complete(text,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.social_oauth_begin(text,text,uuid,uuid,text),public.social_oauth_consume(text,text),public.social_oauth_complete(text,text,text,text,timestamptz,timestamptz) to service_role;
commit;
