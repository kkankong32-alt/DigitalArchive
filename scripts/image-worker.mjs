import {parentPort,workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import * as magick from '@imagemagick/magick-wasm';
import {STRICT_IMAGE_POLICY,configureImageLimits,reencodeImage} from '../supabase/functions/_shared/image-safety.mjs';
try{
 const configuration=magick.ConfigurationFiles.default;configuration.policy.data=STRICT_IMAGE_POLICY;
 await magick.initializeImageMagick(await readFile(new URL(import.meta.resolve('@imagemagick/magick-wasm/magick.wasm'))),configuration);
 configureImageLimits(magick);const result=reencodeImage(new Uint8Array(workerData),magick);parentPort.postMessage({ok:true,...result},[result.bytes.buffer]);
}catch(e){parentPort.postMessage({ok:false,error:['invalid_image','image_dimensions_exceeded','animated_image','metadata_remaining','derivative_too_large'].includes(e.message)?e.message:'decode_rejected'});}
