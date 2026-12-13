"""Build a fresh allowlisted static artifact. Does not push or deploy."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,unquote
import json,hashlib,re,shutil,datetime
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT.parents[1]/'outputs'
def allowed_files():
 items=json.loads((ROOT/'data/content.json').read_text(encoding='utf8'))
 fixed=['index.html','sitemap.xml','assets/ambient.js','assets/analytics-init.js','assets/analytics.js','assets/archive-core.js','assets/archive.js','assets/catalog.js','assets/vod.js','assets/phase2.css','assets/share-page.css','assets/share-page.js',
 'assets/community-config.js','assets/community-route.js','assets/community-api.mjs','assets/community-captcha.mjs','assets/community-photos.mjs','assets/community-save-state.mjs','assets/community-app.mjs','assets/community-admin.mjs','assets/community-widget.mjs','assets/community.css','assets/image-input.mjs','assets/vendor/supabase.js','assets/vendor/supabase-LICENSE.txt',
 'community/index.html','community/admin.html','community/policy.html']
 fixed+=list({w['thumbnail']['original'] for w in items}|{'image09.png'})
 fixed += [v['src'] for w in items for v in w['thumbnail']['variants']]
 fixed += ['assets/covers/hero-960.webp','assets/covers/hero-1672.webp']
 fixed += [f"assets/social/{w['id']}.jpg" for w in items]
 fixed += [f"works/{w['id']}/index.html" for w in items]
 return sorted(set(fixed))
class Links(HTMLParser):
 def __init__(self):super().__init__();self.links=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  for k in ('src','href'):
   if k in a:self.links.append(a[k])
def verify(dest):
 expected=set(allowed_files());actual={str(p.relative_to(dest)).replace('\\','/') for p in dest.rglob('*') if p.is_file()}
 assert actual==expected,{'unexpected':sorted(actual-expected),'missing':sorted(expected-actual)}
 checked=0
 for name in sorted(actual):
  p=dest/name
  assert not any(s in p.parts for s in ['supabase','tests','docs','node_modules','.git','backups'])
  if p.suffix in ('.html','.js','.mjs','.css'):
   text=p.read_text(encoding='utf8');assert not re.search(r'sb_secret_[A-Za-z0-9_-]{12,}|-----BEGIN .*PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.',text),name
   assert 'phase3-preview' not in text and 'sample-output.svg' not in text,name
   if p.suffix in ('.js','.mjs'):
    for module in re.findall(r"(?:from\s*|import\s*\()(['\"])(\.[^'\"]+)\1",text):
     dep=(p.parent/module[1]).resolve();assert dep.is_relative_to(dest.resolve()) and dep.is_file(),(name,module[1])
  if p.suffix=='.html':
   parser=Links();parser.feed(p.read_text(encoding='utf8'))
   for link in parser.links:
    u=urlsplit(link)
    if u.scheme or u.netloc or not u.path:continue
    target=(p.parent/unquote(u.path)).resolve()
    assert target.is_relative_to(dest.resolve()),(name,link)
    if target.is_dir():target=target/'index.html'
    assert target.is_file(),(name,link)
    checked+=1
 return {'publicFiles':len(actual),'localHtmlLinks':checked,'allowlistExact':True,'internalFilesExcluded':True}
def build():
 files=allowed_files();digest=hashlib.sha256(''.join(n+hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in files).encode()).hexdigest()[:12]
 dest=OUT/f'phase4-public-{digest}';dest.mkdir(parents=True,exist_ok=True)
 for name in files:
  p=dest/name;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/name,p)
 result={**verify(dest),'path':str(dest),'buildId':digest,'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
 (OUT/'phase4-public-build.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':build()
