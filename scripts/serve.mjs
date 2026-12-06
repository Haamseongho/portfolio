import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { root } from './content.mjs';
import { createLocalRuntime } from './local-runtime.mjs';

export async function startServer(){
  const base=path.join(root,'dist');
  const api=await createLocalRuntime();
  const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.xml':'application/xml'};
  const server=http.createServer(async(req,res)=>{
    try{
      const host=req.headers.host||'';
      if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)){res.writeHead(403);res.end('Forbidden host');return;}
      const url=new URL(req.url,`http://${host}`);
      const normalized=url.pathname.replace(/^\/portfolio-preview(?=\/|$)/,'')||'/';
      if(normalized.startsWith('/api/')){
        const requestURL=new URL(url);requestURL.pathname=normalized;
        const init={method:req.method,headers:req.headers};
        if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
        const response=await api(new Request(requestURL,init),{ip:req.socket.remoteAddress||'local'});
        res.writeHead(response.status,Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));return;
      }
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});res.end();return;}
      const relative=decodeURIComponent(normalized).replace(/^\/+/, '')||'index.html';
      let file=path.resolve(base,relative);
      if(!file.startsWith(base+path.sep)&&file!==base){res.writeHead(403);res.end();return;}
      if((await stat(file)).isDirectory()){
        if(!url.pathname.endsWith('/')){res.writeHead(308,{'Location':url.pathname+'/'+url.search});res.end();return;}
        file=path.join(file,'index.html');
      }
      const data=await readFile(file);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'});
      res.end(req.method==='HEAD'?undefined:data);
    }catch(error){
      if(['ENOENT','ENOTDIR'].includes(error.code)){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('페이지를 찾을 수 없습니다.');}
      else{console.error('요청 처리 실패:',error.message);res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'요청을 처리하지 못했습니다.'}));}
    }
  });
  const port=Number(process.env.PORT||4173);
  server.listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}\nAdmin: http://127.0.0.1:${port}/admin/`));
  return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await startServer();
