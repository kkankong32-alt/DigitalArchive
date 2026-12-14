"""Build only the allowlisted Pages artifact. Never commits, pushes or deploys."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,unquote
import argparse,hashlib,json,os,re,shutil,zipfile
import build_phase5
R=Path(__file__).resolve().parents[1];O=R.parents[1]/'outputs'

def live_config():
 if os.environ.get('ARCHIVE_LAUNCH_READY')!='true':raise ValueError('Launch verification is not approved')
 u=os.environ.get('ARCHIVE_SUPABASE_URL','');k=os.environ.get('ARCHIVE_PUBLISHABLE_KEY','');t=os.environ.get('ARCHIVE_TURNSTILE_SITE_KEY','')
 if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co',u) or not re.fullmatch(r'sb_publishable_[\w-]+',k) or not re.fullmatch(r'0x4[\w-]{15,30}',t):raise ValueError('Missing public runtime configuration')
 return 'window.COMMUNITY_CONFIG = Object.freeze('+json.dumps(dict(enabled=True,supabaseUrl=u,publishableKey=k,turnstileSiteKey=t,photosVerified=True,adminEnabled=True,googleLoginEnabled=True,googleLoginPreferred=True,socialOAuthEnabled=os.environ.get('ARCHIVE_META_OAUTH_READY')=='true'))+');\n'

def verify(dest,names):
 actual={p.relative_to(dest).as_posix() for p in dest.rglob('*') if p.is_file()}
 assert actual==set(names),('artifact allowlist mismatch',sorted(actual-set(names)))
 for p in dest.rglob('*'):
  assert not p.is_symlink(),p
  if p.is_file() and p.suffix in ('.js','.mjs','.html','.css','.json'):
   text=p.read_text(encoding='utf8')
   assert not re.search(r'sb_secret_[\w-]+|GOCSPX-[\w-]+|-----BEGIN .*PRIVATE KEY-----|eyJ[\w-]{20,}\.[\w-]{20,}\.',text),('secret-like content',p.name)
   assert not any(term in text for term in ['SUPABASE_SERVICE_ROLE_KEY','TURNSTILE_SECRET_KEY','META_APP_SECRET','INSTAGRAM_APP_SECRET','THREADS_APP_SECRET']),p.name
 assert len(list((dest/'works').glob('*/index.html')))==len(json.loads((R/'data/content.json').read_text(encoding='utf8')))
 return {n:hashlib.sha256((dest/n).read_bytes()).hexdigest() for n in sorted(names)}

def build(live=False):
 # Reject missing launch authorization before changing the public build.
 config=live_config() if live else None
 O.mkdir(parents=True,exist_ok=True)
 build_phase5.build();source=O/'phase5-preview';dest=R/'dist/site';dest.mkdir(parents=True,exist_ok=True)
 names=set(build_phase5.allowed_files())|{'.nojekyll'}
 for name in sorted(names-{'.nojekyll'}):
  src=source/name;assert not src.is_symlink(),name
  target=dest/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,target)
 (dest/'.nojekyll').write_text('',encoding='utf8')
 if config:(dest/'assets/community-config.js').write_text(config,encoding='utf8')
 hashes=verify(dest,names);bundle=O/'DigitalArchive-release-review.zip'
 with zipfile.ZipFile(bundle,'w',compression=zipfile.ZIP_DEFLATED) as z:
  for name in sorted(names):z.write(dest/name,name)
 result={'mode':'live-ready' if live else 'review-services-disabled','path':str(dest),'publicFiles':len(names),'works':len(json.loads((R/'data/content.json').read_text(encoding='utf8'))),'internalFilesExcluded':True,'sha256':hashlib.sha256(bundle.read_bytes()).hexdigest(),'files':hashes}
 (O/'release-manifest.json').write_text(json.dumps(result,indent=2),encoding='utf8')
 print(json.dumps({k:v for k,v in result.items() if k!='files'}))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--live',action='store_true');build(parser.parse_args().live)
