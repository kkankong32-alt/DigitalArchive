// Parse dimensions before any decoder allocation. Reject animation, unknown formats and trailing payloads.
export const IMAGE_LIMITS=Object.freeze({bytes:5242880,pixels:4000000,side:4096,outputSide:1600,outputBytes:2097152});
const bad=()=>{throw Error('invalid_image');};
export function imageHeader(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);if(b.length<12||b.length>IMAGE_LIMITS.bytes)bad();
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),ascii=(at,n)=>String.fromCharCode(...b.slice(at,at+n));let width,height,mime;
 if([137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)){
  mime='image/png';let at=8,ihdr=false,idat=false,end=false;
  while(at+12<=b.length){const len=v.getUint32(at),kind=ascii(at+4,4);if(len>b.length-at-12)bad();
   if(!ihdr){if(kind!=='IHDR'||len!==13)bad();width=v.getUint32(at+8);height=v.getUint32(at+12);ihdr=true;}
   if(['acTL','fcTL','fdAT'].includes(kind))throw Error('animated_image');if(kind==='IDAT')idat=true;
   at+=12+len;if(kind==='IEND'){if(len!==0||at!==b.length)bad();end=true;break;}
  }if(!ihdr||!idat||!end)bad();
 }else if(b[0]===255&&b[1]===216&&b[2]===255){
  mime='image/jpeg';if(b.at(-2)!==255||b.at(-1)!==217)bad();let at=2,found=false;
  while(at<b.length-2){if(b[at++]!==255)bad();while(b[at]===255)at++;const marker=b[at++];if(marker===218)break;if(marker===217)bad();if(marker===1||marker>=208&&marker<=215)continue;
   if(at+2>b.length)bad();const len=v.getUint16(at);if(len<2||at+len>b.length)bad();
   if([192,193,194].includes(marker)){if(len<8)bad();height=v.getUint16(at+3);width=v.getUint16(at+5);found=true;}
   else if(marker>=195&&marker<=207&&![196,200,204].includes(marker))bad();at+=len;
  }if(!found)bad();
 }else if(ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
  mime='image/webp';if(v.getUint32(4,true)+8!==b.length)bad();let at=12,frame=false;
  while(at+8<=b.length){const kind=ascii(at,4),len=v.getUint32(at+4,true),p=at+8;if(len>b.length-p)bad();
   if(kind==='ANIM'||kind==='ANMF')throw Error('animated_image');
   if(kind==='VP8X'){if(len!==10||b[p]&2)throw Error('animated_image');width=1+b[p+4]+(b[p+5]<<8)+(b[p+6]<<16);height=1+b[p+7]+(b[p+8]<<8)+(b[p+9]<<16);}
   if(kind==='VP8 '){if(frame||len<10||b[p+3]!==157||b[p+4]!==1||b[p+5]!==42)bad();const w=v.getUint16(p+6,true)&16383,h=v.getUint16(p+8,true)&16383;if(width&&width!==w||height&&height!==h)bad();width=w;height=h;frame=true;}
   if(kind==='VP8L'){if(frame||len<5||b[p]!==47)bad();const bits=v.getUint32(p+1,true),w=(bits&16383)+1,h=((bits>>>14)&16383)+1;if(width&&width!==w||height&&height!==h)bad();width=w;height=h;frame=true;}
   at=p+len+(len%2);
  }if(at!==b.length||!frame)bad();
 }else bad();
 if(!width||!height||width>IMAGE_LIMITS.side||height>IMAGE_LIMITS.side||width*height>IMAGE_LIMITS.pixels)throw Error('image_dimensions_exceeded');
 return {mime,width,height};
}
export const STRICT_IMAGE_POLICY=`<policymap><policy domain="delegate" rights="none" pattern="*"/><policy domain="filter" rights="none" pattern="*"/><policy domain="path" rights="none" pattern="@*"/><policy domain="coder" rights="none" pattern="*"/><policy domain="coder" rights="read|write" pattern="{JPEG,JPG,PNG,WEBP,XC}"/></policymap>`;
export function configureImageLimits(lib){const r=lib.ResourceLimits;r.memory=64n*1024n*1024n;r.maxMemoryRequest=64n*1024n*1024n;r.disk=0n;r.width=4096n;r.height=4096n;r.area=4000000n;r.listLength=8n;r.maxProfileSize=262144n;r.time=1n;}
export function reencodeImage(bytes,lib){
 const header=imageHeader(bytes),formats={'image/jpeg':lib.MagickFormat.Jpeg,'image/png':lib.MagickFormat.Png,'image/webp':lib.MagickFormat.WebP};
 const settings=new lib.MagickReadSettings({format:formats[header.mime],frameCount:1});
 return lib.ImageMagick.read(new lib.MagickColor('#000000'),1,1,img=>{
  let warned=false;img.onWarning=()=>{warned=true;};img.read(bytes,settings);if(warned)throw Error('invalid_image');
  if(img.width!==header.width||img.height!==header.height)throw Error('invalid_image');
  img.autoOrient();const scale=Math.min(1,IMAGE_LIMITS.outputSide/Math.max(img.width,img.height));
  if(scale<1)img.resize(Math.max(1,Math.round(img.width*scale)),Math.max(1,Math.round(img.height*scale)));
  img.strip();img.quality=80;
  return img.write(lib.MagickFormat.WebP,data=>{
   const output=Uint8Array.from(data);if(output.length>IMAGE_LIMITS.outputBytes)throw Error('derivative_too_large');
   // Reopen generated output and assert metadata really was stripped.
   return lib.ImageMagick.read(output,check=>{if(check.profileNames.length)throw Error('metadata_remaining');return {bytes:output,width:check.width,height:check.height,mime:'image/webp',metadataStripped:true};});
  });
 });
}
