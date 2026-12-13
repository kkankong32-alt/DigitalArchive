-- LOCAL DESIGN ARTIFACT. Not applied to any database.
-- All writes must pass the authenticated, CAPTCHA-checked Edge gateway.
begin;
create schema if not exists community_private;
revoke all on schema community_private from public, anon, authenticated;

create table public.community_admins (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null check(role in ('moderator','owner')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete restrict,
  category text not null check(category in ('review','question','idea','news')),
  title text not null check(char_length(title) between 2 and 120),
  body text not null check(char_length(body) between 10 and 10000),
  nickname text not null default '익명 선생님' check(char_length(nickname) between 1 and 30),
  related_content_id text,
  subject text check(char_length(subject)<=50), grade smallint check(grade between 1 and 6),
  semester smallint check(semester in (1,2)), unit text check(char_length(unit)<=100),
  tips text check(char_length(tips)<=2000), improvements text check(char_length(improvements)<=2000),
  question_type text check(question_type in ('usage','bug','device','feature','other')),
  question_state text not null default 'received' check(question_state in ('received','checking','answered','implemented','planned')),
  public_consent boolean not null default false,
  promotion_consent boolean not null default false,
  consent_version text not null default 'community-2026-12-v1',
  consent_at timestamptz not null default now(),
  visibility text not null default 'public' check(visibility in ('public','private')),
  status text not null default 'pending' check(status in ('pending','published','rejected','hidden','deleted')),
  moderation_note text, moderated_by uuid references auth.users(id), moderated_at timestamptz,
  admin_answer text check(char_length(admin_answer)<=5000),
  revision integer not null default 1,
  content_hash text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  published_at timestamptz, deleted_at timestamptz,
  constraint review_needs_content check(category<>'review' or related_content_id is not null),
  constraint published_needs_consent check(status<>'published' or (public_consent and moderated_by is not null and moderated_at is not null)),
  constraint known_content check(related_content_id is null or related_content_id in (
    'sci-body','math-linegraph','math-binteumeopsi','sci-gas-lab','math-square-exit','math-fraction-cafe',
    'math-triangle-art','math-ruler-island','sci-food-chain','math-patterncraft','math-angle','math-space',
    'math-shape','math-bargraph','sci-supermicro','sci-magnet','sci-water','sci-earthquake','sci-earthmotion',
    'etc-demonhunter','soc-busan','soc-gyeongnam','math-fractioncraft'))
);
create table public.community_post_images (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references public.community_posts(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  original_key text not null unique, processed_key text unique,
  mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size integer not null check(byte_size between 1 and 5242880),
  position smallint not null check(position between 0 and 4),
  processing_status text not null default 'reserved' check(processing_status in ('reserved','uploaded','processing','processed','failed')),
  moderation_status text not null default 'pending' check(moderation_status in ('pending','approved','rejected')),
  metadata_stripped boolean not null default false,
  privacy_review text not null default 'pending' check(privacy_review in ('pending','clear','blocked')),
  processed_sha256 text, reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(post_id,position),
  constraint processed_before_approved check(moderation_status<>'approved' or (
    processing_status='processed' and metadata_stripped and privacy_review='clear'
    and processed_key is not null and processed_sha256 is not null and reviewed_by is not null and reviewed_at is not null))
);
create table public.community_comments (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  nickname text not null default '익명 선생님' check(char_length(nickname) between 1 and 30),
  body text not null check(char_length(body) between 2 and 2000),
  public_consent boolean not null default false,
  status text not null default 'pending' check(status in ('pending','published','rejected','hidden','deleted')),
  moderated_by uuid references auth.users(id), moderated_at timestamptz,
  revision integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(status<>'published' or (public_consent and moderated_by is not null))
);
create table public.community_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('helpful','vote')), created_at timestamptz not null default now(),
  primary key(post_id,actor_id,kind)
);
create table public.community_reports (
  id uuid primary key default gen_random_uuid(), reporter_id uuid not null references auth.users(id) on delete restrict,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  reason text not null check(char_length(reason) between 2 and 1000),
  status text not null default 'pending' check(status in ('pending','reviewed','resolved','dismissed')),
  resolution text, resolved_by uuid references auth.users(id), resolved_at timestamptz,
  created_at timestamptz not null default now(), check(num_nonnulls(post_id,comment_id)=1)
);
create table public.community_audit_logs (
  id bigint generated always as identity primary key, actor_id uuid references auth.users(id),
  action text not null, target_id uuid, details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.community_suggestions (
  post_id uuid primary key references public.community_posts(id) on delete cascade,
  merged_into uuid references public.community_posts(id) on delete restrict,
  development_state text not null default 'received' check(development_state in ('received','reviewing','planned','not_planned','implemented')),
  decision_note text, updated_at timestamptz not null default now(), check(merged_into is null or merged_into<>post_id)
);
create table community_private.rate_buckets (
  actor_id uuid not null, bucket text not null, window_start timestamptz not null, hits integer not null,
  primary key(actor_id,bucket,window_start)
);
create table community_private.write_receipts (
  actor_id uuid not null, request_id uuid not null, request_hash text not null,
  response jsonb not null, created_at timestamptz not null default now(),primary key(actor_id,request_id)
);

create index community_posts_feed on public.community_posts(category,published_at desc) where status='published' and visibility='public';
create index community_posts_owner on public.community_posts(author_id,created_at desc);
create index community_posts_related on public.community_posts(related_content_id,status);
create index community_images_post on public.community_post_images(post_id);
create index community_comments_post on public.community_comments(post_id,status);
create index community_comments_owner on public.community_comments(author_id);
create index community_reports_pending on public.community_reports(status,created_at);
create index community_reactions_actor on public.community_reactions(actor_id);

create function public.community_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.community_admins where user_id=auth.uid() and active);
$$;
revoke all on function public.community_is_admin() from public,anon;
grant execute on function public.community_is_admin() to authenticated;

-- Private base rows are never granted to the anonymous/public reader. Public projections are separate RPCs.
alter table public.community_admins enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_post_images enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_reactions enable row level security;
alter table public.community_reports enable row level security;
alter table public.community_audit_logs enable row level security;
alter table public.community_suggestions enable row level security;
alter table community_private.rate_buckets enable row level security;
alter table community_private.write_receipts enable row level security;
revoke all on public.community_admins,public.community_posts,public.community_post_images,public.community_comments,
 public.community_reactions,public.community_reports,public.community_audit_logs,public.community_suggestions from public,anon,authenticated;
grant all on public.community_admins,public.community_posts,public.community_post_images,public.community_comments,
 public.community_reactions,public.community_reports,public.community_audit_logs,public.community_suggestions to service_role;
grant select on public.community_admins,public.community_posts,public.community_post_images,public.community_comments,
 public.community_reactions,public.community_reports,public.community_audit_logs,public.community_suggestions to authenticated;
create policy admins_read_self on public.community_admins for select to authenticated using(user_id=auth.uid());
create policy posts_read_owner_admin on public.community_posts for select to authenticated using(author_id=auth.uid() or public.community_is_admin());
create policy images_read_owner_admin on public.community_post_images for select to authenticated using(owner_id=auth.uid() or public.community_is_admin());
create policy comments_read_owner_admin on public.community_comments for select to authenticated using(author_id=auth.uid() or public.community_is_admin());
create policy reactions_read_self_admin on public.community_reactions for select to authenticated using(actor_id=auth.uid() or public.community_is_admin());
create policy reports_read_self_admin on public.community_reports for select to authenticated using(reporter_id=auth.uid() or public.community_is_admin());
create policy audit_read_admin on public.community_audit_logs for select to authenticated using(public.community_is_admin());
create policy suggestions_read_owner_admin on public.community_suggestions for select to authenticated using(
 public.community_is_admin() or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=auth.uid()));
-- No client INSERT/UPDATE/DELETE grants or policies, even for administrators: gateway-only mutations.

create function public.community_public_feed(p_category text default null,p_content_id text default null,p_post_id uuid default null,p_limit integer default 30,p_offset integer default 0)
returns table(id uuid,category text,title text,body text,nickname text,related_content_id text,subject text,grade smallint,semester smallint,unit text,tips text,
 question_type text,question_state text,admin_answer text,published_at timestamptz,updated_at timestamptz,helpful_count bigint,vote_count bigint,image_ids uuid[],merged_into uuid)
language sql stable security definer set search_path='' as $$
 select p.id,p.category,p.title,p.body,p.nickname,p.related_content_id,p.subject,p.grade,p.semester,p.unit,p.tips,
 p.question_type,p.question_state,p.admin_answer,p.published_at,p.updated_at,
 (select count(*) from public.community_reactions r where r.post_id=p.id and r.kind='helpful'),
 (select count(*) from public.community_reactions r where r.post_id=p.id and r.kind='vote'),
 array(select i.id from public.community_post_images i where i.post_id=p.id and i.moderation_status='approved'
   and i.processing_status='processed' and i.metadata_stripped and i.privacy_review='clear' order by i.position),
 (select s.merged_into from public.community_suggestions s join public.community_posts target on target.id=s.merged_into
   where s.post_id=p.id and target.status='published' and target.visibility='public')
 from public.community_posts p where p.status='published' and p.visibility='public' and p.public_consent
 and (p_category is null or p.category=p_category) and (p_content_id is null or p.related_content_id=p_content_id)
 and (p_post_id is null or p.id=p_post_id)
 order by p.published_at desc,p.id limit least(greatest(p_limit,1),50) offset least(greatest(p_offset,0),10000);
$$;
create function public.community_public_comments(p_post_id uuid)
returns table(id uuid,nickname text,body text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select c.id,c.nickname,c.body,c.created_at from public.community_comments c join public.community_posts p on p.id=c.post_id
 where c.post_id=p_post_id and c.status='published' and c.public_consent and p.status='published' and p.visibility='public' and p.public_consent
 order by c.created_at,c.id limit 200;
$$;
create function public.community_public_stats()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('approved_reviews',(select count(*) from public.community_posts where status='published' and visibility='public' and public_consent and category='review'),
 'approved_images',(select count(*) from public.community_post_images i join public.community_posts p on p.id=i.post_id where p.status='published' and p.visibility='public' and p.public_consent and i.moderation_status='approved' and i.metadata_stripped and i.privacy_review='clear' and i.processing_status='processed'),
 'source','community_postgres','period','current published records','refreshed_at',now());
$$;
revoke all on function public.community_public_feed(text,text,uuid,integer,integer),public.community_public_comments(uuid),public.community_public_stats() from public;
grant execute on function public.community_public_feed(text,text,uuid,integer,integer),public.community_public_comments(uuid),public.community_public_stats() to anon,authenticated;

-- A transaction-scoped per-actor limiter. IP/bot controls are additionally enforced at the gateway/Auth.
create function community_private.consume(p_actor uuid,p_bucket text,p_max integer,p_seconds integer) returns void language plpgsql security definer set search_path='' as $$
declare n integer; w timestamptz;
begin
 w:=to_timestamp(floor(extract(epoch from clock_timestamp())/p_seconds)*p_seconds);
 insert into community_private.rate_buckets values(p_actor,p_bucket,w,1)
 on conflict(actor_id,bucket,window_start) do update set hits=community_private.rate_buckets.hits+1 returning hits into n;
 if n>p_max then raise exception 'rate_limited' using errcode='P0001';end if;
end;$$;

create function public.community_gateway_write(p_actor uuid,p_action text,p_payload jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.community_posts; c public.community_comments; r jsonb; receipt community_private.write_receipts;
 item_id uuid; admin boolean; body_text text; request_hash text; merged uuid;
begin
 if p_actor is null or not exists(select 1 from auth.users where id=p_actor) then raise exception 'unauthorized';end if;
 if p_request_id is null then raise exception 'request_id_required';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,0));
 request_hash:=md5(p_action||p_payload::text);
 select * into receipt from community_private.write_receipts where actor_id=p_actor and request_id=p_request_id;
 if found then if receipt.request_hash<>request_hash then raise exception 'idempotency_conflict';end if;return receipt.response;end if;
 admin:=exists(select 1 from public.community_admins where user_id=p_actor and active);
 perform community_private.consume(p_actor,'all_writes',60,3600);
 if p_action='create_post' then
   perform community_private.consume(p_actor,'posts',5,3600);
   if p_payload->>'category'='news' and not admin then raise exception 'forbidden';end if;
   if not coalesce((p_payload->>'public_consent')::boolean,false) then raise exception 'consent_required';end if;
   body_text:=btrim(p_payload->>'body');
   if exists(select 1 from public.community_posts where author_id=p_actor and content_hash=md5(body_text) and created_at>now()-interval '24 hours' and status<>'deleted') then raise exception 'duplicate_post';end if;
   insert into public.community_posts(author_id,category,title,body,nickname,related_content_id,subject,grade,semester,unit,tips,improvements,question_type,public_consent,promotion_consent,content_hash)
   values(p_actor,p_payload->>'category',btrim(p_payload->>'title'),body_text,coalesce(nullif(btrim(p_payload->>'nickname'),''),'익명 선생님'),
     nullif(p_payload->>'related_content_id',''),nullif(p_payload->>'subject',''),nullif(p_payload->>'grade','')::smallint,nullif(p_payload->>'semester','')::smallint,
     p_payload->>'unit',p_payload->>'tips',p_payload->>'improvements',nullif(p_payload->>'question_type',''),true,coalesce((p_payload->>'promotion_consent')::boolean,false),md5(body_text)) returning id into item_id;
   if p_payload->>'category'='idea' then insert into public.community_suggestions(post_id) values(item_id);end if;
   r:=jsonb_build_object('id',item_id,'status','pending');
 elsif p_action in ('edit_post','delete_post','moderate_post','answer_question','merge_idea') then
   select * into p from public.community_posts where id=(p_payload->>'id')::uuid for update;
   if not found then raise exception 'not_found';end if;
   item_id:=p.id;
   if p_action in ('edit_post','delete_post') and p.author_id<>p_actor then raise exception 'forbidden';end if;
   if p_action in ('moderate_post','answer_question','merge_idea') and not admin then raise exception 'forbidden';end if;
   if p_action='edit_post' then
     if p.status in ('deleted','hidden') then raise exception 'not_editable';end if;
     if not coalesce((p_payload->>'public_consent')::boolean,false) then raise exception 'consent_required';end if;
     update public.community_posts set title=btrim(p_payload->>'title'),body=btrim(p_payload->>'body'),
       nickname=coalesce(nullif(btrim(p_payload->>'nickname'),''),'익명 선생님'),public_consent=true,
       promotion_consent=coalesce((p_payload->>'promotion_consent')::boolean,false),consent_at=now(),
       status='pending',revision=revision+1,updated_at=now(),moderated_by=null,moderated_at=null,content_hash=md5(btrim(p_payload->>'body')) where id=p.id;
   elsif p_action='delete_post' then
     update public.community_posts set status='deleted',visibility='private',deleted_at=now(),updated_at=now() where id=p.id;
   elsif p_action='moderate_post' then
     if p.status='deleted' or p_payload->>'status' not in ('published','rejected','hidden','deleted') then raise exception 'invalid_transition';end if;
     if (p_payload->>'expected_revision')::integer is distinct from p.revision then raise exception 'revision_conflict';end if;
     if p_payload->>'status'='published' and not coalesce((p_payload->>'text_reviewed')::boolean,false) then raise exception 'review_required';end if;
     update public.community_posts set status=p_payload->>'status',moderated_by=p_actor,moderated_at=now(),moderation_note=left(p_payload->>'note',1000),updated_at=now(),
       published_at=case when p_payload->>'status'='published' then coalesce(published_at,now()) else published_at end,
       deleted_at=case when p_payload->>'status'='deleted' then now() else deleted_at end where id=p.id;
   elsif p_action='answer_question' then
     if p.category<>'question' or p.status='deleted' then raise exception 'invalid_target';end if;
     update public.community_posts set admin_answer=p_payload->>'answer',question_state=p_payload->>'question_state',updated_at=now() where id=p.id;
   else
     merged:=(p_payload->>'target_id')::uuid;
     -- Serialize merge graph changes; no chained/cyclic merges or silent vote transfer.
     perform pg_advisory_xact_lock(946032);
     if p.category<>'idea' or p.id=merged or p.status<>'published' then raise exception 'invalid_merge';end if;
     if not exists(select 1 from public.community_posts where id=merged and category='idea' and status='published' and visibility='public')
       or exists(select 1 from public.community_suggestions where (post_id=merged and merged_into is not null) or merged_into=p.id) then raise exception 'invalid_merge';end if;
     update public.community_suggestions set merged_into=merged,decision_note=left(p_payload->>'note',1000),updated_at=now() where post_id=p.id;
   end if;
   r:=jsonb_build_object('id',p.id,'ok',true);
 elsif p_action='create_comment' then
   perform community_private.consume(p_actor,'comments',10,600);
   select * into p from public.community_posts where id=(p_payload->>'post_id')::uuid;
   if not found or p.status<>'published' or p.visibility<>'public' then raise exception 'not_found';end if;
   if not coalesce((p_payload->>'public_consent')::boolean,false) then raise exception 'consent_required';end if;
   insert into public.community_comments(post_id,author_id,nickname,body,public_consent) values(p.id,p_actor,
    coalesce(nullif(btrim(p_payload->>'nickname'),''),'익명 선생님'),btrim(p_payload->>'body'),true) returning id into item_id;
   r:=jsonb_build_object('id',item_id,'status','pending');
 elsif p_action in ('edit_comment','delete_comment','moderate_comment') then
   select * into c from public.community_comments where id=(p_payload->>'id')::uuid for update;
   if not found then raise exception 'not_found';end if;item_id:=c.id;
   if p_action='moderate_comment' then
     if not admin or c.status='deleted' or p_payload->>'status' not in ('published','rejected','hidden','deleted') then raise exception 'forbidden';end if;
     if (p_payload->>'expected_revision')::integer is distinct from c.revision then raise exception 'revision_conflict';end if;
     update public.community_comments set status=p_payload->>'status',moderated_by=p_actor,moderated_at=now(),updated_at=now() where id=c.id;
   else
     if c.author_id<>p_actor then raise exception 'forbidden';end if;
     if p_action='delete_comment' then update public.community_comments set status='deleted',updated_at=now() where id=c.id;
     else
       if c.status in ('hidden','deleted') then raise exception 'not_editable';end if;
       update public.community_comments set body=btrim(p_payload->>'body'),status='pending',revision=revision+1,moderated_by=null,moderated_at=null,updated_at=now() where id=c.id;
     end if;
   end if;r:=jsonb_build_object('id',c.id,'ok',true);
 elsif p_action='react' then
   perform community_private.consume(p_actor,'reactions',30,60);
   select * into p from public.community_posts where id=(p_payload->>'post_id')::uuid;
   if not found or p.status<>'published' or p.visibility<>'public' then raise exception 'not_found';end if;
   if p_payload->>'kind'='vote' and (p.category<>'idea' or exists(select 1 from public.community_suggestions where post_id=p.id and merged_into is not null)) then raise exception 'invalid_vote';end if;
   if coalesce((p_payload->>'active')::boolean,false) then
     insert into public.community_reactions(post_id,actor_id,kind) values(p.id,p_actor,p_payload->>'kind') on conflict do nothing;
   else delete from public.community_reactions where post_id=p.id and actor_id=p_actor and kind=p_payload->>'kind';end if;
   item_id:=p.id;r:=jsonb_build_object('ok',true);
 elsif p_action='report' then
   perform community_private.consume(p_actor,'reports',5,3600);
   if p_payload->>'post_id' is not null then
     if not exists(select 1 from public.community_posts where id=(p_payload->>'post_id')::uuid and status='published' and visibility='public') then raise exception 'not_found';end if;
   else
     if not exists(select 1 from public.community_comments c join public.community_posts p on p.id=c.post_id where c.id=(p_payload->>'comment_id')::uuid and c.status='published' and p.status='published' and p.visibility='public') then raise exception 'not_found';end if;
   end if;
   insert into public.community_reports(reporter_id,post_id,comment_id,reason) values(p_actor,(p_payload->>'post_id')::uuid,(p_payload->>'comment_id')::uuid,left(p_payload->>'reason',1000)) returning id into item_id;
   r:=jsonb_build_object('id',item_id,'ok',true);
 elsif p_action='resolve_report' then
   if not admin then raise exception 'forbidden';end if;
   item_id:=(p_payload->>'id')::uuid;
   update public.community_reports set status=p_payload->>'status',resolution=left(p_payload->>'note',1000),resolved_by=p_actor,resolved_at=now() where id=item_id;
   if not found then raise exception 'not_found';end if;r:=jsonb_build_object('ok',true);
 elsif p_action='moderate_image' then
   if not admin then raise exception 'forbidden';end if;
   item_id:=(p_payload->>'id')::uuid;
   if p_payload->>'decision'='approve' then
     if not coalesce((p_payload->>'privacy_clear')::boolean,false) then raise exception 'privacy_review_required';end if;
     update public.community_post_images set moderation_status='approved',privacy_review='clear',reviewed_by=p_actor,reviewed_at=now()
      where id=item_id and processing_status='processed' and metadata_stripped and processed_key is not null and processed_sha256 is not null;
   elsif p_payload->>'decision'='reject' then
     update public.community_post_images set moderation_status='rejected',privacy_review='blocked',reviewed_by=p_actor,reviewed_at=now() where id=item_id;
   else raise exception 'invalid_decision';end if;
   if not found then raise exception 'image_not_processed';end if;r:=jsonb_build_object('ok',true);
 else raise exception 'unknown_action';end if;
 insert into public.community_audit_logs(actor_id,action,target_id,details) values(p_actor,p_action,item_id,jsonb_build_object('request_id',p_request_id));
 insert into community_private.write_receipts values(p_actor,p_request_id,request_hash,r,now());return r;
end;$$;
revoke all on function community_private.consume(uuid,text,integer,integer) from public,anon,authenticated;
revoke all on function public.community_gateway_write(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.community_gateway_write(uuid,text,jsonb,uuid) to service_role;
commit;
