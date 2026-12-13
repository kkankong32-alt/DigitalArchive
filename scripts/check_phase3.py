"""Static preservation and security contracts, NOT a database/RLS runtime test."""
from pathlib import Path
import json,zipfile,hashlib,re
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT.parents[1]/'outputs'
backup=json.loads((OUT/'phase3-backup.json').read_text(encoding='utf-8'))
assert hashlib.sha256(Path(backup['backup']).read_bytes()).hexdigest()==backup['sha256']
changed=[];count=0
with zipfile.ZipFile(backup['backup']) as z:
    for name in z.namelist():
        if not name.startswith('repo/') or name.endswith('/'): continue
        p=ROOT/name.removeprefix('repo/');count+=1
        if not p.exists() or hashlib.sha256(p.read_bytes()).digest()!=hashlib.sha256(z.read(name)).digest(): changed.append(str(p.relative_to(ROOT)))
assert not changed,changed
sql=(ROOT/'supabase/migrations/202612120001_community.sql').read_text(encoding='utf-8')
storage=(ROOT/'supabase/migrations/202612120002_storage.sql').read_text(encoding='utf-8')
tables=re.findall(r'create table ([\w.]+)',sql)
assert len(tables)==10
for table in tables: assert f'alter table {table} enable row level security;' in sql
ids=[w['id'] for w in json.loads((ROOT/'data/content.json').read_text(encoding='utf-8'))]
known=sql.split('constraint known_content')[1].split('create table')[0]
assert set(re.findall("'([a-z]+-[a-z-]+)'",known))==set(ids)
assert 'user_metadata' not in sql
assert 'expected_revision' in sql and 'revision_conflict' in sql
assert not re.search(r'grant\s+(?:insert|update|delete)\b.*to\s+(?:anon|authenticated)',sql,re.I)
feed=sql.split('create function public.community_public_feed')[1].split('language sql')[0]
for private in ['author_id','moderation_note','promotion_consent','original_key','reviewed_by']: assert private not in feed
for fn in re.finditer(r'create function [\s\S]+?\$\$;',sql):
    assert "security definer set search_path=''" in fn.group()
assert "'community-originals','community-originals',false" in storage
assert "'community-reviewed','community-reviewed',false" in storage
assert 'private_quarantine' in (ROOT/'supabase/functions/community-upload/index.ts').read_text()
assert '501' in (ROOT/'supabase/functions/image-process/index.ts').read_text()
preview=OUT/'phase3-preview'
for p in preview.glob('*'):
    if p.suffix in ['.js','.mjs','.html','.css']:
        text=p.read_text(encoding='utf-8');assert 'SUPABASE_SERVICE_ROLE_KEY' not in text;assert 'googletagmanager' not in text
assert not (ROOT/'phase3-preview').exists()
result=dict(result='PASS',kind='static contracts only; DB/Edge not executed',phase2FilesByteIdentical=count,backupSha256=backup['sha256'],rlsEnabledTables=len(tables),contentIds=len(ids),publicProjectionExcludesPrivateFields=True,previewOutsideRepository=True,productionArchiveUnchanged=True)
(OUT/'phase3-static-checks.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result,indent=2))
