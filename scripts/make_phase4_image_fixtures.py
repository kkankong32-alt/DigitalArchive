"""Create synthetic-only image test fixtures outside the public repository artifact."""
from pathlib import Path
from PIL import Image,PngImagePlugin
import struct
OUT=Path(__file__).resolve().parents[3]/'outputs/phase4-fixtures';OUT.mkdir(parents=True,exist_ok=True)
im=Image.new('RGB',(2400,1200),(72,116,160));exif=im.getexif();exif[270]='PRIVATE_TEST_METADATA';im.save(OUT/'exif.jpg',exif=exif)
meta=PngImagePlugin.PngInfo();meta.add_text('Description','PRIVATE_TEST_METADATA');im.save(OUT/'sample.png',pnginfo=meta)
im.save(OUT/'sample.webp',exif=exif.tobytes());(OUT/'fake.png').write_bytes(b'<html><script>invalid</script></html>');(OUT/'unsafe.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
jpg=(OUT/'exif.jpg').read_bytes();(OUT/'truncated.jpg').write_bytes(jpg[:200]);(OUT/'truncated-body.jpg').write_bytes(jpg[:-1000]+b'\xff\xd9')
png=bytearray((OUT/'sample.png').read_bytes());png[16:20]=struct.pack('>I',100000);(OUT/'huge-header.png').write_bytes(png)
png=bytearray((OUT/'sample.png').read_bytes());png[30]^=255;(OUT/'bad-crc.png').write_bytes(png)
a=Image.new('RGB',(8,8),'red');b=Image.new('RGB',(8,8),'blue')
for extension in ['png','webp']:a.save(OUT/f'animated.{extension}',save_all=True,append_images=[b],duration=100,loop=0)
print('Synthetic image fixtures created; no student photographs.')
