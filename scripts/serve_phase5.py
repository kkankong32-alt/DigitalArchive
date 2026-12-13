"""Loopback-only Phase 5 static preview. Public community remains disabled."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
ROOT=Path(__file__).resolve().parents[3]/'outputs/phase5-preview'
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def list_directory(self,path):self.send_error(404);return None
 def end_headers(self):self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');super().end_headers()
 def log_message(self,*a):pass
if __name__=='__main__':
 print('Phase 5 local preview: http://127.0.0.1:8768/',flush=True)
 ThreadingHTTPServer(('127.0.0.1',8768),Handler).serve_forever()
