import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { root, loadContent, publicProjects } from './content.mjs';
import { hashPassword } from '../server/auth.mjs';
import { createFileStore } from '../server/file-store.mjs';
import { createApiHandler } from '../server/api.mjs';

export async function createLocalRuntime(){
  const folder=path.join(root,'.local');
  await mkdir(folder,{recursive:true,mode:0o700});
  const configFile=path.join(folder,'admin-config.json');
  let config;
  try{config=JSON.parse(await readFile(configFile,'utf8'));}
  catch(error){
    if(error.code!=='ENOENT')throw error;
    const password=randomBytes(21).toString('base64url');
    config={passwordHash:await hashPassword(password)};
    await writeFile(configFile,JSON.stringify(config),{mode:0o600,flag:'wx'});
    await writeFile(path.join(folder,'admin-password.txt'),password+'\n',{mode:0o600,flag:'wx'});
    console.log('로컬 관리자 비밀번호를 .local/admin-password.txt에 저장했습니다.');
  }
  const {projects}=await loadContent();
  const store=await createFileStore(path.join(folder,'content.json'),publicProjects(projects));
  return createApiHandler({store,passwordHash:config.passwordHash,secureCookies:false});
}
