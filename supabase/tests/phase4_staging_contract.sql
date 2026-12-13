-- Phase 4 staging-only contract. All synthetic records roll back.
-- ONLY run against a confirmed disposable staging database after all four migrations.
-- Caller must explicitly: SET app.community_local_test = 'yes';
-- Run with psql ON_ERROR_STOP=1. All fixtures roll back, including failures on connection close.
begin;
do $$ begin
 if current_setting('app.community_local_test',true) is distinct from 'yes' then
  raise exception 'Local disposable test database opt-in required';end if;
end $$;
update public.community_settings set enabled=true,comments_enabled=true,votes_enabled=true,photos_enabled=true where singleton;
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000001','{"is_admin":true}'),
 ('00000000-0000-4000-8000-000000000002','{}'),
 ('00000000-0000-4000-8000-000000000003','{}');
insert into public.community_admins(user_id,role) values('00000000-0000-4000-8000-000000000003','owner');
insert into public.community_posts(id,author_id,category,title,body,related_content_id,public_consent,status,content_hash,moderated_by,moderated_at,published_at) values
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','review','공개 가상 후기','RLS 검증을 위한 공개 가상 후기입니다.','sci-body',true,'published','test-a','00000000-0000-4000-8000-000000000003',now(),now()),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','review','비공개 가상 후기','RLS 검증을 위한 대기 가상 후기입니다.','sci-body',true,'pending','test-b',null,null,null);
set local role anon;
do $$ begin
 if (select count(*) from public.community_public_feed(null,null,'10000000-0000-4000-8000-000000000001'))<>1 then raise exception 'Published missing';end if;
 if exists(select 1 from public.community_public_feed(null,null,'10000000-0000-4000-8000-000000000002')) then raise exception 'Pending leaked';end if;
 begin perform 1 from public.community_posts;raise exception 'Raw anonymous read allowed';exception when insufficient_privilege then null;end;
 begin perform public.community_gateway_write('00000000-0000-4000-8000-000000000001','delete_post','{"id":"10000000-0000-4000-8000-000000000001"}',gen_random_uuid());raise exception 'Anonymous write RPC allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ begin
 if public.community_is_admin() then raise exception 'User metadata escalated admin';end if;
 if exists(select 1 from public.community_posts where id='10000000-0000-4000-8000-000000000002') then raise exception 'Other owner pending leaked';end if;
 if exists(select 1 from public.community_audit_logs) then raise exception 'Audit leaked';end if;
 begin update public.community_posts set status='published' where id='10000000-0000-4000-8000-000000000001';raise exception 'Direct update allowed';exception when insufficient_privilege then null;end;
 begin insert into public.community_admins(user_id,role) values('00000000-0000-4000-8000-000000000001','owner');raise exception 'Self promotion allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
 if not exists(select 1 from public.community_posts where id='10000000-0000-4000-8000-000000000002') then raise exception 'Owner cannot inspect pending';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2","is_anonymous":false}',true);
do $$ begin
 if not public.community_is_admin() then raise exception 'Admin missing';end if;
 if not exists(select 1 from public.community_posts where id='10000000-0000-4000-8000-000000000002') then raise exception 'Admin cannot inspect';end if;
 begin update public.community_posts set status='hidden' where id='10000000-0000-4000-8000-000000000001';raise exception 'Admin bypassed gateway';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role service_role;
do $$ declare r jsonb;rid uuid:=gen_random_uuid();begin
 begin perform public.community_gateway_write('00000000-0000-4000-8000-000000000001','edit_post','{"id":"10000000-0000-4000-8000-000000000002","title":"권한 위조","body":"다른 작성자의 글을 변경하려는 시도입니다.","public_consent":true}',gen_random_uuid());raise exception 'Cross-owner edit allowed';exception when raise_exception then if sqlerrm<>'forbidden' then raise;end if;end;
 begin perform public.community_gateway_write('00000000-0000-4000-8000-000000000003','moderate_post','{"id":"10000000-0000-4000-8000-000000000002","status":"published","text_reviewed":true,"_server_aal":"aal2","_server_anonymous":false,"expected_revision":0}',gen_random_uuid());raise exception 'Stale review allowed';exception when raise_exception then if sqlerrm<>'revision_conflict' then raise;end if;end;
 r:=public.community_gateway_write('00000000-0000-4000-8000-000000000003','moderate_post','{"id":"10000000-0000-4000-8000-000000000002","status":"published","text_reviewed":true,"_server_aal":"aal2","_server_anonymous":false,"expected_revision":1}',rid);
 if r is distinct from public.community_gateway_write('00000000-0000-4000-8000-000000000003','moderate_post','{"id":"10000000-0000-4000-8000-000000000002","status":"published","text_reviewed":true,"_server_aal":"aal2","_server_anonymous":false,"expected_revision":1}',rid) then raise exception 'Idempotency broken';end if;
end $$;
reset role;
do $$ begin
 if exists(select 1 from storage.buckets where id in('community-originals','community-reviewed') and public) then raise exception 'Public bucket';end if;
 if public.community_approved_image_key('10000000-0000-4000-8000-000000000001') is not null then raise exception 'Unknown image leaked';end if;
end $$;
-- Lifecycle assertions below run as the test owner; client/service ACL checks are above.
do $$ declare
 actor uuid:='00000000-0000-4000-8000-000000000001';
 other_actor uuid:='00000000-0000-4000-8000-000000000002';
 admin_actor uuid:='00000000-0000-4000-8000-000000000003';
 post_id uuid;comment_id uuid;idea_id uuid;image_id uuid;
 images uuid[]:='{}';claim jsonb;r jsonb;i integer;
 admin_claims jsonb:='{"_server_aal":"aal2","_server_anonymous":false}';
begin
 post_id:=(public.community_gateway_write(actor,'create_post','{"category":"review","title":"사진 검수 계약","body":"사진 상태와 권한을 확인하는 합성 검수 데이터입니다.","related_content_id":"sci-body","public_consent":true}',gen_random_uuid())->>'id')::uuid;
 for i in 1..5 loop
  image_id:=gen_random_uuid();images:=array_append(images,image_id);
  perform public.community_reserve_image(actor,post_id,image_id,'image/png',100);
 end loop;
 begin perform public.community_reserve_image(actor,post_id,gen_random_uuid(),'image/png',100);raise exception 'Sixth image allowed';exception when raise_exception then if sqlerrm<>'image_limit' then raise;end if;end;
 begin perform public.community_reserve_image(other_actor,post_id,gen_random_uuid(),'image/png',100);raise exception 'Cross-owner image allowed';exception when raise_exception then if sqlerrm<>'forbidden' then raise;end if;end;
 perform public.community_upload_completed(actor,images[1]);
 claim:=public.community_claim_image(actor,images[1]);
 perform public.community_finish_image(images[1],(claim->>'claim')::uuid,repeat('a',64),99,null);
 if public.community_approved_image_key(images[1]) is not null then raise exception 'Unapproved image leaked';end if;
 perform public.community_gateway_write(admin_actor,'moderate_post',admin_claims||jsonb_build_object('id',post_id,'status','published','text_reviewed',true,'expected_revision',1),gen_random_uuid());
 if public.community_approved_image_key(images[1]) is not null then raise exception 'Image bypassed independent approval';end if;
 perform public.community_gateway_write(admin_actor,'moderate_image',admin_claims||jsonb_build_object('id',images[1],'decision','approve','privacy_clear',true),gen_random_uuid());
 if public.community_approved_image_key(images[1]) is distinct from images[1]::text||'.webp' then raise exception 'Approved image missing';end if;
 comment_id:=(public.community_gateway_write(other_actor,'create_comment',jsonb_build_object('post_id',post_id,'body','공개 검수를 기다리는 합성 댓글입니다.','public_consent',true),gen_random_uuid())->>'id')::uuid;
 if exists(select 1 from public.community_public_comments(post_id)) then raise exception 'Unapproved comment leaked';end if;
 perform public.community_gateway_write(admin_actor,'moderate_comment',admin_claims||jsonb_build_object('id',comment_id,'status','published','expected_revision',1),gen_random_uuid());
 if (select count(*) from public.community_public_comments(post_id))<>1 then raise exception 'Approved comment missing';end if;
 idea_id:=(public.community_gateway_write(other_actor,'create_post','{"category":"idea","title":"합성 아이디어","body":"중복 투표를 검증하는 합성 아이디어 제안입니다.","public_consent":true}',gen_random_uuid())->>'id')::uuid;
 perform public.community_gateway_write(admin_actor,'moderate_post',admin_claims||jsonb_build_object('id',idea_id,'status','published','text_reviewed',true,'expected_revision',1),gen_random_uuid());
 for i in 1..2 loop
  perform public.community_gateway_write(actor,'react',jsonb_build_object('post_id',idea_id,'kind','vote','active',true),gen_random_uuid());
 end loop;
 if (select count(*) from public.community_reactions reaction where reaction.post_id=idea_id)<>1 then raise exception 'Duplicate votes';end if;
 perform public.community_gateway_write(actor,'edit_post',jsonb_build_object('id',post_id,'title','합성 후기 수정','body','수정된 내용은 다시 검수를 받아야 합니다.','public_consent',true),gen_random_uuid());
 if exists(select 1 from public.community_public_feed(null,null,post_id)) or exists(select 1 from public.community_public_comments(post_id)) or public.community_approved_image_key(images[1]) is not null then raise exception 'Edit did not hide public content';end if;
 perform public.community_gateway_write(actor,'image_delete',jsonb_build_object('post_id',post_id,'id',images[1]),gen_random_uuid());
 r:=public.community_upload_completed(actor,images[1]);
 if (r->>'accepted')::boolean is distinct from false then raise exception 'Late upload resurrected deleted image';end if;
 begin perform public.community_gateway_write(admin_actor,'moderate_image',admin_claims||jsonb_build_object('id',images[1],'decision','approve','privacy_clear',true),gen_random_uuid());raise exception 'Deleted image approved';exception when raise_exception then if sqlerrm<>'not_found' then raise;end if;end;
 perform public.community_gateway_write(actor,'delete_post',jsonb_build_object('id',post_id),gen_random_uuid());
 if exists(select 1 from public.community_public_feed(null,null,post_id)) then raise exception 'Deleted post leaked';end if;
end $$;
reset role;
rollback;
