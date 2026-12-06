import { mkdir, cp, access, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { root, loadContent } from './content.mjs';

// An explicit allowlist keeps private evidence and unrelated portfolio files out.
const destination=process.argv[2];
if(!destination)throw new Error('사용법: node scripts/prepare-repository.mjs /절대경로/새폴더');
const target=path.resolve(destination);
try{await access(target);throw new Error('새로운 빈 경로를 지정해 주세요. 기존 폴더는 덮어쓰지 않습니다.');}catch(e){if(e.code!=='ENOENT')throw e;}
await loadContent();
await mkdir(target,{recursive:true});
for(const name of ['src','public','scripts','server','migrations','tests','.github','index.html','package.json','package-lock.json','.gitignore','wrangler.jsonc','README.md','DEPLOYMENT.md','CONTENT_GUIDE.md','VALIDATION.md']){
  await cp(path.join(root,name),path.join(target,name),{recursive:true});
}
await mkdir(path.join(target,'worker'));
await cp(path.join(root,'worker/index.mjs'),path.join(target,'worker/index.mjs'));
await mkdir(path.join(target,'content'));
const {projects,profile}=await loadContent();
await writeFile(path.join(target,'content/profile.json'),JSON.stringify(profile,null,2)+'\n');
const clean=projects.map(({evidence,...project})=>({...project,evidence:evidence.map(({label})=>({label}))}));
await writeFile(path.join(target,'content/portfolio-projects.json'),JSON.stringify(clean,null,2)+'\n');
console.log(`GitHub 저장소용 소스 준비 완료: ${target}\n원격 저장소 생성·커밋·푸시는 수행하지 않았습니다.`);
