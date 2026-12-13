"""Preservation and public deployment boundary verification, no external calls."""
from pathlib import Path
import json,hashlib,re,tempfile,shutil
from build_public import verify
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT.parents[1]/'outputs'
baseline=json.loads((OUT/'phase4-baseline-manifest.json').read_text(encoding='utf8'))
protected=[]
for name,sha in baseline.items():
 if not name.startswith('repo/'):continue
 rel=name[5:]
 if rel.startswith(('data/','assets/covers/','assets/social/')) or rel in ['assets/analytics-init.js','assets/analytics.js','assets/vod.js','assets/catalog.js','assets/archive-core.js'] or Path(rel).suffix in ('.png','.webp','.jpg'):
  assert hashlib.sha256((ROOT/rel).read_bytes()).hexdigest()==sha,rel;protected.append(rel)
assert len(list((ROOT/'works').glob('*/index.html')))==23
for p in (ROOT/'works').glob('*/index.html'):assert 'id="work-community"' in p.read_text(encoding='utf8')
source=(ROOT/'assets/community-app.mjs').read_text(encoding='utf8')
assert 'visibility===\'public\'&&w.status===\'published\'' in source
assert "from '../supabase" not in source and "import('../supabase" not in source
dest=Path(json.loads((OUT/'phase4-public-build.json').read_text(encoding='utf8'))['path']);result=verify(dest)
assert not (dest/'supabase').exists() and not(dest/'tests').exists()
# A malicious extra file must be rejected, rather than silently added by a glob.
with tempfile.TemporaryDirectory(prefix='archive-boundary-') as tmp:
 copy=Path(tmp)/'public';shutil.copytree(dest,copy);(copy/'.env').write_text('DUMMY_PRIVATE_FIXTURE=not-a-secret',encoding='utf8')
 try:verify(copy);raise AssertionError('Unexpected file accepted')
 except AssertionError as ex:assert 'unexpected' in str(ex)
result.update({'protectedFiles':len(protected),'gaByteIdentical':True,'extraFileRejected':True,'staticCommunityLinks':23,'result':'PASS'})
(OUT/'phase4-preservation-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result))
