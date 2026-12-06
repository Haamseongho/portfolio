import {createApiHandler} from '../server/api.mjs';
import {createD1Store} from '../server/d1-store.mjs';
import seed from './seed.json' with {type:'json'};

let cachedDb,cachedStore;
export default {
  async fetch(request,env) {
    if(!new URL(request.url).pathname.startsWith('/api/'))return env.ASSETS?env.ASSETS.fetch(request):new Response('Not found',{status:404});
    try {
      if(!env.DB)return new Response(JSON.stringify({error:'콘텐츠 저장소가 설정되지 않았습니다.'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
      if(cachedDb!==env.DB || !cachedStore){cachedDb=env.DB;cachedStore=createD1Store(env.DB,Array.isArray(seed)?seed:seed.projects||[]).catch(error=>{cachedStore=null;throw error;});}
      const store=await cachedStore;
      return createApiHandler({store,passwordHash:env.ADMIN_PASSWORD_HASH,secureCookies:true,allowedPublicOrigin:env.PUBLIC_ORIGIN||''})(request,{ip:request.headers.get('CF-Connecting-IP')||'unknown'});
    }catch {
      return new Response(JSON.stringify({error:'콘텐츠 저장소 초기화에 실패했습니다. D1 마이그레이션을 확인해 주세요.'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    }
  }
};
