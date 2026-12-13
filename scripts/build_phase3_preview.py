"""Refresh ONLY the isolated local preview's public catalog snapshot. No archive edits."""
from pathlib import Path
import json, re, shutil
from datetime import datetime, timezone
ROOT = Path(__file__).resolve().parents[1]
PREVIEW = ROOT.parents[1] / 'outputs' / 'phase3-preview'
def build():
    PREVIEW.mkdir(parents=True, exist_ok=True)
    data = json.loads((ROOT/'data/content.json').read_text(encoding='utf-8'))
    public = [w for w in data if w['visibility']=='public' and w['status']=='published']
    text = (ROOT/'assets/vod.js').read_text(encoding='utf-8')
    vod = json.loads(re.search(r'const VIDEOS\s*=\s*(\[.*\])\s*;', text, re.S).group(1))
    resources = [r for w in public for r in w.get('resources', [])]
    output = dict(generatedAt=datetime.now(timezone.utc).isoformat(),
        vodCount=sum(len(c['videos']) for c in vod),
        teacherLinks=sum(r['type']=='teacher-page' for r in resources),
        downloads=sum(r['type']=='download' for r in resources),
        works=[dict(id=w['id'], title=w['title'], description=w['description'], curriculum=w['curriculumLabel'],
                    url=w['gameUrl'], actionLabel=w['actionLabel'],
                    cover='/archive-assets/'+Path(w['thumbnail']['variants'][0]['src']).name) for w in public])
    (PREVIEW/'catalog.js').write_text('window.ARCHIVE_CATALOG='+json.dumps(output, ensure_ascii=False)+';\n', encoding='utf-8')
    shutil.copyfile(ROOT/'supabase/functions/_shared/validation.mjs',PREVIEW/'validation.mjs')
    print(json.dumps({k:v for k,v in output.items() if k!='works'}))
    print(f'{len(public)} works; isolated preview: {PREVIEW}')
if __name__=='__main__': build()
