"""Read-only/denied-request probes against the explicitly approved disposable staging project."""
from pathlib import Path
import json,urllib.request,urllib.error
OUT=Path(__file__).resolve().parents[3]/'outputs'
config=json.loads((OUT/'phase4-staging-public.json').read_text(encoding='utf8'))
assert config['supabaseUrl']=='https://vajlwogiulcmdxvfywls.supabase.co'
base=config['supabaseUrl'];key=config['publishableKey'];results=[]
def probe(path,method='GET',body=None,expected=(200,)):
 request=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),method=method,headers={'apikey':key,'Content-Type':'application/json'})
 try:
  with urllib.request.urlopen(request,timeout=20) as response:status=response.status;raw=response.read(20000)
 except urllib.error.HTTPError as error:status=error.code;raw=error.read(20000)
 try:result=json.loads(raw)
 except ValueError:result=raw.decode(errors='replace')[:500]
 results.append({'path':path,'method':method,'status':status,'result':result,'pass':status in expected})
probe('/rest/v1/rpc/community_public_settings','POST',{})
probe('/rest/v1/rpc/community_public_feed','POST',{})
probe('/rest/v1/rpc/community_public_stats','POST',{})
probe('/auth/v1/settings')
for table in ['community_posts','community_post_images','community_admins','community_audit_logs']:
 probe('/rest/v1/'+table+'?select=*&limit=1',expected=(401,403))
probe('/rest/v1/community_posts','POST',{'title':'DENIED PROBE'},(401,403))
probe('/rest/v1/rpc/community_gateway_write','POST',{'p_actor':'00000000-0000-4000-8000-000000000001','p_action':'delete_post','p_payload':{'id':'00000000-0000-4000-8000-000000000001'},'p_request_id':'00000000-0000-4000-8000-000000000001'},(401,403))
for name in ['community-write','community-upload','image-process','community-media','community-private-media','community-cleanup']:
 probe('/functions/v1/'+name,'POST',{},(401,403,503))
for bucket in ['community-originals','community-reviewed']:
 probe('/storage/v1/object/public/'+bucket+'/probe.webp',expected=(400,401,403,404))
(OUT/'phase4-remote-http.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps([{'path':r['path'],'status':r['status'],'pass':r['pass']} for r in results],indent=2))
assert all(r['pass'] for r in results),'Unexpected staging API response: see evidence file'
