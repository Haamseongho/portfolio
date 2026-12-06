import {seedRecords} from './validation.mjs';
import {LOGIN_WINDOW} from './auth.mjs';
const decode=row=>row?{id:row.id,type:row.type,data:JSON.parse(row.data),published:Boolean(row.published),version:row.version,createdAt:row.created_at,updatedAt:row.updated_at,deletedAt:row.deleted_at}:null;
export async function createD1Store(db,seedProjects=[]) {
  if(!db)throw new Error('D1 DB binding is required.');
  const initialized=await db.prepare("SELECT value FROM metadata WHERE key='seeded'").first();
  if(!initialized){
    const statements=seedRecords(seedProjects).map(i=>db.prepare("INSERT OR IGNORE INTO items (id,type,data,published,version,created_at,updated_at,deleted_at) SELECT ?,?,?,?,?,?,?,NULL WHERE NOT EXISTS (SELECT 1 FROM metadata WHERE key='seeded')").bind(i.id,i.type,JSON.stringify(i.data),1,1,i.createdAt,i.updatedAt));
    statements.push(db.prepare("INSERT OR IGNORE INTO metadata (key,value) VALUES ('seeded',?)").bind(new Date().toISOString()));
    await db.batch(statements);
  }
  const getItem=async id=>decode(await db.prepare('SELECT * FROM items WHERE id=? AND deleted_at IS NULL').bind(id).first());
  return {
    listItems:async type=>{const result=await (type?db.prepare('SELECT * FROM items WHERE type=? AND deleted_at IS NULL ORDER BY created_at,id').bind(type):db.prepare('SELECT * FROM items WHERE deleted_at IS NULL ORDER BY created_at,id')).all();return result.results.map(decode);},
    getItem,
    createItem:async i=>{await db.prepare('INSERT INTO items (id,type,data,published,version,created_at,updated_at,deleted_at) VALUES (?,?,?,?,?,?,?,NULL)').bind(i.id,i.type,JSON.stringify(i.data),i.published?1:0,i.version,i.createdAt,i.updatedAt).run();return i;},
    updateItem:async(id,changes,version)=>{
      const row=await db.prepare('UPDATE items SET data=?,published=?,version=version+1,updated_at=? WHERE id=? AND version=? AND deleted_at IS NULL RETURNING *').bind(JSON.stringify(changes.data),changes.published?1:0,new Date().toISOString(),id,version).first();
      return row?{status:'ok',item:decode(row)}:{status:await getItem(id)?'conflict':'missing'};
    },
    deleteItem:async(id,version)=>{
      const now=new Date().toISOString();const row=await db.prepare('UPDATE items SET deleted_at=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND deleted_at IS NULL RETURNING id').bind(now,now,id,version).first();
      return row?{status:'ok'}:{status:await getItem(id)?'conflict':'missing'};
    },
    saveSession:async(hash,expiresAt)=>{await db.batch([db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(Date.now()),db.prepare('INSERT INTO sessions (token_hash,expires_at) VALUES (?,?)').bind(hash,expiresAt)]);},
    getSession:async hash=>(await db.prepare('SELECT expires_at FROM sessions WHERE token_hash=?').bind(hash).first())?.expires_at||null,
    deleteSession:async hash=>{await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash).run();},
    getAttempt:async key=>{const row=await db.prepare('SELECT attempts,expires_at FROM login_attempts WHERE ip_hash=?').bind(key).first();return row?{count:row.attempts,expiresAt:row.expires_at}:null;},
    recordFailure:async(key,now)=>{
      const row=await db.prepare('INSERT INTO login_attempts (ip_hash,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(ip_hash) DO UPDATE SET attempts=CASE WHEN login_attempts.expires_at<=? THEN 1 ELSE login_attempts.attempts+1 END, expires_at=CASE WHEN login_attempts.expires_at<=? THEN excluded.expires_at ELSE login_attempts.expires_at END RETURNING attempts,expires_at').bind(key,now+LOGIN_WINDOW,now,now).first();
      return {count:row.attempts,expiresAt:row.expires_at};
    },
    clearAttempt:async key=>{await db.prepare('DELETE FROM login_attempts WHERE ip_hash=?').bind(key).run();}
  };
}
