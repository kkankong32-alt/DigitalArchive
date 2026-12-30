"""Compose the public design preview from existing content; no API/auth/deploy side effects."""
from pathlib import Path
import json,re,html,shutil
import build_catalog,build_public
R=Path(__file__).resolve().parents[1];O=R.parents[1]/'outputs';esc=html.escape

def update_profile_awards():
 # The standalone profile is also accessible from existing shared links.
 cards=[]
 for t in build_catalog.read('data/content.json'):
  for award in t['awards']:
   official=award['verification']=='verified' and award.get('source')
   if not official and award['verification']!='creator-confirmed':continue
   url=f"../works/{t['id']}/"
   result=(f'<a class="source" href="{esc(award["source"])}" target="_blank" rel="noopener noreferrer">주최기관 공식 결과 보기 ↗</a>' if official else '')
   cards.append(f'<article><div class="eyebrow"><a href="{url}">{esc(t["title"])}</a></div><h3>{esc(award["label"])}</h3>{result}</article>')
 path=R/'about/index.html'
 html=path.read_text(encoding='utf8')
 block='<section class="profile-section"><h2>프로젝트와 수상</h2><div>'+('<hr>'.join(cards))+'</div></section>'
 html,count=re.subn(r'<!-- PROFILE AWARDS -->.*?<!-- /PROFILE AWARDS -->',lambda _: '<!-- PROFILE AWARDS -->\n'+block+'\n<!-- /PROFILE AWARDS -->',html,flags=re.S)
 assert count==1
 path.write_text(html,encoding='utf8')

def improve_pages():
 update_profile_awards()
 for t in build_catalog.read('data/content.json'):
  p=R/f"works/{t['id']}/index.html";s=p.read_text(encoding='utf8')
  s=s.replace('</head>', '<link rel="icon" type="image/png" href="../../assets/studio/throin-logo.png"></head>')
  # Replace a previous generated enhancement, making repeated builds idempotent.
  s=re.sub(r'<!-- PHASE5 CONTEXT -->.*?<!-- /PHASE5 CONTEXT -->','',s,flags=re.S)
  facts=[('교과·단원',t.get('curriculumLabel')),('지원 기기',' · '.join(t.get('devices',[])))]
  if t.get('players'):facts.append(('참여 인원',str(t['players']['min'])+'인' if t['players']['min']==t['players']['max'] else str(t['players']['min'])+'~'+str(t['players']['max'])+'인'))
  extra='<dl class="work-facts">'+''.join(f'<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>' for k,v in facts if v)+'</dl>'
  for title,key in [('제작 의도','intent'),('탐구·활용 목표','learningGoals'),('주요 기능','features'),('활용 순서','usageGuide')]:
   values=t.get(key);values=values if isinstance(values,list) else [values] if values else []
   if values:extra+=f'<section><h2>{title}</h2><ul>'+''.join(f'<li>{esc(v)}</li>' for v in values)+'</ul></section>'
  awards=[a for a in t['awards'] if a['verification']=='verified' and a.get('source')]
  for a in t['awards']:
   if a['verification']=='creator-confirmed':extra+=f'<section><h2>작품 수상</h2><p>✦ {esc(a["label"])}</p></section>'
  if awards:extra+='<section><h2>작품 수상</h2>'+''.join(f'<p><a href="{esc(a["source"])}" target="_blank" rel="noopener noreferrer">{esc(a["label"])} · 공식 결과 ↗</a></p>' for a in awards)+'</section>'
  s=s.replace('<section id="work-community">','<!-- PHASE5 CONTEXT -->'+extra+'<!-- /PHASE5 CONTEXT --><section id="work-community">')
  # Clearly separate online entry activities from actual teacher files.
  resources=t['resources'];teacher=[r for r in resources if r['type'] in ['teacher-page','download']];online=[r for r in resources if r['type'] in ['quiz','web-worksheet']]
  def teacher_info(r):
   return esc(' · '.join(r.get('files',[]))) or '수업 활용 안내와 예시 보기'
  def links(rs):
   return ''.join(f'<a class="resource-link" href="{esc(r["url"])}" target="_blank" rel="noopener noreferrer" data-action="{"quiz_open" if r["type"]=="quiz" else "worksheet_open" if r["type"]=="web-worksheet" else "resource_open"}" data-resource-id="{esc(r["id"])}" data-resource-type="{r["type"]}"><span>{esc(r["title"])}</span><small>{"외부 로그인 필요 · " if r.get("loginRequired") else ""}{teacher_info(r) if r["type"]=="teacher-page" else "웹 퀴즈" if r["type"]=="quiz" else "웹 활동" if r["type"]=="web-worksheet" else esc(r["format"])}</small></a>' for r in rs)
  content=('<section><h2>수업 전 웹 활동</h2><div class="resources">'+links(online)+'</div></section>' if online else '')
  content+='<section><h2>교사용 자료</h2>'+('<div class="resources">'+links(teacher)+'</div>' if teacher else '<p class="muted">연결된 PPT·PDF·활동지 파일이 없습니다. 프로그램은 바로 체험할 수 있습니다.</p>')+'</section>'
  s=re.sub(r'<section><h2>웹 활동과 교사용 자료</h2>.*?</section>',content,s,flags=re.S) if resources else s.replace('<section id="work-community">',content+'<section id="work-community">')
  p.write_text(s,encoding='utf8')

def allowed_files():
 qr=[]
 for work in build_catalog.read('data/content.json'):
  qr.append(f"assets/qr/{work['id']}-game.png")
  if any(r['type']=='quiz' for r in work['resources']):
   qr.append(f"assets/qr/{work['id']}-quiz.png")
 studio=['assets/studio.css',
         'assets/studio-base.css',
         'assets/studio.js',
         'assets/vivasam-2027.css',
         'assets/vivasam-2027.js',
         'assets/studio/vivasam-2027.png',
         'assets/studio/game.jpg',
         'assets/studio/throin-logo.png',
         'assets/fonts/SUIT.woff2',
         'assets/fonts/SUIT-OFL.txt',
         'assets/fonts/NotoSerifKR-OFL.txt',
         'assets/fonts/StudioSerif.ttf',
         'assets/studio/future.webp',
         'assets/studio/studio.webp',
         'assets/studio/works.webp',
         'assets/studio/objects.webp']
 return build_public.allowed_files()+studio+qr+['assets/brand.css','assets/archive.css','assets/phase5.js','assets/profile.css','assets/brand/creation-still-life.webp','assets/fonts/PretendardVariable.woff2','assets/fonts/OFL.txt','data/editorial.json','data/social-content.json','about/index.html']

def build():
 build_catalog.build();improve_pages()
 sitemap=R/'sitemap.xml';xml=sitemap.read_text(encoding='utf8');base=build_catalog.read('data/site.json')['publicBaseUrl'];sitemap.write_text(xml.replace('</urlset>','<url><loc>'+esc(base+'about/')+'</loc></url></urlset>'),encoding='utf8')
 # Keep Phase 4 artifact and server unchanged; Phase 5 uses its own exact allowlist.
 names=allowed_files()
 dest=O/'phase5-preview';dest.mkdir(parents=True,exist_ok=True)
 for name in sorted(set(names)):
  target=dest/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/name,target)
 expected=set(names);actual={p.relative_to(dest).as_posix() for p in dest.rglob('*') if p.is_file()};assert actual==expected,(actual-expected,expected-actual)
 result={'path':str(dest),'files':len(actual),'workPages':len(build_catalog.read('data/content.json')),'communityDefaultOff':True}
 (O/'phase5-build.json').write_text(json.dumps(result,indent=2),encoding='utf8');print(json.dumps(result))
if __name__=='__main__':build()
