-- Owner-only official social feed cache. Secrets remain in Vault.
create table community_private.social_connections(
 platform text primary key check(platform in ('instagram','threads')),
 user_id text not null check(user_id ~ '^[0-9]+$'),
 username text not null check(username='throin_hoon'),
 secret_id uuid references vault.secrets(id),
 generation uuid not null default gen_random_uuid(),
 issued_at timestamptz not null,
 expires_at timestamptz not null,
 state text not null default 'connected' check(state in ('connected','reconnect_required')),
 last_checked_at timestamptz,
 last_attempt_at timestamptz,
 last_error text check(last_error in ('reconnect_required','rate_limited','upstream_unavailable')),
 posts jsonb not null default '[]' check(jsonb_typeof(posts)='array' and jsonb_array_length(posts)<=12)
);
alter table community_private.social_connections enable row level security;
revoke all on community_private.social_connections from public,anon,authenticated;

create function public.social_server_connections() returns jsonb
 language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('platform',c.platform,'user_id',c.user_id,'generation',c.generation,
 'issued_at',c.issued_at,'expires_at',c.expires_at,'state',c.state,'token',v.decrypted_secret)),'[]'::jsonb)
 from community_private.social_connections c left join vault.decrypted_secrets v on v.id=c.secret_id;
$$;

create function public.social_server_token(p_platform text,p_user text,p_token text,p_issued timestamptz,p_expires timestamptz,p_generation uuid default null) returns uuid
 language plpgsql security definer set search_path='' as $$
 declare c community_private.social_connections;sid uuid;gen uuid;
 begin
 if p_platform not in ('instagram','threads') or p_user !~ '^[0-9]+$' or length(p_token)<16 or length(p_token)>4096 or p_issued>now()+interval '5 minutes' or p_expires<=now() or p_expires>now()+interval '61 days' then raise exception 'invalid_connection';end if;
 perform pg_advisory_xact_lock(hashtext('social-'||p_platform));
 select * into c from community_private.social_connections where platform=p_platform for update;
 if found then
  if p_generation is null or c.generation<>p_generation or c.user_id<>p_user or c.state<>'connected' then raise exception 'connection_changed';end if;
  perform vault.update_secret(c.secret_id,p_token);
  update community_private.social_connections set issued_at=p_issued,expires_at=p_expires where platform=p_platform;
  return c.generation;
 end if;
 if p_generation is not null then raise exception 'connection_changed';end if;
 sid:=vault.create_secret(p_token,'archive-social-'||p_platform,'Official owner read token; server only');
 insert into community_private.social_connections(platform,user_id,username,secret_id,issued_at,expires_at)
 values(p_platform,p_user,'throin_hoon',sid,p_issued,p_expires) returning generation into gen;
 return gen;
 end;$$;

create function public.social_server_result(p_platform text,p_generation uuid,p_posts jsonb default null,p_error text default null) returns void
 language plpgsql security definer set search_path='' as $$
 declare c community_private.social_connections;
 begin
 select * into c from community_private.social_connections where platform=p_platform and generation=p_generation and state='connected' for update;
 if not found then raise exception 'connection_changed';end if;
 if p_error='reconnect_required' then
  update community_private.social_connections set posts='[]',state='reconnect_required',last_error=p_error,last_attempt_at=now(),secret_id=null where platform=p_platform;
  delete from vault.secrets where id=c.secret_id;
 elsif p_error in ('rate_limited','upstream_unavailable') then
  update community_private.social_connections set last_error=p_error,last_attempt_at=now() where platform=p_platform;
 elsif p_error is null and jsonb_typeof(p_posts)='array' and jsonb_array_length(p_posts)<=12 and octet_length(p_posts::text)<=100000 then
  update community_private.social_connections set posts=p_posts,last_checked_at=now(),last_attempt_at=now(),last_error=null where platform=p_platform;
 else raise exception 'invalid_result';end if;
 end;$$;

-- Public-shaped projection is still callable only by the server feed handler.
create function public.social_server_feed() returns jsonb
 language sql stable security definer set search_path='' as $$
 select jsonb_object_agg(p.platform,jsonb_build_object(
  'state',case when c.platform is null then 'not_connected' when c.state='reconnect_required' or c.expires_at<=now() then 'reconnect_required' when c.last_checked_at is null then 'pending' when c.last_checked_at<now()-interval '1 hour' or c.last_error is not null then 'stale' else 'connected' end,
  'checkedAt',c.last_checked_at,
  'posts',case when c.state='connected' and c.expires_at>now() and c.last_checked_at>now()-interval '7 days' then c.posts else '[]'::jsonb end))
 from (values('instagram'),('threads')) p(platform) left join community_private.social_connections c on c.platform=p.platform;
$$;
revoke all on function public.social_server_connections(),public.social_server_token(text,text,text,timestamptz,timestamptz,uuid),public.social_server_result(text,uuid,jsonb,text),public.social_server_feed() from public,anon,authenticated;
grant execute on function public.social_server_connections(),public.social_server_token(text,text,text,timestamptz,timestamptz,uuid),public.social_server_result(text,uuid,jsonb,text),public.social_server_feed() to service_role;
