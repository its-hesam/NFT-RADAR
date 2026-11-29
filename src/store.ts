import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { type Snapshot } from './engine.ts';
import { alpha, defaults, type AlphaSignal } from './alpha.ts';
export class Store {
 db:DatabaseSync;
 constructor(path:string){if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});this.db=new DatabaseSync(path);this.db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS snapshots(collection TEXT,market TEXT,ts INTEGER,data TEXT,PRIMARY KEY(collection,market,ts)); CREATE TABLE IF NOT EXISTS alerts(key TEXT PRIMARY KEY,ts INTEGER); CREATE TABLE IF NOT EXISTS watch(collection TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS portfolio(id INTEGER PRIMARY KEY,collection TEXT,market TEXT,cost REAL);`);}
 save(rows:Snapshot[]){const q=this.db.prepare('INSERT OR IGNORE INTO snapshots VALUES(?,?,?,?)');this.db.exec('BEGIN');try{for(const s of rows)q.run(s.collection,s.market,s.timestamp,JSON.stringify(s));this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}}
 latest():Snapshot[]{return this.db.prepare('SELECT data FROM snapshots s WHERE ts=(SELECT MAX(ts) FROM snapshots WHERE collection=s.collection AND market=s.market) AND ts>=?').all(Date.now()-3600000).map(r=>JSON.parse(String(r.data)));}
 signals():AlphaSignal[]{const latest=this.latest();return latest.flatMap(s=>{const rows=this.db.prepare('SELECT data FROM snapshots WHERE collection=? AND market=? AND ts>=? AND ts<? ORDER BY ts').all(s.collection,s.market,s.timestamp-15*86400000,s.timestamp).map(r=>JSON.parse(String(r.data)) as Snapshot);const budget=Number(process.env.MAX_PRICE_TON||Infinity);const a=alpha(s,rows,latest,{...defaults,maxPrice:budget>0?budget:Infinity});return a?[a]:[];}).sort((a,b)=>Number(b.eligible)-Number(a.eligible)||b.score-a.score);}

 due(key:string){const r=this.db.prepare('SELECT ts FROM alerts WHERE key=?').get(key);return !r||Date.now()-Number(r.ts)>24*3600000;}
 mark(key:string){this.db.prepare('INSERT OR REPLACE INTO alerts VALUES(?,?)').run(key,Date.now());}
}
