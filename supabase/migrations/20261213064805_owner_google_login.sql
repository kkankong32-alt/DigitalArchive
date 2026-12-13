begin;
-- Opt-in per existing owner. Merely enabling Google sign-in grants no admin role.
alter table public.community_admins add column google_login_allowed boolean not null default false;
create function community_private.admin_session(p_actor uuid,p_aal text,p_anonymous boolean,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_anonymous=false and exists(
  select 1 from public.community_admins a where a.user_id=p_actor and a.active and (
   p_aal='aal2' or (
    p_aal='aal1' and a.role='owner' and a.google_login_allowed
    and exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
     where s.id=p_session and s.user_id=p_actor and not u.is_anonymous and u.email_confirmed_at is not null
     and (s.not_after is null or s.not_after>now())
     and exists(select 1 from auth.mfa_amr_claims m where m.session_id=s.id and m.authentication_method='oauth')
     and not exists(select 1 from auth.mfa_amr_claims m where m.session_id=s.id and m.authentication_method not in('oauth','totp')))
    and exists(select 1 from auth.identities i where i.user_id=p_actor and i.provider='google' and i.identity_data->>'email_verified'='true')
    -- OAuth AMR does not name the provider. Refuse ambiguous multi-provider accounts.
    and not exists(select 1 from auth.identities i where i.user_id=p_actor and i.provider not in('google','email'))
   )
  )
 ),false);
$$;
revoke all on function community_private.admin_session(uuid,text,boolean,uuid) from public,anon,authenticated,service_role;
create or replace function public.community_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select community_private.admin_session(auth.uid(),auth.jwt()->>'aal',coalesce((auth.jwt()->>'is_anonymous')::boolean,true),nullif(auth.jwt()->>'session_id','')::uuid);
$$;
-- Keep the existing gateway body and audit/receipt rules; replace only its auth guard.
do $$declare definition text;old_guard text:='not admin or p_payload->>''_server_aal'' is distinct from ''aal2'' or p_payload->>''_server_anonymous'' is distinct from ''false''';begin
 select pg_get_functiondef('public.community_gateway_write_operations(uuid,text,jsonb,uuid)'::regprocedure) into definition;
 if strpos(definition,old_guard)=0 then raise exception 'gateway_guard_changed';end if;
 execute replace(definition,old_guard,'not community_private.admin_session(p_actor,p_payload->>''_server_aal'',coalesce((p_payload->>''_server_anonymous'')::boolean,true),nullif(p_payload->>''_server_session_id'','''')::uuid)');
end;$$;
drop function public.community_private_image_key(uuid,uuid,text,boolean);
create function public.community_private_image_key(p_actor uuid,p_image uuid,p_aal text,p_anonymous boolean,p_session uuid default null) returns text language plpgsql stable security definer set search_path='' as $$
declare i public.community_post_images;begin
 select * into i from public.community_post_images where id=p_image and deleted_at is null and processing_status='processed' and metadata_stripped;
 if not found then raise exception 'not_found';end if;
 if i.owner_id<>p_actor and not community_private.admin_session(p_actor,p_aal,p_anonymous,p_session) then raise exception 'forbidden';end if;
 return i.processed_key;
end;$$;
revoke all on function public.community_private_image_key(uuid,uuid,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.community_private_image_key(uuid,uuid,text,boolean,uuid) to service_role;
commit;
