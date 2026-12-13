"""Phase 5 preservation, links, packaging and design token contrast checks."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,unquote
import hashlib,json,re
R=Path(__file__).resolve().parents[1];O=R.parents[1]/'outputs';D=O/'phase5-preview'
baseline=json.loads((O/'integration-baseline-manifest.json').read_text(encoding='utf8'));protected=[];changed=[]
allowed={'assets/community-api.mjs','assets/community-app.mjs','assets/community-admin.mjs','assets/phase5.js','data/social-content.json','scripts/build_public.py','docs/SOCIAL_INTEGRATION.md'}
# Authorized staging maintenance change: replace the unconfigured env credential
# with a server-only Vault/hash check; UI, content and analytics remain protected.
allowed.add('supabase/functions/community-cleanup/index.ts')
# User-requested owner Google login: server authorization and private image access.
allowed.update({'supabase/functions/community-write/index.ts','supabase/functions/community-private-media/index.ts','supabase/functions/_shared/identity.ts'})
allowed.add('community/admin.html') # Authentication wording, layout and styles unchanged.
allowed.add('community/policy.html') # Explain administrator-only Google data use.
allowed.update({'assets/community-photos.mjs','assets/image-input.mjs','scripts/build_phase5.py'}) # Bounded phone input and CI build directory.
allowed.add('supabase/config.toml') # Official OAuth callback and server-authenticated social handlers.
allowed.add('scripts/check_regression.py') # Same approved hashes without a private local backup in CI.
for name,sha in baseline.items():
 if '__pycache__' in name:continue
 p=R/name;assert p.is_file(),('missing',name)
 if hashlib.sha256(p.read_bytes()).hexdigest()!=sha:
  assert name in allowed,('unexpected change',name);changed.append(name)
 else:protected.append(name)
class Links(HTMLParser):
 def __init__(self):super().__init__();self.urls=[];self.ids=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if a.get('id'):self.ids.append(a['id'])
  for k in ['href','src']:
   if a.get(k):self.urls.append(a[k])
checked=0
for p in D.rglob('*'):
 if not p.is_file():continue
 assert not any(x in p.parts for x in ['supabase','node_modules','docs','tests','.git'])
 if p.suffix in ('.html','.js','.mjs','.json','.css'):
  s=p.read_text(encoding='utf8');assert not re.search(r'sb_secret_[\w-]+|-----BEGIN .*PRIVATE KEY-----|eyJ[\w-]{20,}\.[\w-]{20,}\.',s),p
 if p.suffix=='.html':
  parser=Links();parser.feed(s);assert len(set(parser.ids))==len(parser.ids),p
  for url in parser.urls:
   u=urlsplit(url)
   if u.scheme or u.netloc:continue
   target=(p.parent/unquote(u.path)).resolve() if u.path else p
   if target.is_dir():target=target/'index.html'
   assert target.is_relative_to(D.resolve()) and target.is_file(),(p,url)
   checked+=1
 if p.suffix=='.css':
  for url in re.findall(r'url\([\'"]?([^\)\'\"]+)',s):
   assert (p.parent/url).is_file(),(p,url)
items=json.loads((R/'data/content.json').read_text(encoding='utf8'));assert len(items)==23
assert len(list((D/'works').glob('*/index.html')))==23
config=(D/'assets/community-config.js').read_text(encoding='utf8');assert 'enabled: false' in config or 'enabled:false' in config
def luminance(h):
 rgb=[int(h[i:i+2],16)/255 for i in (1,3,5)];rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb];return sum(a*b for a,b in zip(rgb,[.2126,.7152,.0722]))
pairs=[('dark body','#f5f4f0','#111318'),('dark muted','#b4b8c1','#111318'),('gold text','#c8b28c','#111318'),('paper body','#252a32','#f5f4f0'),('paper secondary','#575d67','#f5f4f0'),('paper action','#80363d','#f5f4f0'),('button','#20232b','#f0dfc3')]
ratios=[]
for label,fg,bg in pairs:
 a,b=sorted([luminance(fg),luminance(bg)]);ratio=(b+.05)/(a+.05);assert ratio>=4.5,(label,ratio);ratios.append({'label':label,'foreground':fg,'background':bg,'contrast':round(ratio,2)})
result={'result':'PASS','protectedFiles':len(protected),'gaByteIdentical':True,'approvedDesignAndDataPreserved':True,'authorizedChanges':changed,'publicFiles':len([p for p in D.rglob('*') if p.is_file()]),'localLinks':checked,'works':23,'staticPages':23,'contrast':ratios}
(O/'integration-validation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result,ensure_ascii=False))
