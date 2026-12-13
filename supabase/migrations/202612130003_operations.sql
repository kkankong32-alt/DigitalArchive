begin;
create table public.community_settings(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false, comments_enabled boolean not null default false,
 votes_enabled boolean not null default false, photos_enabled boolean not null default false,
 storage_budget_bytes bigint not null default 1073741824 check(storage_budget_bytes between 10485760 and 10737418240),
 updated_at timestamptz not null default now(),updated_by uuid references auth.users(id)
);
insert into public.community_settings(singleton) values(true);
alter table public.community_settings enable row level security;
revoke all on public.community_settings from public,anon,authenticated;
grant select on public.community_settings to authenticated;
grant all on public.community_settings to service_role;

create or replace function public.community_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'aal','')='aal2' and coalesce((auth.jwt()->>'is_anonymous')::boolean,true)=false
 and exists(select 1 from public.community_admins where user_id=auth.uid() and active);
$$;
create policy settings_admin_read on public.community_settings for select to authenticated using(public.community_is_admin());
create function public.community_public_settings() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',enabled,'comments',comments_enabled,'votes',votes_enabled,'photos',photos_enabled,'updated_at',updated_at) from public.community_settings where singleton;
$$;
revoke all on function public.community_public_settings() from public;
grant execute on function public.community_public_settings() to anon,authenticated,service_role;

alter table public.community_post_images add column deleted_at timestamptz,
 add column original_deleted_at timestamptz,add column derivative_deleted_at timestamptz,
 add column derivative_bytes integer check(derivative_bytes between 1 and 2097152),
 add column processing_claim uuid,add column processing_started_at timestamptz,add column processing_error text;
alter table public.community_post_images drop constraint community_post_images_post_id_position_key;
alter table public.community_post_images drop constraint community_post_images_position_check;
alter table public.community_post_images add constraint image_position_range check(position between 0 and 9);
create unique index community_image_active_position on public.community_post_images(post_id,position) where deleted_at is null;
create table community_private.object_deletions(
 bucket text not null check(bucket in('community-originals','community-reviewed')),object_key text not null,
 image_id uuid not null references public.community_post_images(id),available_at timestamptz not null default now(),
 claim uuid,claimed_at timestamptz,attempts integer not null default 0,last_error text,primary key(bucket,object_key)
);
alter table community_private.object_deletions enable row level security;
create function community_private.storage_bytes() returns bigint language sql stable security definer set search_path='' as $$
 select coalesce(sum(case when original_deleted_at is null then byte_size else 0 end + case when derivative_deleted_at is null then coalesce(derivative_bytes,0) else 0 end),0)::bigint from public.community_post_images;
$$;
create function community_private.queue_image_delete(p_image uuid,p_original_only boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare i public.community_post_images;begin
 select * into i from public.community_post_images where id=p_image;
 if not found then return;end if;
 if i.original_deleted_at is null then insert into community_private.object_deletions(bucket,object_key,image_id) values('community-originals',i.original_key,i.id) on conflict do nothing;end if;
 if not p_original_only and i.derivative_deleted_at is null then
  insert into community_private.object_deletions(bucket,object_key,image_id) values('community-reviewed',i.id::text||'.webp',i.id) on conflict do nothing;
 end if;
end;$$;

-- Keep base policy logic but revoke its direct service API. Only this wrapper may invoke it.
alter function public.community_gateway_write(uuid,text,jsonb,uuid) rename to community_gateway_write_base;
revoke all on function public.community_gateway_write_base(uuid,text,jsonb,uuid) from public,anon,authenticated,service_role;
create function public.community_gateway_write(p_actor uuid,p_action text,p_payload jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare admin boolean;s public.community_settings;p public.community_posts;i public.community_post_images;r jsonb;ids uuid[];n integer;idx integer;rec community_private.write_receipts;
begin
 if p_actor is null or p_request_id is null or not exists(select 1 from auth.users where id=p_actor) then raise exception 'unauthorized';end if;
 select * into s from public.community_settings where singleton;
 admin:=exists(select 1 from public.community_admins where user_id=p_actor and active);
 if p_action in('moderate_post','moderate_comment','moderate_image','answer_question','merge_idea','resolve_report','settings') or (p_action='create_post' and p_payload->>'category'='news') then
  if not admin or p_payload->>'_server_aal' is distinct from 'aal2' or p_payload->>'_server_anonymous' is distinct from 'false' then raise exception 'forbidden';end if;
 elsif p_action not in('delete_post','delete_comment','image_delete') and not s.enabled then raise exception 'feature_disabled';end if;
 if p_action in('create_comment','edit_comment') and not s.comments_enabled then raise exception 'feature_disabled';end if;
 if p_action='react' and p_payload->>'kind'='vote' and not s.votes_enabled then raise exception 'feature_disabled';end if;
 if p_action not in('settings','image_delete','image_reorder') then
  r:=public.community_gateway_write_base(p_actor,p_action,p_payload,p_request_id);
  if p_action in('delete_post','moderate_post') and exists(select 1 from public.community_posts where id=(p_payload->>'id')::uuid and status='deleted') then
   update public.community_post_images set deleted_at=now(),moderation_status='rejected',privacy_review='blocked',processing_claim=null where post_id=(p_payload->>'id')::uuid and deleted_at is null;
   for i in select * from public.community_post_images where post_id=(p_payload->>'id')::uuid loop perform community_private.queue_image_delete(i.id);end loop;
  end if;return r;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,0));
 select * into rec from community_private.write_receipts where actor_id=p_actor and request_id=p_request_id;
 if found then if rec.request_hash<>md5(p_action||p_payload::text) then raise exception 'idempotency_conflict';end if;return rec.response;end if;
 perform community_private.consume(p_actor,'all_writes',60,3600);
 if p_action='settings' then
  update public.community_settings set enabled=coalesce((p_payload->>'enabled')::boolean,enabled),comments_enabled=coalesce((p_payload->>'comments')::boolean,comments_enabled),
   votes_enabled=coalesce((p_payload->>'votes')::boolean,votes_enabled),photos_enabled=coalesce((p_payload->>'photos')::boolean,photos_enabled),updated_at=now(),updated_by=p_actor where singleton;
  r:=public.community_public_settings();
 else
  select * into p from public.community_posts where id=(p_payload->>'post_id')::uuid for update;
  if not found or p.author_id<>p_actor or p.status='deleted' then raise exception 'forbidden';end if;
  if p_action='image_delete' then
   select * into i from public.community_post_images where id=(p_payload->>'id')::uuid and post_id=p.id and owner_id=p_actor for update;
   if not found then raise exception 'not_found';end if;
   update public.community_post_images set deleted_at=now(),moderation_status='rejected',privacy_review='blocked',processing_claim=null where id=i.id;
   perform community_private.queue_image_delete(i.id);r:=jsonb_build_object('ok',true);
  else
   if p.status<>'pending' then raise exception 'not_editable';end if;
   select array_agg(value::uuid) into ids from jsonb_array_elements_text(p_payload->'ids');
   select count(*) into n from public.community_post_images where post_id=p.id and deleted_at is null;
   if ids is null or cardinality(ids)<>n or n>5 or (select count(distinct x) from unnest(ids) x)<>n
    or exists(select 1 from unnest(ids) x where not exists(select 1 from public.community_post_images where id=x and post_id=p.id and deleted_at is null)) then raise exception 'invalid_order';end if;
   update public.community_post_images set position=position+5 where post_id=p.id and deleted_at is null;
   for idx in 1..n loop update public.community_post_images set position=idx-1 where id=ids[idx];end loop;
   r:=jsonb_build_object('ok',true);
  end if;
 end if;
 insert into public.community_audit_logs(actor_id,action,target_id,details) values(p_actor,p_action,p.id,jsonb_build_object('request_id',p_request_id));
 insert into community_private.write_receipts values(p_actor,p_request_id,md5(p_action||p_payload::text),r,now());return r;
end;$$;
revoke all on function public.community_gateway_write(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.community_gateway_write(uuid,text,jsonb,uuid) to service_role;

create or replace function public.community_reserve_image(p_actor uuid,p_post uuid,p_image uuid,p_mime text,p_size integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.community_posts;i public.community_post_images;s public.community_settings;slot integer;object_key text;
begin
 perform pg_advisory_xact_lock(946033);
 select * into s from public.community_settings where singleton;
 if not s.enabled or not s.photos_enabled then raise exception 'feature_disabled';end if;
 if p_mime not in('image/jpeg','image/png','image/webp') or p_size is null or p_size<1 or p_size>5242880 then raise exception 'invalid_file';end if;
 select * into p from public.community_posts where id=p_post for update;
 if not found or p.author_id<>p_actor or p.status<>'pending' then raise exception 'forbidden';end if;
 select * into i from public.community_post_images where id=p_image;
 if found then
  if i.owner_id<>p_actor or i.post_id<>p_post or i.byte_size<>p_size or i.mime_type<>p_mime or i.deleted_at is not null then raise exception 'idempotency_conflict';end if;
  return jsonb_build_object('id',i.id,'key',i.original_key,'already_reserved',true);
 end if;
 if community_private.storage_bytes()+(select count(*)*2097152 from public.community_post_images where deleted_at is null and processing_status<>'processed')+p_size+2097152>s.storage_budget_bytes*0.9 then raise exception 'storage_limit';end if;
 perform community_private.consume(p_actor,'image_reservations',20,3600);
 select x into slot from generate_series(0,4) x where not exists(select 1 from public.community_post_images where post_id=p_post and position=x and deleted_at is null) order by x limit 1;
 if slot is null then raise exception 'image_limit';end if;
 object_key:=p_actor::text||'/'||p_post::text||'/'||p_image::text;
 insert into public.community_post_images(id,post_id,owner_id,original_key,mime_type,byte_size,position) values(p_image,p_post,p_actor,object_key,p_mime,p_size,slot);
 return jsonb_build_object('id',p_image,'key',object_key,'already_reserved',false);
end;$$;

create function public.community_claim_image(p_actor uuid,p_image uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.community_post_images;token uuid:=gen_random_uuid();begin
 select * into i from public.community_post_images where id=p_image for update;
 if not found or i.owner_id<>p_actor or i.deleted_at is not null or not exists(select 1 from public.community_posts where id=i.post_id and status in('pending','published')) then raise exception 'forbidden';end if;
 perform community_private.consume(p_actor,'image_processing',30,3600);
 if i.processing_status='processed' then return jsonb_build_object('already_processed',true);end if;
 if i.processing_status<>'uploaded' and not(i.processing_status='processing' and i.processing_started_at<now()-interval '10 minutes') then raise exception 'processing_unavailable';end if;
 update public.community_post_images set processing_status='processing',processing_claim=token,processing_started_at=now(),processing_error=null where id=i.id;
 return jsonb_build_object('claim',token,'key',i.original_key,'mime',i.mime_type,'bytes',i.byte_size);
end;$$;
create function public.community_finish_image(p_image uuid,p_claim uuid,p_sha text,p_bytes integer,p_error text default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_error is not null then
  update public.community_post_images set processing_status='failed',processing_error=left(p_error,100),processing_claim=null where id=p_image and processing_claim=p_claim and deleted_at is null;
  return;
 end if;
 if p_sha !~ '^[a-f0-9]{64}$' or p_bytes is null or p_bytes not between 1 and 2097152 then raise exception 'invalid_derivative';end if;
 update public.community_post_images set processing_status='processed',metadata_stripped=true,processed_key=id::text||'.webp',processed_sha256=p_sha,derivative_bytes=p_bytes,
   privacy_review='pending',moderation_status='pending',processing_claim=null where id=p_image and processing_claim=p_claim and processing_status='processing' and deleted_at is null;
 if not found then raise exception 'processing_claim_expired';end if;
end;$$;
-- Old unchecked completion RPC is retired. Only claim/finish can mark processing complete.
revoke all on function public.community_image_processed(uuid,text,text) from service_role;

create function public.community_cleanup_plan() returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.community_post_images;begin
 for i in select * from public.community_post_images where deleted_at is null and
  ((processing_status in('reserved','uploaded','failed') and created_at<now()-interval '1 day') or
   (processing_status='processing' and processing_started_at<now()-interval '1 day') or
   (moderation_status='rejected' and coalesce(reviewed_at,created_at)<now()-interval '7 days') or
   exists(select 1 from public.community_posts p where p.id=post_id and (p.status='deleted' or (p.status='rejected' and coalesce(p.moderated_at,p.updated_at)<now()-interval '7 days')))) loop
  update public.community_post_images set deleted_at=now(),moderation_status='rejected',privacy_review='blocked',processing_claim=null where id=i.id;
  perform community_private.queue_image_delete(i.id);
 end loop;
 for i in select * from public.community_post_images where original_deleted_at is null and processing_status='processed' and moderation_status='approved' and reviewed_at<now()-interval '7 days' loop
  perform community_private.queue_image_delete(i.id,true);
 end loop;
 delete from community_private.rate_buckets where window_start<now()-interval '7 days';
 delete from community_private.write_receipts where created_at<now()-interval '7 days';
 delete from public.community_audit_logs where created_at<now()-interval '90 days';
 -- Deliberately no auth.users deletion: authorship must not be accidentally removed.
 return jsonb_build_object('queued',(select count(*) from community_private.object_deletions));
end;$$;
create function public.community_cleanup_claim() returns setof community_private.object_deletions language plpgsql security definer set search_path='' as $$
begin
 return query update community_private.object_deletions d set claim=gen_random_uuid(),claimed_at=now(),attempts=attempts+1 where (d.bucket,d.object_key) in
  (select q.bucket,q.object_key from community_private.object_deletions q where q.available_at<=now() and(q.claim is null or q.claimed_at<now()-interval '10 minutes') order by q.available_at limit 20 for update skip locked) returning d.*;
end;$$;
create function public.community_cleanup_done(p_bucket text,p_key text,p_claim uuid,p_ok boolean) returns void language plpgsql security definer set search_path='' as $$
declare q community_private.object_deletions;begin
 select * into q from community_private.object_deletions where bucket=p_bucket and object_key=p_key and claim=p_claim for update;if not found then raise exception 'not_found';end if;
 if p_ok then
  update public.community_post_images set original_deleted_at=case when p_bucket='community-originals' then now() else original_deleted_at end,
   derivative_deleted_at=case when p_bucket='community-reviewed' then now() else derivative_deleted_at end where id=q.image_id;
  delete from community_private.object_deletions where bucket=p_bucket and object_key=p_key;
 else update community_private.object_deletions set claim=null,available_at=now()+interval '1 hour',last_error='storage_delete_failed' where bucket=p_bucket and object_key=p_key;end if;
end;$$;

create function public.community_admin_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.community_is_admin() then raise exception 'forbidden';end if;
 return jsonb_build_object('source','community_postgres','period','current state','refreshed_at',now(),
  'pending_posts',(select count(*) from public.community_posts where status='pending'),
  'pending_comments',(select count(*) from public.community_comments where status='pending'),
  'pending_images',(select count(*) from public.community_post_images where moderation_status='pending' and deleted_at is null),
  'pending_reports',(select count(*) from public.community_reports where status='pending'),
  'storage_bytes',community_private.storage_bytes(),'storage_budget_bytes',(select storage_budget_bytes from public.community_settings),
  'failed_images',(select count(*) from public.community_post_images where processing_status='failed' and deleted_at is null),
  'cleanup_queue',(select count(*) from community_private.object_deletions),
  'reviews_by_content',(select coalesce(jsonb_agg(x),'[]') from(select related_content_id,count(*) total from public.community_posts where category='review' and status='published' and visibility='public' group by related_content_id)x),
  'questions_by_state',(select coalesce(jsonb_agg(x),'[]') from(select question_state,count(*) total from public.community_posts where category='question' and status<>'deleted' group by question_state)x),
  'votes',(select coalesce(jsonb_agg(x),'[]') from(select post_id,count(*) total from public.community_reactions where kind='vote' group by post_id)x));
end;$$;
revoke all on function public.community_admin_stats() from public,anon;
grant execute on function public.community_admin_stats() to authenticated;
revoke all on function community_private.storage_bytes(),community_private.queue_image_delete(uuid,boolean) from public,anon,authenticated,service_role;
revoke all on function public.community_claim_image(uuid,uuid),public.community_finish_image(uuid,uuid,text,integer,text),public.community_cleanup_plan(),public.community_cleanup_claim(),public.community_cleanup_done(text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.community_claim_image(uuid,uuid),public.community_finish_image(uuid,uuid,text,integer,text),public.community_cleanup_plan(),public.community_cleanup_claim(),public.community_cleanup_done(text,text,uuid,boolean) to service_role;
commit;
