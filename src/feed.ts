import { validate, type Snapshot } from './engine.ts';
export async function readFeed(url:string,token?:string):Promise<Snapshot[]>{
 const u=new URL(url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Feed requires HTTPS');
 const r=await fetch(u,{headers:token?{Authorization:`Bearer ${token}`}:{},signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!r.ok)throw Error(`Feed HTTP ${r.status}`);const data:unknown=await r.json();if(!Array.isArray(data))throw Error('Expected normalized snapshot array');return data.map(validate);
}
