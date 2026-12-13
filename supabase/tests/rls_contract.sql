-- NOT EXECUTED in this workspace: no PostgreSQL / Supabase CLI / Docker installed.
-- ONLY run against a disposable local Supabase database after both migrations.
-- Caller must explicitly: SET app.community_local_test = 'yes';
-- Run with psql ON_ERROR_STOP=1. All fixtures roll back, including failures on connection close.
begin;
do $$ begin
 if current_setting('app.community_local_test',true) is distinct from 'yes' then
  raise exception 'Local disposable test database opt-in required';end if;
end $$;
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
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 if not public.community_is_admin() then raise exception 'Admin missing';end if;
 if not exists(select 1 from public.community_posts where id='10000000-0000-4000-8000-000000000002') then raise exception 'Admin cannot inspect';end if;
 begin update public.community_posts set status='hidden' where id='10000000-0000-4000-8000-000000000001';raise exception 'Admin bypassed gateway';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role service_role;
do $$ declare r jsonb;rid uuid:=gen_random_uuid();begin
 begin perform public.community_gateway_write('00000000-0000-4000-8000-000000000001','edit_post','{"id":"10000000-0000-4000-8000-000000000002","title":"권한 위조","body":"다른 작성자의 글을 변경하려는 시도입니다.","public_consent":true}',gen_random_uuid());raise exception 'Cross-owner edit allowed';exception when raise_exception then if sqlerrm<>'forbidden' then raise;end if;end;
 begin perform public.community_gateway_write('00000000-0000-4000-8000-000000000003','moderate_post','{"id":"10000000-0000-4000-8000-000000000002","status":"published","text_reviewed":true,"expected_revision":0}',gen_random_uuid());raise exception 'Stale review allowed';exception when raise_exception then if sqlerrm<>'revision_conflict' then raise;end if;end;
 r:=public.community_gateway_write('00000000-0000-4000-8000-000000000003','moderate_post','{"id":"10000000-0000-4000-8000-000000000002","status":"published","text_reviewed":true,"expected_revision":1}',rid);
 if r is distinct from public.community_gateway_write('00000000-0000-4000-8000-000000000003','moderate_post','{"id":"10000000-0000-4000-8000-000000000002","status":"published","text_reviewed":true,"expected_revision":1}',rid) then raise exception 'Idempotency broken';end if;
end $$;
reset role;
do $$ begin
 if exists(select 1 from storage.buckets where id in('community-originals','community-reviewed') and public) then raise exception 'Public bucket';end if;
 if public.community_approved_image_key('10000000-0000-4000-8000-000000000001') is not null then raise exception 'Unknown image leaked';end if;
end $$;
rollback;
