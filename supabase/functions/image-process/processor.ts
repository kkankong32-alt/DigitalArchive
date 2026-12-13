import * as magick from 'npm:@imagemagick/magick-wasm@0.0.47';
import {STRICT_IMAGE_POLICY,configureImageLimits,reencodeImage} from '../_shared/image-safety.mjs';
let ready:Promise<void>|undefined;
export async function processImage(bytes:Uint8Array){
 if(!ready)ready=(async()=>{const configuration=magick.ConfigurationFiles.default;configuration.policy.data=STRICT_IMAGE_POLICY;
  const wasm=await Deno.readFile(new URL(import.meta.resolve('npm:@imagemagick/magick-wasm@0.0.47/magick.wasm')));
  await magick.initializeImageMagick(wasm,configuration);configureImageLimits(magick);
 })();
 await ready;return reencodeImage(bytes,magick);
}
