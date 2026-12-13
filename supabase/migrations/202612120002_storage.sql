-- Neither bucket is public. Raw objects never enter the public media route.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('community-originals','community-originals',false,5242880,array['image/jpeg','image/png','image/webp']),
 ('community-reviewed','community-reviewed',false,2097152,array['image/webp'])
on conflict(id) do nothing;
-- Refuse to reuse a misconfigured public bucket.
do $$ begin
 if exists(select 1 from storage.buckets where id in ('community-originals','community-reviewed') and public) then
  raise exception 'Community buckets must be private';end if;
 if exists(select 1 from storage.buckets where
   (id='community-originals' and (file_size_limit is distinct from 5242880 or allowed_mime_types is distinct from array['image/jpeg','image/png','image/webp'])) or
   (id='community-reviewed' and (file_size_limit is distinct from 2097152 or allowed_mime_types is distinct from array['image/webp']))) then
   raise exception 'Community bucket limits mismatch';end if;
end $$;
create policy community_originals_owner_admin_read on storage.objects for select to authenticated using(
 bucket_id='community-originals' and exists(select 1 from public.community_post_images i
 where i.original_key=name and (i.owner_id=auth.uid() or public.community_is_admin())));
-- No client INSERT/UPDATE/DELETE. No public or authenticated SELECT for reviewed derivatives.
-- Only the server may upload and the gated media proxy may return approved derivatives.

create function public.community_reserve_image(p_actor uuid,p_post uuid,p_image uuid,p_mime text,p_size integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.community_posts;i public.community_post_images;slot integer;object_key text;
begin
 select * into p from public.community_posts where id=p_post for update;
 if not found or p.author_id<>p_actor or p.status<>'pending' then raise exception 'forbidden';end if;
 if p_mime not in ('image/jpeg','image/png','image/webp') or p_size<1 or p_size>5242880 then raise exception 'invalid_file';end if;
 select * into i from public.community_post_images where id=p_image;
 if found then
  if i.owner_id<>p_actor or i.post_id<>p_post or i.mime_type<>p_mime or i.byte_size<>p_size then raise exception 'idempotency_conflict';end if;
  return jsonb_build_object('id',i.id,'key',i.original_key,'already_reserved',true);
 end if;
 perform community_private.consume(p_actor,'image_reservations',20,3600);
 select s into slot from generate_series(0,4) s where not exists(select 1 from public.community_post_images where post_id=p_post and position=s) order by s limit 1;
 if slot is null then raise exception 'image_limit';end if;
 object_key:=p_actor::text||'/'||p_post::text||'/'||p_image::text;
 insert into public.community_post_images(id,post_id,owner_id,original_key,mime_type,byte_size,position) values(p_image,p_post,p_actor,object_key,p_mime,p_size,slot);
 return jsonb_build_object('id',p_image,'key',object_key,'already_reserved',false);
end;$$;
create function public.community_image_uploaded(p_actor uuid,p_image uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.community_post_images set processing_status='uploaded' where id=p_image and owner_id=p_actor and processing_status='reserved';
 if not found then raise exception 'invalid_upload_state';end if;
end;$$;
-- Called only by a future bounded decode/re-encode worker, never by user-controlled metadata.
create function public.community_image_processed(p_image uuid,p_key text,p_sha256 text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_key<>p_image::text||'.webp' or p_sha256 !~ '^[a-f0-9]{64}$' then raise exception 'invalid_derivative';end if;
 update public.community_post_images set processing_status='processed',processed_key=p_key,processed_sha256=p_sha256,
 metadata_stripped=true,privacy_review='pending',moderation_status='pending' where id=p_image and processing_status in ('uploaded','processing');
 if not found then raise exception 'invalid_processing_state';end if;
end;$$;
create function public.community_approved_image_key(p_image uuid) returns text language sql stable security definer set search_path='' as $$
 select i.processed_key from public.community_post_images i join public.community_posts p on p.id=i.post_id
 where i.id=p_image and i.moderation_status='approved' and i.processing_status='processed' and i.metadata_stripped and i.privacy_review='clear'
 and p.status='published' and p.visibility='public' and p.public_consent;
$$;
revoke all on function public.community_reserve_image(uuid,uuid,uuid,text,integer),public.community_image_uploaded(uuid,uuid),
 public.community_image_processed(uuid,text,text),public.community_approved_image_key(uuid) from public,anon,authenticated;
grant execute on function public.community_reserve_image(uuid,uuid,uuid,text,integer),public.community_image_uploaded(uuid,uuid),
 public.community_image_processed(uuid,text,text),public.community_approved_image_key(uuid) to service_role;
commit;
