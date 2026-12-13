begin;
alter function public.community_gateway_write(uuid,text,jsonb,uuid) rename to community_gateway_write_operations;
revoke all on function public.community_gateway_write_operations(uuid,text,jsonb,uuid) from public,anon,authenticated,service_role;
create function public.community_gateway_write(p_actor uuid,p_action text,p_payload jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.community_post_images;begin
 if p_action='moderate_image' then
  select * into i from public.community_post_images where id=(p_payload->>'id')::uuid for update;
  if not found or i.deleted_at is not null then raise exception 'not_found';end if;
 end if;
 return public.community_gateway_write_operations(p_actor,p_action,p_payload,p_request_id);
end;$$;
revoke all on function public.community_gateway_write(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.community_gateway_write(uuid,text,jsonb,uuid) to service_role;
create function public.community_upload_completed(p_actor uuid,p_image uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.community_post_images;begin
 select * into i from public.community_post_images where id=p_image for update;
 if not found or i.owner_id<>p_actor then raise exception 'forbidden';end if;
 if i.deleted_at is not null then
  update public.community_post_images set original_deleted_at=null where id=i.id;
  perform community_private.queue_image_delete(i.id);return jsonb_build_object('accepted',false);
 end if;
 if i.processing_status in('reserved','failed') then update public.community_post_images set processing_status='uploaded' where id=i.id;end if;
 return jsonb_build_object('accepted',true,'status',case when i.processing_status in('reserved','failed') then 'uploaded' else i.processing_status end);
end;$$;
revoke all on function public.community_image_uploaded(uuid,uuid) from service_role;
create function public.community_private_image_key(p_actor uuid,p_image uuid,p_aal text,p_anonymous boolean) returns text language plpgsql stable security definer set search_path='' as $$
declare i public.community_post_images;begin
 select * into i from public.community_post_images where id=p_image and deleted_at is null and processing_status='processed' and metadata_stripped;
 if not found then raise exception 'not_found';end if;
 if i.owner_id<>p_actor and not(p_aal='aal2' and not p_anonymous and exists(select 1 from public.community_admins where user_id=p_actor and active)) then raise exception 'forbidden';end if;
 return i.processed_key;
end;$$;
create or replace function public.community_approved_image_key(p_image uuid) returns text language sql stable security definer set search_path='' as $$
 select i.processed_key from public.community_post_images i join public.community_posts p on p.id=i.post_id
 where i.id=p_image and i.deleted_at is null and i.derivative_deleted_at is null and i.moderation_status='approved' and i.processing_status='processed' and i.metadata_stripped and i.privacy_review='clear'
 and p.status='published' and p.visibility='public' and p.public_consent;
$$;
revoke all on function public.community_upload_completed(uuid,uuid),public.community_private_image_key(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.community_upload_completed(uuid,uuid),public.community_private_image_key(uuid,uuid,text,boolean) to service_role;
create function public.community_orphan_derivative(p_image uuid,p_claim uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 -- Called only by the trusted processor after its completion failed. Never remove an approved object.
 if exists(select 1 from public.community_post_images where id=p_image and deleted_at is not null) then
  update public.community_post_images set derivative_deleted_at=null where id=p_image;
  perform community_private.queue_image_delete(p_image);
 end if;
end;$$;
revoke all on function public.community_orphan_derivative(uuid,uuid) from public,anon,authenticated;
grant execute on function public.community_orphan_derivative(uuid,uuid) to service_role;
create function public.community_comments_page(p_post_id uuid,p_offset integer default 0)
returns table(id uuid,nickname text,body text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select c.id,c.nickname,c.body,c.created_at from public.community_comments c join public.community_posts p on p.id=c.post_id
 where c.post_id=p_post_id and c.status='published' and c.public_consent and p.status='published' and p.visibility='public' and p.public_consent
 order by c.created_at,c.id limit 50 offset least(greatest(p_offset,0),10000);
$$;
revoke all on function public.community_comments_page(uuid,integer) from public;
grant execute on function public.community_comments_page(uuid,integer) to anon,authenticated;
commit;
