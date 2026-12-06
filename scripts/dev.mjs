import { watch } from 'node:fs';
import path from 'node:path';
import { root } from './content.mjs';
import { build } from './build.mjs';
import { startServer } from './serve.mjs';
await build();
await startServer();
let timer;
for (const target of ['src','public','content','index.html']) {
  watch(path.join(root,target),{recursive:true},()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>build().catch(e=>console.error(e.message)),180);
  });
}
