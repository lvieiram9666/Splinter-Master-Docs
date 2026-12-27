import {DatabaseSync} from 'node:sqlite'
export const DAILY_CREDITS=10
export function day(d=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(d)}
export function quota(file){
 const db=new DatabaseSync(file)
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS usage(uid TEXT,d TEXT,n INTEGER,PRIMARY KEY(uid,d))')
 return {
 left:(id,d=day())=>DAILY_CREDITS-(db.prepare('SELECT n FROM usage WHERE uid=? AND d=?').get(id,d)?.n||0),
 async use(id,task){
  const d=day()
  const r=db.prepare('INSERT INTO usage VALUES(?,?,1) ON CONFLICT(uid,d) DO UPDATE SET n=n+1 WHERE n<?').run(id,d,DAILY_CREDITS)
  if(!r.changes)throw Object.assign(Error('Limite diário atingido. Tente amanhã.'),{status:429})
  try{return await task()}catch(e){db.prepare('UPDATE usage SET n=n-1 WHERE uid=? AND d=?').run(id,d);throw e}
 }
 }
}
