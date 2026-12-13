"""Read-only HTTP availability check of existing public program/resource URLs. No credentials."""
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from concurrent.futures import ThreadPoolExecutor
import json,datetime
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT.parents[1]/'outputs'
items=json.loads((ROOT/'data/content.json').read_text(encoding='utf8'))
urls=sorted({w['gameUrl'] for w in items}|{r['url'] for w in items for r in w['resources']})
def check(url):
 try:
  with urlopen(Request(url,headers={'User-Agent':'DigitalArchive-LinkReview/1.0'},method='GET'),timeout=12) as r:
   r.read(1024);return {'url':url,'status':r.status,'finalUrl':r.url,'result':'reachable'}
 except HTTPError as e:return {'url':url,'status':e.code,'result':'restricted-or-unavailable' if e.code in(401,403,429) else 'http-error'}
 except Exception as e:return {'url':url,'result':'unverified','reason':type(e).__name__}
if __name__=='__main__':
 with ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(check,urls))
 report={'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Existing game and resource URLs, unauthenticated GET, first 1KB only. YouTube/SNS rendering and login-only material not certified.','results':results}
 (OUT/'phase4-links.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
 print(json.dumps({'total':len(results),'reachable':sum(r['result']=='reachable' for r in results),'needsReview':[r for r in results if r['result']!='reachable']},ensure_ascii=False))
