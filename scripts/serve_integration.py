"""Approved design with staging connections, loopback only. Never serve repository files."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
import json,argparse
from serve_public import staging_config
OUT=Path(__file__).resolve().parents[3]/'outputs'
ADMIN=False
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(OUT/'phase5-preview'),**kw)
 def do_GET(self):
  if urlsplit(self.path).path=='/assets/community-config.js':
   body=staging_config().replace(b'"photosVerified": false',b'"photosVerified": true')
   if ADMIN:
    # Local-only rollout flags. No auth secrets or owner addresses in the artifact.
    ready=(OUT/'google-login-ready.flag').exists()
    body=body.replace(b'"adminEnabled": false',b'"adminEnabled": true, "googleLoginPreferred": true, "googleLoginEnabled": '+str(ready).lower().encode()+b', \"socialOAuthEnabled\": '+str((OUT/'meta-oauth-ready.flag').exists()).lower().encode())
   self.send_response(200);self.send_header('Content-Type','application/javascript; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body);return
  super().do_GET()
 def list_directory(self,path):self.send_error(404);return None
 def end_headers(self):self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');super().end_headers()
 def log_message(self,*args):pass
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--admin',action='store_true',help='Open staging operator login; the database still enforces operator membership and login policy')
 ADMIN=parser.parse_args().admin
 print('Approved design / staging verification: http://127.0.0.1:8767/',flush=True)
 ThreadingHTTPServer(('127.0.0.1',8767),Handler).serve_forever()
