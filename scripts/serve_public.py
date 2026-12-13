"""Loopback-only preview of the last verified public artifact; never serve repository root."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import json,argparse,re
from urllib.parse import urlsplit
OUT=Path(__file__).resolve().parents[3]/'outputs'
STAGING=False
def staging_config():
 raw=json.loads((OUT/'phase4-staging-public.json').read_text(encoding='utf8'))
 if raw.get('supabaseUrl')!='https://vajlwogiulcmdxvfywls.supabase.co' or not raw.get('publishableKey','').startswith('sb_publishable_'):
  raise ValueError('Only the approved staging project and publishable key are allowed')
 # Explicit allowlist: secrets and privileged flags can never enter this response.
 config={key:raw[key] for key in ('supabaseUrl','publishableKey')}
 site_key=raw.get('turnstileSiteKey','')
 if site_key and not re.fullmatch(r'0x4[A-Za-z0-9_-]{15,30}',site_key):raise ValueError('Invalid public Turnstile site key')
 config.update(enabled=True,turnstileSiteKey=site_key,photosVerified=False,adminEnabled=False)
 return ('window.COMMUNITY_CONFIG = Object.freeze('+json.dumps(config)+');\n').encode('utf8')
class PublicHandler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):
  root=Path(json.loads((OUT/'phase4-public-build.json').read_text(encoding='utf8'))['path']).resolve()
  if not root.is_relative_to(OUT.resolve()) or not root.name.startswith('phase4-public-'):raise ValueError('Unsafe preview root')
  super().__init__(*a,directory=str(root),**kw)
 def do_GET(self):
  if STAGING and urlsplit(self.path).path=='/assets/community-config.js':
   body=staging_config()
   self.send_response(200);self.send_header('Content-Type','application/javascript; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
   return
  super().do_GET()
 def list_directory(self,path):self.send_error(404);return None
 def end_headers(self):
  self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');super().end_headers()
 def log_message(self,*args):pass
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--staging',action='store_true',help='Use approved staging public-read config only on this loopback server')
 STAGING=parser.parse_args().staging
 if STAGING:staging_config()
 print('Verified static artifact: http://127.0.0.1:8767/ (staging public reads: '+str(STAGING)+')',flush=True)
 ThreadingHTTPServer(('127.0.0.1',8767),PublicHandler).serve_forever()
