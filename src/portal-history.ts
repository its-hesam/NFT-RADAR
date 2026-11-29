import type {DatabaseSync} from 'node:sqlite';
import type {PortalCollection} from './portals.ts';
const H=3600000;
export type Observation={id:string;name:string;floor:number;volume:number;time:number};
export type DailyMetric={time:number;floor:number;volume:number};
export function historicalResearch(current:Observation,metrics:DailyMetric[],live:Observation[]){
 const day=24*H;
 const closed=metrics.filter(p=>p.time<=current.time-day&&p.time>=current.time-15*day&&Number.isFinite(p.floor)&&p.floor>0&&Number.isFinite(p.volume)&&p.volume>=0).sort((a,b)=>a.time-b.time);
 const unique=[...new Map(closed.map(p=>[Math.floor(p.time/day),p])).values()];
 if(unique.length<3)return null;
 const volumes=unique.map(p=>p.volume).sort((a,b)=>a-b),mid=Math.floor(volumes.length/2),median=(volumes[Math.floor((volumes.length-1)/2)]+volumes[mid])/2;
 if(median<=0)return null;
 const last=unique.at(-1)!;if(current.time-last.time>3*day)return null;
 const vg=current.volume/median-1,pg=current.floor/last.floor-1;
 const recent=live.filter(p=>p.id===current.id&&p.time<=current.time-15*60000&&p.time>=current.time-2*H).sort((a,b)=>a.time-b.time)[0];
 const short=recent?current.floor/recent.floor-1:null;
 const clamp=(n:number)=>Math.max(0,Math.min(1,n));
 const strategies=[{name:'Volume expansion',score:Math.round(100*clamp(vg))},{name:'Quiet demand proxy',score:Math.round(100*clamp(vg)*clamp(1-Math.abs(pg)/.15))},{name:'Floor recovery',score:Math.round(100*clamp((current.floor/Math.min(...unique.slice(-5).map(p=>p.floor))-1)/.15)*clamp(vg))}];
 const raw=Math.round(.45*strategies[0].score+.35*strategies[1].score+.2*strategies[2].score);
 const risk=pg>.18||pg<-.15||(short!==null&&Math.abs(short)>.12)||vg>5?'high':'unverified';
 const score=risk==='high'?Math.min(49,raw):Math.min(85,raw);
 return {score,confidence:unique.length>=7&&recent?'moderate':'low',status:risk==='high'?'risk blocked':score>=75&&unique.length>=7&&recent?'historical watch':'historical research',strategies:strategies.map(x=>x.name+' '+x.score+'/100'),risk,days:unique.length,volumeGrowth:vg,priceGrowth:pg};
}
export function portalMomentum(current:Observation,history:Observation[]){
 const past=history.filter(p=>p.id===current.id&&p.time<current.time&&p.floor>0&&p.volume>=0);
 const nearest=(hours:number,tolerance:number)=>past.filter(p=>Math.abs(current.time-p.time-hours*H)<=tolerance*H).sort((a,b)=>Math.abs(current.time-a.time-hours*H)-Math.abs(current.time-b.time-hours*H))[0];
 const prior=nearest(24,3),short=nearest(4,1);
 const days=Array.from({length:14},(_,i)=>nearest((i+1)*24,3)).filter((p):p is Observation=>!!p&&p.volume>0);
 if(!prior||prior.volume<=0||!short||days.length<7){
 const recent=past.filter(p=>current.time-p.time>=15*60000&&current.time-p.time<=2*H).sort((a,b)=>a.time-b.time)[0];
 if(!recent||recent.volume<=0)return {status:'initial scan',score:null,days:days.length,confidence:'insufficient',strategies:[] as string[]};
 const vg=current.volume/recent.volume-1,pg=current.floor/recent.floor-1;
 const clamp=(n:number)=>Math.max(0,Math.min(1,n));
 const strategies=[vg>.05&&Math.abs(pg)<.05?'Volume expansion':null,pg<-.05&&vg>0?'Pullback watch':null,pg>.03&&pg<.12&&vg>.05?'Momentum watch':null].filter((x):x is string=>x!==null);
 return {status:'provisional · no alert',score:Math.min(69,Math.round(100*(.7*clamp(vg/.15)+.3*clamp(1-Math.abs(pg)/.12)))),days:days.length,confidence:'low',strategies,volumeGrowth:vg,priceGrowth:pg};
 }
 const values=days.map(p=>p.volume).sort((a,b)=>a-b),mid=Math.floor(values.length/2),median=(values[Math.floor((values.length-1)/2)]+values[mid])/2;
 const volumeGrowth=current.volume/prior.volume-1,priceGrowth=current.floor/prior.floor-1,shortMove=current.floor/short.floor-1;
 const clamp=(n:number)=>Math.max(0,Math.min(1,n));
 const score=Math.round(100*(.45*clamp(volumeGrowth)+.35*clamp(current.volume/median-1)+.2*clamp(1-Math.abs(priceGrowth-.04)/.16)));
 const watch=score>=75&&volumeGrowth>.25&&priceGrowth>=-.1&&priceGrowth<=.18&&shortMove<=.12;
 return {status:watch?'volume watch':'monitor',score,days:days.length,confidence:'baseline available',strategies:[volumeGrowth>.25?'Volume expansion':'Volume neutral',priceGrowth<0?'Pullback':'Price momentum'],volumeGrowth,priceGrowth};
}
export class PortalHistory {
 constructor(privateDb:DatabaseSync){this.db=privateDb;this.db.exec('CREATE TABLE IF NOT EXISTS portal_observations(id TEXT NOT NULL,ts INTEGER NOT NULL,name TEXT NOT NULL,floor REAL NOT NULL,volume REAL NOT NULL,PRIMARY KEY(id,ts));');}
 db:DatabaseSync;
 async backfill(token:string,rows:PortalCollection[],now=Date.now()){
 const from=new Date(now-15*24*H).toISOString(),to=new Date(now).toISOString();
 const state=this.db.prepare('SELECT value FROM settings WHERE key=?');
 const pending=rows.filter(r=>now-Number(state.get('portal-history:'+r.id)?.value??0)>86400000).slice(0,5);
 let completed=0;
 for(const r of pending){
 await new Promise(resolve=>setTimeout(resolve,1150));
 const url=new URL('https://portal-market.com/partners/collections/'+encodeURIComponent(r.id)+'/metrics');
 url.searchParams.set('group_by','day');url.searchParams.set('from',from);url.searchParams.set('to',to);
 const res=await fetch(url,{headers:{Authorization:'partners '+token},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Portals history HTTP '+res.status);
 const data=await res.json();if(!Array.isArray(data.history))throw Error('Invalid history response');
 // Interval volumes are not rolling 24h snapshots. Keep a separate table.
 this.db.exec('CREATE TABLE IF NOT EXISTS portal_daily_metrics(id TEXT,ts INTEGER,floor REAL,volume REAL,PRIMARY KEY(id,ts))');
 const q=this.db.prepare('INSERT OR REPLACE INTO portal_daily_metrics VALUES(?,?,?,?)');
 this.db.exec('BEGIN');try{for(const p of data.history){const ts=Date.parse(p.interval_time),floor=Number(p.floor_price),volume=Number(p.total_volume);if((p.collection_id===undefined||p.collection_id===r.id)&&Number.isFinite(ts)&&ts<now&&Number.isFinite(floor)&&floor>0&&Number.isFinite(volume)&&volume>=0)q.run(r.id,ts,floor,volume);}
 this.db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run('portal-history:'+r.id,String(now));this.db.exec('COMMIT');completed++;}catch(e){this.db.exec('ROLLBACK');throw e;}
 }return completed;
 }
 dailyMetrics(id:string):DailyMetric[]{const exists=this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='portal_daily_metrics'").get();return exists?this.db.prepare('SELECT ts AS time,floor,volume FROM portal_daily_metrics WHERE id=? ORDER BY ts').all(id) as unknown as DailyMetric[]:[];}
 dailyCount(id:string){const exists=this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='portal_daily_metrics'").get();return exists?Number(this.db.prepare('SELECT COUNT(*) AS n FROM portal_daily_metrics WHERE id=?').get(id)?.n??0):0;}

 save(rows:PortalCollection[],now=Date.now()){const q=this.db.prepare('INSERT OR IGNORE INTO portal_observations VALUES(?,?,?,?,?)');this.db.exec('BEGIN');try{for(const r of rows)q.run(r.id,now,r.name,r.floor,r.volume);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}}
 ranks(rows:PortalCollection[],now:number){const q=this.db.prepare('SELECT id,name,floor,volume,ts AS time FROM portal_observations WHERE id=? AND ts>=? AND ts<?');return rows.map(r=>{const current={id:r.id,name:r.name,floor:r.floor,volume:r.volume,time:now},live=q.all(r.id,now-15*24*H,now) as unknown as Observation[],daily=this.dailyMetrics(r.id),base=portalMomentum(current,live),imported=historicalResearch(current,daily,live);return {row:r,importedDays:daily.length,source:imported&&base.confidence!=='baseline available'?'historical daily':'rolling snapshots',...(imported&&base.confidence!=='baseline available'?imported:base)};}).sort((a,b)=>(b.score??-1)-(a.score??-1));}
}
