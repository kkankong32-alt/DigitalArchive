"""Loopback-only preview; never exposes repository documents, secrets or SQL."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, unquote
import mimetypes
ROOT = Path(__file__).resolve().parents[1]
PREVIEW = ROOT.parents[1]/'outputs/phase3-preview'
COVERS = ROOT/'assets/covers'
mimetypes.add_type('text/javascript', '.mjs')
ALLOWED = {'index.html','style.css','app.js','model.mjs','validation.mjs','catalog.js','sample-output.svg'}
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path.startswith('/archive-assets/'):
            name=path.removeprefix('/archive-assets/')
            if Path(name).name!=name or '/' in name or '\\' in name or Path(name).suffix!='.webp':
                self.send_error(404); return
            self.target=COVERS/name
        elif path.lstrip('/') in ALLOWED or path=='/':
            self.target=PREVIEW/(path.lstrip('/') or 'index.html')
        else: self.send_error(404); return
        super().do_GET()
    def do_HEAD(self):
        self.send_error(405)
    def translate_path(self,path): return str(self.target)
    def end_headers(self):
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        super().end_headers()
if __name__=='__main__':
    print('Local-only Phase 3 preview: http://127.0.0.1:8766/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8766),Handler).serve_forever()
