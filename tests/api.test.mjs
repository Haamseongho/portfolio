import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createApiHandler} from '../server/api.mjs';
import {createFileStore} from '../server/file-store.mjs';
import {createD1Store} from '../server/d1-store.mjs';
import {hashPassword,verifyPassword,digest} from '../server/auth.mjs';

const password='portfolio-test-password-2026';
const passwordHash=await hashPassword(password);
const origin='http://127.0.0.1:4173';
const seed=[{id:'seed-project',title:'기존 프로젝트',role:'개발',stack:['JavaScript'],summary:'보존할 설명',category:'web',outcomes:['기존 성과'],contributions:[{title:'기존 기여',description:'보존 내용'}],evidence:[{path:'/private/internal'}]}];
const project={title:'새 프로젝트',role:'설계·구현',period:'2026.01–2026.06',stack:['JavaScript','Node.js'],impact:'관리 기능 구현'};
async function fixture(t){const directory=await mkdtemp(path.join(os.tmpdir(),'portfolio-api-'));t.after(()=>rm(directory,{recursive:true,force:true}));const filename=path.join(directory,'data.json');const store=await createFileStore(filename,seed);return {filename,store,handler:createApiHandler({store,passwordHash,secureCookies:false,allowedPublicOrigin:'https://portfolio.example'})};}
function request(route,method='GET',body,cookie='',requestOrigin=origin){const headers={};if(cookie)headers.cookie=cookie;if(method!=='GET'){headers['content-type']='application/json';if(requestOrigin!==null)headers.origin=requestOrigin;}return new Request(origin+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});}
async function login(handler,ip='127.0.0.1'){const res=await handler(request('/api/admin/login','POST',{password}),{ip});assert.equal(res.status,200);assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Max-Age=28800/);return res.headers.get('set-cookie').split(';')[0];}

test('password hash is salted, verifiable, and malformed secrets fail closed',async t=>{
  assert.equal(JSON.parse(passwordHash).iterations,100000);
  assert.equal(await verifyPassword(password,passwordHash),true);
  assert.equal(await verifyPassword('wrong',passwordHash),false);
  const {store}=await fixture(t);
  for(const secret of ['',undefined,'{}','plaintext'])assert.equal((await createApiHandler({store,passwordHash:secret})(request('/api/admin/session'))).status,503);
});

test('authentication and same-origin mutations are required even locally',async t=>{
  const {handler,filename}=await fixture(t);
  for(const [method,route,body]of [['GET','/api/admin/items?type=project'],['POST','/api/admin/items',{type:'project',data:project,published:true}],['PUT','/api/admin/items/seed-project',{version:1}],['DELETE','/api/admin/items/seed-project',{version:1}]])assert.equal((await handler(request(route,method,body))).status,401);
  assert.equal((await handler(request('/api/admin/login','POST',{password},'','https://evil.example'))).status,403);
  assert.equal((await handler(request('/api/admin/login','POST',{password},'',null))).status,403);
  const cookie=await login(handler);
  const session=await handler(request('/api/admin/session','GET',undefined,cookie));assert.equal(session.status,200);assert.equal(session.headers.has('access-control-allow-origin'),false);
  const saved=JSON.parse(await readFile(filename,'utf8')),token=cookie.split('=')[1];assert.equal(Object.hasOwn(saved.sessions,token),false);assert.equal(Object.keys(saved.sessions).length,1);assert.match(Object.keys(saved.sessions)[0],/^[a-f0-9]{64}$/);
  assert.equal((await handler(request('/api/admin/items','POST',{type:'project',data:project,published:true},cookie,'https://evil.example'))).status,403);
  assert.equal((await handler(request('/api/admin/logout','POST',{},cookie))).status,200);
  assert.equal((await handler(request('/api/admin/session','GET',undefined,cookie))).status,401);
});

test('publication, optimistic conflicts, soft deletion, rich fields and restart persistence',async t=>{
  const {handler,filename}=await fixture(t);const cookie=await login(handler);
  let content=await (await handler(request('/api/content'))).json();assert.equal(content.projects.length,1);assert.equal(content.projects[0].period,'');assert.equal('evidence' in content.projects[0],false);assert.deepEqual(content.certifications,[]);assert.deepEqual(content.experiences,[]);
  let response=await handler(request('/api/admin/items','POST',{type:'project',data:project,published:false},cookie));assert.equal(response.status,201);let item=(await response.json()).item;
  content=await (await handler(request('/api/content'))).json();assert.equal(content.projects.length,1);
  response=await handler(request(`/api/admin/items/${item.id}`,'PUT',{type:'project',data:{...project,title:'공개 프로젝트'},published:true,version:1},cookie));assert.equal(response.status,200);item=(await response.json()).item;assert.equal(item.version,2);
  assert.equal((await handler(request(`/api/admin/items/${item.id}`,'PUT',{type:'project',data:project,published:true,version:1},cookie))).status,409);
  response=await handler(request('/api/admin/items/seed-project','PUT',{type:'project',data:{...project,title:'기존 프로젝트 수정'},published:true,version:1},cookie));assert.equal(response.status,200);const edited=(await response.json()).item;assert.equal(edited.data.summary,'보존할 설명');assert.deepEqual(edited.data.contributions,seed[0].contributions);
  const reopened=await createFileStore(filename,[...seed,{id:'should-not-reseed',title:'추가'}]);assert.equal((await reopened.listItems()).length,2);assert.equal((await reopened.getItem('seed-project')).data.title,'기존 프로젝트 수정');
  content=await (await handler(request('/api/content'))).json();assert.equal(content.projects.length,2);
  assert.equal((await handler(request(`/api/admin/items/${item.id}`,'DELETE',{version:1},cookie))).status,409);
  assert.equal((await handler(request(`/api/admin/items/${item.id}`,'DELETE',{version:2},cookie))).status,200);
  assert.equal((await handler(request(`/api/admin/items/${item.id}`,'DELETE',{version:2},cookie))).status,404);
  const saved=JSON.parse(await readFile(filename,'utf8'));assert.ok(saved.items.find(i=>i.id===item.id).deletedAt);
  content=await (await handler(request('/api/content'))).json();assert.equal(content.projects.length,1);
});

test('certifications and experiences validate dates, text and optional HTTPS URLs',async t=>{
  const {handler}=await fixture(t);const cookie=await login(handler);
  const cert={name:'테스트 자격',issuer:'발급기관',obtainedAt:'2026-06',credentialUrl:''};
  const exp={company:'테스트 회사',position:'개발자',startDate:'2024-01',endDate:'',current:true,description:'서비스 개발'};
  const invalid=[['project',{...project,period:''}],['project',{...project,title:'<script>alert(1)</script>'}],['project',{...project,stack:[]}],['certification',{...cert,obtainedAt:'2026-13'}],['certification',{...cert,credentialUrl:'javascript:alert(1)'}],['experience',{...exp,endDate:'2026-06'}],['experience',{...exp,current:false,endDate:'2023-01'}],['experience',{...exp,current:false,endDate:''}]];
  for(const [type,data]of invalid)assert.equal((await handler(request('/api/admin/items','POST',{type,data,published:true},cookie))).status,400);
  for(const [type,data]of [['certification',cert],['experience',exp]]){
    const created=await handler(request('/api/admin/items','POST',{type,data,published:true},cookie));assert.equal(created.status,201);const {item}=await created.json();
    const listed=await (await handler(request(`/api/admin/items?type=${type}`,'GET',undefined,cookie))).json();assert.equal(listed.items.length,1);
    assert.equal((await handler(request(`/api/admin/items/${item.id}`,'DELETE',{version:1},cookie))).status,200);
  }
});

test('public CORS is explicit; bodies are bounded and sessions expire',async t=>{
  const {handler,store,filename}=await fixture(t);const cookie=await login(handler);
  for(const [input,expected]of [['https://portfolio.example','https://portfolio.example'],['https://evil.example',null]]){const req=new Request(origin+'/api/content',{headers:{origin:input}});const response=await handler(req);assert.equal(response.headers.get('access-control-allow-origin'),expected);}
  const huge=await handler(request('/api/admin/items','POST',{type:'project',data:{...project,impact:'a'.repeat(66000)},published:true},cookie));assert.equal(huge.status,413);
  const saved=JSON.parse(await readFile(filename,'utf8'));await store.saveSession(Object.keys(saved.sessions)[0],Date.now()-1);
  assert.equal((await handler(request('/api/admin/session','GET',undefined,cookie))).status,401);
});

test('password rotation revokes existing sessions and cookies cover subpath preview',async t=>{
  const {handler,store}=await fixture(t);
  const response=await handler(request('/api/admin/login','POST',{password}));
  assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/; Path=\/;/);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  assert.equal((await handler(request('/api/admin/session','GET',undefined,`portfolio_admin=${'a'.repeat(64)}; ${cookie}`))).status,200);
  const rotated=createApiHandler({store,passwordHash:await hashPassword('replacement-password-2026'),secureCookies:true});
  assert.equal((await rotated(request('/api/admin/session','GET',undefined,cookie))).status,401);
  const loginResponse=await rotated(request('/api/admin/login','POST',{password:'replacement-password-2026'}));
  assert.equal(loginResponse.status,200);assert.match(loginResponse.headers.get('set-cookie'),/; Secure$/);
});

test('independent file-store instances and processes cannot overwrite each other',async t=>{
  const {store,filename}=await fixture(t),other=await createFileStore(filename,seed);
  await store.saveSession('session-one',Date.now()+10000);await other.saveSession('session-two',Date.now()+10000);
  assert.ok(await store.getSession('session-two'));assert.ok(await other.getSession('session-one'));
  const changes={data:project,published:true};
  const updates=await Promise.all([store.updateItem('seed-project',changes,1),other.updateItem('seed-project',changes,1)]);
  assert.deepEqual(updates.map(x=>x.status).sort(),['conflict','ok']);
  const source=`import {createFileStore} from ${JSON.stringify(new URL('../server/file-store.mjs',import.meta.url).href)}; const store=await createFileStore(process.argv[1]); for(let i=0;i<4;i++)await store.recordFailure('shared-attempt',Date.now());`;
  const run=promisify(execFile);
  await Promise.all(Array.from({length:3},()=>run(process.execPath,['--input-type=module','-e',source,filename])));
  assert.equal((await store.getAttempt('shared-attempt')).count,12);
  assert.equal((await store.getItem('seed-project')).version,2);
});

test('login throttling survives restart and rejects concurrent excess attempts',async t=>{
  const {handler,filename}=await fixture(t);const ip='192.0.2.10';
  for(let i=0;i<5;i++)assert.equal((await handler(request('/api/admin/login','POST',{password:'incorrect'}),{ip})).status,401);
  const restarted=createApiHandler({store:await createFileStore(filename,seed),passwordHash,secureCookies:false});
  assert.equal((await restarted(request('/api/admin/login','POST',{password}),{ip})).status,429);
  const attempts=await Promise.all(Array.from({length:8},()=>restarted(request('/api/admin/login','POST',{password:'incorrect'}),{ip:'192.0.2.11'})));
  assert.equal(attempts.filter(r=>r.status===401).length,5);assert.equal(attempts.filter(r=>r.status===429).length,3);
});

function d1Adapter(sqlite){
  const prepare=(sql,params=[])=>({bind:(...values)=>prepare(sql,values),first:async()=>sqlite.prepare(sql).get(...params)||null,all:async()=>({results:sqlite.prepare(sql).all(...params)}),run:async()=>sqlite.prepare(sql).run(...params)});
  let queue=Promise.resolve();
  return {prepare,batch:statements=>{const task=queue.then(async()=>{sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec('COMMIT');return results;}catch(error){sqlite.exec('ROLLBACK');throw error;}});queue=task.catch(()=>{});return task;}};
}
test('D1 SQL preserves edited/deleted seeds, sessions and version conflicts',async t=>{
  const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());sqlite.exec(await readFile(new URL('../migrations/0001_content.sql',import.meta.url),'utf8'));
  const db=d1Adapter(sqlite),[store]=await Promise.all([createD1Store(db,seed),createD1Store(db,seed)]);assert.equal((await store.listItems()).length,1);
  let result=await store.updateItem('seed-project',{data:{...seed[0],...project},published:false},1);assert.equal(result.status,'ok');assert.equal(result.item.version,2);
  assert.equal((await store.updateItem('seed-project',{data:project,published:true},1)).status,'conflict');
  await createD1Store(db,seed);assert.equal((await store.getItem('seed-project')).published,false);
  assert.equal((await store.deleteItem('seed-project',2)).status,'ok');await createD1Store(db,seed);assert.equal((await store.listItems()).length,0);
  await store.saveSession('session-hash',Date.now()+10000);assert.ok(await store.getSession('session-hash'));await store.deleteSession('session-hash');assert.equal(await store.getSession('session-hash'),null);
  const now=Date.now();assert.equal((await store.recordFailure('ip-hash',now)).count,1);assert.equal((await store.recordFailure('ip-hash',now)).count,2);await store.clearAttempt('ip-hash');assert.equal(await store.getAttempt('ip-hash'),null);
});
