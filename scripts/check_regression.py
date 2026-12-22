"""Phase 2 preservation and generated-page checks. No network calls."""
from pathlib import Path
import json,re,hashlib,subprocess,zipfile,sys
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
def read(name):return json.loads((ROOT/name).read_text(encoding='utf8'))
old=read('tests/fixtures/phase1.json');new=read('data/content.json');site=read('data/site.json')
old_ids=[t['id'] for t in old['TOOLS']]
assert len(new)==25 and len({t['id'] for t in new})==25
assert [t['id'] for t in new if t['id'] in old_ids]==old_ids
existing=[t for t in new if t['id'] in old_ids]
manifest=read('assets/covers/manifest.json')
for a,b in zip(old['TOOLS'],existing):
 for key in ['id','title','kind','gameUrl','actionLabel','aliases']:assert a.get(key,[])==b.get(key,[]),(a['id'],key)
 assert a['desc']==b['description'] and a['subject']==b['curriculumLabel'] and a['curriculum']==b['curriculum']
 assert a['img']==b['thumbnail']['original'] and a['cover']['variants']==b['thumbnail']['variants']
 # Preserve every original resource, including order. The angle post now opens
 # at the article itself, without the old comment fragment and query key.
 legacy=[dict(r) for r in a['resources']]
 for r in legacy:
  if r['id']=='math-angle-indischool':r['url']=r['url'].split('?')[0]
 expected=[{'id':r['id'],'title':r['title'],'type':r['type'],'url':r['url'],'requiresLogin':r['loginRequired']} for r in b['resources']]
 assert legacy==expected[:len(legacy)]
 assert all(r['type']=='teacher-page' for r in expected[len(legacy):])
 assert a['videos']==[{'id':v['videoId'],'title':v['title'],'url':v['url']} for v in b['videos']]
 assert a.get('isNew',False)==b['provenance']['phase1New']
 if a.get('award'):assert a['award'] in [v.get('legacyLabel',v['label']) for v in b['awards']]
 assert hashlib.sha256((ROOT/a['img']).read_bytes()).hexdigest()==manifest[a['id']]['originalSha256']
 for v in b['thumbnail']['variants']:assert (ROOT/v['src']).is_file()
 page=(ROOT/'works'/b['id']/'index.html').read_text(encoding='utf8')
 assert '<h1>'+b['title'].replace('&','&amp;')+'</h1>' in page
 assert 'rel="canonical" href="'+site['publicBaseUrl']+'works/'+b['id']+'/' in page
 assert page.count('googletagmanager.com/gtag/js?id=G-DC7N6KQBG0')==1
 assert '<meta property="og:title"' in page and '<meta property="og:image"' in page
 assert Image.open(ROOT/'assets/social'/f"{b['id']}.jpg").size==(1200,630)
vod=json.JSONDecoder().raw_decode((ROOT/'assets/vod.js').read_text(encoding='utf8').split('const VIDEOS=',1)[1])[0]
assert vod==old['VIDEOS'] and sum(len(g['videos']) for g in vod)==193
for work in new:
 resources=[r for r in work['resources'] if r['type']=='teacher-page']
 assert len(resources)==1,work['id']
 link=resources[0]
 assert link['loginRequired'] and re.fullmatch(r'https://indischool\.com/boards/(?:libMath|libScience|libExtra|libSociety|together)/[0-9]+',link['url'])
 page=(ROOT/'works'/work['id']/'index.html').read_text(encoding='utf8')
 assert link['url'] in page and all(f in page for f in link.get('files',[]))
 for kind in ['game']+(['quiz'] if any(r['type']=='quiz' for r in work['resources']) else []):
  with Image.open(ROOT/'assets/qr'/f"{work['id']}-{kind}.png") as qr:qr.verify()
baseline=subprocess.check_output(['git','-c','safe.directory='+str(ROOT).replace('\\','/'),'show','1dd6c693d64f312263da6237bb25b980ef9360ea:index.html'],cwd=ROOT).decode('utf8')
h=(ROOT/'index.html').read_text(encoding='utf8')
assert re.findall(r'<iframe[^>]+>',baseline)==re.findall(r'<iframe[^>]+>',h)
assert h.count('googletagmanager.com/gtag/js?id=G-DC7N6KQBG0')==1
backup=ROOT.parents[1]/'outputs/backups/DigitalArchive-phase1-20261212.zip'
originals=[t['img'] for t in old['TOOLS']]+['image09.png']
if '--portable' in sys.argv:
 preserved=read('tests/fixtures/phase1-files.json')
 for name,sha in preserved.items():assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==sha,name
else:
 with zipfile.ZipFile(backup) as z:
  preserved=originals+[n for n in z.namelist() if n.startswith('assets/covers/')]
  for name in preserved:assert (ROOT/name).read_bytes()==z.read(name),name
for script in (ROOT/'assets').glob('*.js'):
 r=subprocess.run(['node','--check',str(script)],capture_output=True,text=True)
 assert r.returncode==0,(str(script),r.stderr)
print(json.dumps({'result':'PASS','works':len(new),'vod':193,'playlists':2,'originalsUnchanged':len(originals),'phase1AssetsUnchanged':len(preserved)-len(originals),'staticPages':len(new),'ogImages':len(new),'allExistingLinksPreserved':True},indent=2))
