import {digest,randomToken,verifyPassword,parsePasswordHash,SESSION_TTL,MAX_FAILURES} from './auth.mjs';
import {TYPES,ValidationError,validateData,mergeData} from './validation.mjs';

// A new name prevents a legacy Path=/api cookie from shadowing Path=/.
const COOKIE='portfolio_admin_v2';
const MAX_BODY=64*1024;
class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
async function readBody(request) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw new HttpError(415,'JSON 요청이 필요합니다.');
  if(Number(request.headers.get('content-length'))>MAX_BODY)throw new HttpError(413,'요청이 너무 큽니다.');
  const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'요청 본문이 필요합니다.');
  const chunks=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw new HttpError(413,'요청이 너무 큽니다.');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength;}
  try{const body=JSON.parse(new TextDecoder().decode(bytes));if(!body||typeof body!=='object'||Array.isArray(body))throw new Error();return body;}catch{throw new HttpError(400,'올바른 JSON 객체가 필요합니다.');}
}
function tokenFrom(request){const value=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);return value&&/^[a-f0-9]{64}$/.test(value)?value:null;}
export function createApiHandler({store,passwordHash,secureCookies=true,allowedPublicOrigin=''}) {
  const hashValid=Boolean(parsePasswordHash(passwordHash));
  const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
  // Root scope also covers the local /portfolio-preview/api/ adapter.
  const cookie=(token,maxAge)=>`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureCookies?'; Secure':''}`;
  // Rotating the configured password also revokes previously issued sessions.
  const sessionDigest=token=>digest(`${passwordHash}:${token}`);
  return async function handle(request,{ip='unknown'}={}) {
    try{
      const url=new URL(request.url),method=request.method.toUpperCase(),pathname=url.pathname;
      if(!pathname.startsWith('/api/'))return json({error:'API 경로를 찾을 수 없습니다.'},404);
      if(!store)throw new HttpError(503,'콘텐츠 저장소가 설정되지 않았습니다.');
      if(pathname==='/api/content' && method==='GET') {
        const records=await store.listItems(),output={projects:[],certifications:[],experiences:[]};
        const names={project:'projects',certification:'certifications',experience:'experiences'};
        for(const item of records)if(item.published && names[item.type]){const {evidence,...data}=item.data;output[names[item.type]].push({...data,id:item.id});}
        const origin=request.headers.get('origin');
        return json(output,200,allowedPublicOrigin&&origin===allowedPublicOrigin?{'Access-Control-Allow-Origin':allowedPublicOrigin,'Vary':'Origin'}:{});
      }
      if(!pathname.startsWith('/api/admin/'))return json({error:'API 경로를 찾을 수 없습니다.'},404);
      if(!hashValid)throw new HttpError(503,'관리자 인증이 설정되지 않았습니다.');
      if(['POST','PUT','DELETE','PATCH'].includes(method)) {
        if(request.headers.get('origin')!==url.origin)throw new HttpError(403,'허용되지 않은 요청 출처입니다.');
        const fetchSite=request.headers.get('sec-fetch-site');if(fetchSite==='cross-site')throw new HttpError(403,'다른 사이트의 요청은 허용하지 않습니다.');
      }
      if(pathname==='/api/admin/login' && method==='POST') {
        const key=await digest(`login:${ip}`),now=Date.now(),attempt=await store.getAttempt(key);
        if(attempt && attempt.expiresAt>now && attempt.count>=MAX_FAILURES)return json({error:'로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.'},429,{'Retry-After':String(Math.ceil((attempt.expiresAt-now)/1000))});
        const body=await readBody(request);
        // Reserve a durable attempt before hashing, including concurrent requests.
        const reserved=await store.recordFailure(key,now);
        if(reserved.count>MAX_FAILURES)return json({error:'로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.'},429,{'Retry-After':String(Math.ceil((reserved.expiresAt-now)/1000))});
        if(!await verifyPassword(body.password,passwordHash))throw new HttpError(401,'비밀번호를 확인해 주세요.');
        await store.clearAttempt(key);const token=randomToken();await store.saveSession(await sessionDigest(token),now+SESSION_TTL);
        return json({authenticated:true},200,{'Set-Cookie':cookie(token,SESSION_TTL/1000)});
      }
      const token=tokenFrom(request),sessionHash=token?await sessionDigest(token):null;
      const expiresAt=sessionHash?await store.getSession(sessionHash):null;
      if(!expiresAt || expiresAt<=Date.now())throw new HttpError(401,'관리자 로그인이 필요합니다.');
      if(pathname==='/api/admin/session' && method==='GET')return json({authenticated:true});
      if(pathname==='/api/admin/logout' && method==='POST'){await store.deleteSession(sessionHash);return json({authenticated:false},200,{'Set-Cookie':cookie('',0)});}
      if(pathname==='/api/admin/items' && method==='GET'){
        const type=url.searchParams.get('type');if(!TYPES.has(type))throw new HttpError(400,'항목 종류를 선택해 주세요.');
        return json({items:await store.listItems(type)});
      }
      if(pathname==='/api/admin/items' && method==='POST'){
        const body=await readBody(request);if(typeof body.published!=='boolean')throw new ValidationError('공개 여부가 필요합니다.');
        const clean=validateData(body.type,body.data),now=new Date().toISOString();
        const item={id:crypto.randomUUID(),type:body.type,data:mergeData(body.type,clean),published:body.published,version:1,createdAt:now,updatedAt:now,deletedAt:null};
        await store.createItem(item);return json({item},201);
      }
      const match=pathname.match(/^\/api\/admin\/items\/([a-zA-Z0-9-]{1,100})$/);
      if(match && (method==='PUT'||method==='DELETE')){
        const body=await readBody(request);if(!Number.isSafeInteger(body.version)||body.version<1)throw new ValidationError('현재 버전 번호가 필요합니다.');
        const id=match[1];let result;
        if(method==='DELETE')result=await store.deleteItem(id,body.version);
        else {
          if(typeof body.published!=='boolean')throw new ValidationError('공개 여부가 필요합니다.');
          const current=await store.getItem(id);if(!current)throw new HttpError(404,'항목을 찾을 수 없습니다.');
          if(body.type!==current.type)throw new ValidationError('항목 종류를 변경할 수 없습니다.');
          const clean=validateData(body.type,body.data);result=await store.updateItem(id,{data:mergeData(body.type,clean,current.data),published:body.published},body.version);
        }
        if(result.status==='missing')throw new HttpError(404,'항목을 찾을 수 없습니다.');
        if(result.status==='conflict')throw new HttpError(409,'다른 변경 사항이 있습니다. 목록을 새로고침해 주세요.');
        return json(method==='DELETE'?{deleted:true}:{item:result.item});
      }
      return json({error:'지원하지 않는 API 요청입니다.'},404);
    }catch(error){
      const status=error instanceof ValidationError?400:error.status||500;
      return json({error:status<500?error.message:'요청을 처리하지 못했습니다. 서버 설정과 저장소 상태를 확인해 주세요.'},status);
    }
  };
}
