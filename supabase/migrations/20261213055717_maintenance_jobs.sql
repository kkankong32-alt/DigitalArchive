-- Server-only scheduled jobs. No administrator/MFA policy is changed.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table community_private.maintenance_jobs(
 name text primary key check(name in ('cleanup','social-sync')),
 endpoint text not null check(endpoint ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/[a-z-]+$'),
 secret_id uuid not null references vault.secrets(id),
 token_hash text not null check(token_hash ~ '^[a-f0-9]{64}$'),
 enabled boolean not null default false,
 last_request_id bigint,
 last_run_at timestamptz,
 last_result jsonb
);
alter table community_private.maintenance_jobs enable row level security;
revoke all on community_private.maintenance_jobs from public,anon,authenticated;

create function public.community_job_authorized(p_name text,p_hash text) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from community_private.maintenance_jobs where name=p_name and enabled and token_hash=p_hash and length(p_hash)=64);
$$;
create function public.community_job_result(p_name text,p_result jsonb) returns void
 language plpgsql security definer set search_path='' as $$
begin
 update community_private.maintenance_jobs set last_run_at=now(),last_result=jsonb_build_object(
 'ok',coalesce((p_result->>'ok')::boolean,false),
 'processed',coalesce((p_result->>'processed')::integer,0),
 'failed',coalesce((p_result->>'failed')::integer,0)) where name=p_name;
end;$$;

create function community_private.configure_job(p_name text,p_endpoint text,p_enabled boolean) returns void
 language plpgsql security definer set search_path='' as $$
declare secret_value text; sid uuid;
begin
 if p_name not in ('cleanup','social-sync') then raise exception 'invalid_job';end if;
 if exists(select 1 from community_private.maintenance_jobs where name=p_name) then
  update community_private.maintenance_jobs set endpoint=p_endpoint,enabled=p_enabled where name=p_name;
 else
  secret_value:=encode(extensions.gen_random_bytes(32),'hex');
  sid:=vault.create_secret(secret_value,'archive-job-'||p_name,'Server scheduler credential; never expose to a client');
  insert into community_private.maintenance_jobs(name,endpoint,secret_id,token_hash,enabled)
   values(p_name,p_endpoint,sid,encode(extensions.digest(secret_value,'sha256'),'hex'),p_enabled);
 end if;
end;$$;

create function community_private.enqueue_job(p_name text) returns bigint
 language plpgsql security definer set search_path='' as $$
declare job community_private.maintenance_jobs; token text; request_id bigint;
begin
 select * into job from community_private.maintenance_jobs where name=p_name and enabled;
 if not found then return null;end if;
 select decrypted_secret into token from vault.decrypted_secrets where id=job.secret_id;
 if token is null then raise exception 'missing_job_credential';end if;
 select net.http_post(url:=job.endpoint,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),body:='{}'::jsonb,timeout_milliseconds:=75000) into request_id;
 update community_private.maintenance_jobs set last_request_id=request_id where name=p_name;
 return request_id;
end;$$;
revoke all on function public.community_job_authorized(text,text),public.community_job_result(text,jsonb) from public,anon,authenticated;
grant execute on function public.community_job_authorized(text,text),public.community_job_result(text,jsonb) to service_role;
revoke all on function community_private.configure_job(text,text,boolean),community_private.enqueue_job(text) from public,anon,authenticated,service_role;
