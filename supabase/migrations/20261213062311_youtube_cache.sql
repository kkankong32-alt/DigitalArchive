create table community_private.youtube_cache(
 singleton boolean primary key default true check(singleton),
 checked_at timestamptz,
 posts jsonb not null default '[]' check(jsonb_typeof(posts)='array' and jsonb_array_length(posts)<=12),
 retry_after timestamptz not null default '-infinity'
);
insert into community_private.youtube_cache(singleton) values(true);
alter table community_private.youtube_cache enable row level security;
revoke all on community_private.youtube_cache from public,anon,authenticated;
create function public.social_youtube_snapshot() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('source','youtube-official-atom','checkedAt',checked_at,'posts',case when checked_at>now()-interval '7 days' then posts else '[]'::jsonb end) from community_private.youtube_cache where singleton;
$$;
create function public.social_youtube_claim() returns boolean language plpgsql security definer set search_path='' as $$
 begin
 update community_private.youtube_cache set retry_after=now()+interval '5 minutes' where singleton and retry_after<=now() and (checked_at is null or checked_at<=now()-interval '1 hour');
 return found;
 end;$$;
create function public.social_youtube_store(p_posts jsonb,p_checked_at timestamptz) returns void language plpgsql security definer set search_path='' as $$
 begin
 if jsonb_typeof(p_posts)<>'array' or jsonb_array_length(p_posts) not between 1 and 12 or octet_length(p_posts::text)>100000 or p_checked_at>now()+interval '5 minutes' or p_checked_at<=now()-interval '7 days' then raise exception 'invalid_feed';end if;
 update community_private.youtube_cache set posts=p_posts,checked_at=p_checked_at,retry_after=p_checked_at+interval '1 hour' where singleton and (checked_at is null or checked_at<=p_checked_at);
 end;$$;
revoke all on function public.social_youtube_snapshot(),public.social_youtube_claim(),public.social_youtube_store(jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.social_youtube_snapshot(),public.social_youtube_claim(),public.social_youtube_store(jsonb,timestamptz) to service_role;
