import {mkdir,readFile,writeFile,rename,chmod,readdir,unlink,rmdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {seedRecords} from './validation.mjs';
import {LOGIN_WINDOW} from './auth.mjs';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function validateState(state){
  if(state.schemaVersion!==1 || !Array.isArray(state.items) || !state.sessions || !state.attempts)throw new Error('저장 파일 형식이 올바르지 않습니다.');
  return state;
}
async function withFileLock(filename,action){
  const lock=`${filename}.lock`,owner=`${process.pid}-${crypto.randomUUID()}`,deadline=Date.now()+5000;
  for(;;){
    try{
      await mkdir(lock,{mode:0o700});
      try{await writeFile(path.join(lock,owner),'',{flag:'wx',mode:0o600});}
      catch(error){if(error.code==='ENOENT')continue;throw error;}
      break;
    }catch(error){
      if(error.code!=='EEXIST')throw error;
      // Remove only the uniquely named marker of a process that no longer exists.
      // rmdir cannot remove a lock containing a new/live owner's marker.
      try{
        const owners=await readdir(lock);
        for(const entry of owners){
          const pid=Number(entry.match(/^(\d+)-/)?.[1]);
          if(!pid)continue;
          try{process.kill(pid,0);}catch(check){if(check.code==='ESRCH')await unlink(path.join(lock,entry)).catch(e=>{if(e.code!=='ENOENT')throw e;});}
        }
        if(owners.length || Date.now()-(await stat(lock)).mtimeMs>30000)await rmdir(lock).catch(e=>{if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e;});
      }catch(check){if(check.code!=='ENOENT')throw check;}
      if(Date.now()>=deadline)throw new Error('콘텐츠 저장소를 다른 작업에서 사용 중입니다. 잠시 후 다시 시도해 주세요.');
      await delay(15);
    }
  }
  try{return await action();}
  finally{await unlink(path.join(lock,owner)).catch(e=>{if(e.code!=='ENOENT')throw e;});await rmdir(lock).catch(e=>{if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e;});}
}

// Re-read under an inter-process lock: dev and preview can share the same file.
export async function createFileStore(filename,seedProjects=[]) {
  filename=path.resolve(filename);
  await mkdir(path.dirname(filename),{recursive:true});
  const readState=async()=>validateState(JSON.parse(await readFile(filename,'utf8')));
  await withFileLock(filename,async()=>{
    try{await readState();}
    catch(error){if(error.code!=='ENOENT')throw error;const initial={schemaVersion:1,seeded:true,items:seedRecords(seedProjects),sessions:{},attempts:{}};await writeFile(filename,JSON.stringify(initial),{mode:0o600,flag:'wx',flush:true});}
    await chmod(filename,0o600);
  });
  let queue=Promise.resolve();
  const clone=value=>structuredClone(value);
  async function read(fn){await queue;return clone(fn(await readState()));}
  function mutate(fn){
    const task=queue.then(()=>withFileLock(filename,async()=>{
      const next=await readState(),result=fn(next);
      const temporary=`${filename}.${crypto.randomUUID()}.tmp`;
      try{await writeFile(temporary,JSON.stringify(next),{mode:0o600,flag:'wx',flush:true});await rename(temporary,filename);}
      finally{await unlink(temporary).catch(e=>{if(e.code!=='ENOENT')throw e;});}
      return clone(result);
    }));queue=task.catch(()=>{});return task;
  }
  return {
    listItems:type=>read(s=>s.items.filter(i=>!i.deletedAt && (!type || i.type===type))),
    getItem:id=>read(s=>s.items.find(i=>i.id===id && !i.deletedAt)||null),
    createItem:item=>mutate(s=>{s.items.push(item);return item;}),
    updateItem:(id,changes,version)=>mutate(s=>{const i=s.items.find(i=>i.id===id && !i.deletedAt);if(!i)return {status:'missing'};if(i.version!==version)return {status:'conflict'};Object.assign(i,changes,{version:i.version+1,updatedAt:new Date().toISOString()});return {status:'ok',item:i};}),
    deleteItem:(id,version)=>mutate(s=>{const i=s.items.find(i=>i.id===id && !i.deletedAt);if(!i)return {status:'missing'};if(i.version!==version)return {status:'conflict'};i.deletedAt=new Date().toISOString();i.updatedAt=i.deletedAt;i.version++;return {status:'ok'};}),
    saveSession:(hash,expiresAt)=>mutate(s=>{const now=Date.now();for(const [key,value] of Object.entries(s.sessions))if(value<=now)delete s.sessions[key];s.sessions[hash]=expiresAt;return true;}),
    getSession:hash=>read(s=>s.sessions[hash]||null),
    deleteSession:hash=>mutate(s=>{delete s.sessions[hash];return true;}),
    getAttempt:key=>read(s=>s.attempts[key]||null),
    recordFailure:(key,now)=>mutate(s=>{for(const [k,v]of Object.entries(s.attempts))if(v.expiresAt<=now)delete s.attempts[k];const old=s.attempts[key];const next=old&&old.expiresAt>now?{...old,count:old.count+1}:{count:1,expiresAt:now+LOGIN_WINDOW};s.attempts[key]=next;return next;}),
    clearAttempt:key=>mutate(s=>{delete s.attempts[key];return true;})
  };
}
