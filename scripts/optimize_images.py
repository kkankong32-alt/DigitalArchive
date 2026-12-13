"""Create display-only WebP copies. Never modify the original artwork."""
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]


def build():
    catalog = json.loads((ROOT / 'data/content.json').read_text(encoding='utf-8'))
    tools = [{'id': t['id'], 'img': t['thumbnail']['original']} for t in catalog]
    target = ROOT / 'assets' / 'covers'
    target.mkdir(parents=True, exist_ok=True)
    manifest_file = target / 'manifest.json'
    manifest = json.loads(manifest_file.read_text(encoding='utf-8')) if manifest_file.exists() else {}
    for item in tools + [{'id': 'hero', 'img': 'image09.png'}]:
        original = ROOT / item['img']
        digest = hashlib.sha256(original.read_bytes()).hexdigest()
        previous = manifest.get(item['id'])
        if previous and previous['originalSha256'] == digest and all((ROOT / v['src']).is_file() for v in previous['variants']):
            continue  # Reuse the phase 1 derivatives instead of recompressing them.
        with Image.open(original) as source:
            source = ImageOps.exif_transpose(source).convert('RGB')
            widths = sorted({min(source.width, w) for w in ([960, 1920] if item['id'] == 'hero' else [640, 1280])})
            variants = []
            for width in widths:
                height = round(source.height * width / source.width)
                display = source.resize((width, height), Image.Resampling.LANCZOS)
                file = target / f"{item['id']}-{width}.webp"
                # No crop, text change, retouching, or embedded source metadata.
                display.save(file, 'WEBP', quality=88, method=6)
                variants.append({'src': file.relative_to(ROOT).as_posix(), 'width': width,
                                 'height': height, 'bytes': file.stat().st_size})
        assert hashlib.sha256(original.read_bytes()).hexdigest() == digest
        manifest[item['id']] = {'original': item['img'], 'originalBytes': original.stat().st_size,
                                'originalSha256': digest, 'variants': variants}
    (target / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return manifest


if __name__ == '__main__':
    result = build()
    cards = [v for k, v in result.items() if k != 'hero']
    print(json.dumps({'originalBytes': sum(v['originalBytes'] for v in cards),
                      'smallBytes': sum(v['variants'][0]['bytes'] for v in cards),
                      'largeBytes': sum(v['variants'][-1]['bytes'] for v in cards)}, indent=2))
