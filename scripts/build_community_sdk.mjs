import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('assets/vendor',{recursive:true});
await build({stdin:{contents:"export {createClient} from '@supabase/supabase-js';",resolveDir:process.cwd()},outfile:'assets/vendor/supabase.js',bundle:true,format:'esm',platform:'browser',target:['es2022'],minify:true,legalComments:'eof'});
await copyFile('node_modules/@supabase/supabase-js/LICENSE','assets/vendor/supabase-LICENSE.txt');
console.log('Local pinned Supabase browser SDK bundled; no deployment.');
