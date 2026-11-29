export type Snapshot={collection:string;market:string;floor:number;volume24h:number;sales24h:number;buyers24h?:number;listedCount?:number;timestamp:number};
export function validate(x:unknown):Snapshot{if(!x||typeof x!=='object')throw Error('Invalid snapshot');const s=x as Snapshot;if(typeof s.collection!=='string'||!s.collection.trim()||typeof s.market!=='string'||!s.market.trim())throw Error('Invalid identity');if(!Number.isFinite(s.floor)||s.floor<=0||!Number.isFinite(s.volume24h)||s.volume24h<0||!Number.isInteger(s.sales24h)||s.sales24h<0||!Number.isFinite(s.timestamp)||s.timestamp<=0||s.timestamp>Date.now()+60000)throw Error('Invalid snapshot');if(s.buyers24h!==undefined&&(!Number.isInteger(s.buyers24h)||s.buyers24h<0||s.buyers24h>s.sales24h))throw Error('Invalid buyers');if(s.listedCount!==undefined&&(!Number.isInteger(s.listedCount)||s.listedCount<0))throw Error('Invalid listings');return s;}

export type Signal = { current:Snapshot; score:number; volumeGrowth:number; salesGrowth:number; priceGrowth:number; risk:string };
const pct=(a:number,b:number)=>100*(a/b-1);
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export function analyze(a:Snapshot,b:Snapshot):Signal|null {
 if(a.collection!==b.collection||a.market!==b.market||a.timestamp-b.timestamp<20*3600000||a.timestamp-b.timestamp>28*3600000||b.volume24h<=0||b.sales24h<5||a.sales24h<10) return null;
 const v=pct(a.volume24h,b.volume24h), s=pct(a.sales24h,b.sales24h), p=pct(a.floor,b.floor);
 const buyers=a.buyers24h!==undefined&&b.buyers24h!==undefined&&b.buyers24h>0?clamp(pct(a.buyers24h,b.buyers24h)/100):0;
 const risk=p>30||p< -15||v>400||(a.buyers24h!==undefined&&a.buyers24h/a.sales24h<0.25)?'HIGH':'UNVERIFIED';
 let score=35*clamp(v/100)+25*clamp(s/100)+15*clamp(1-Math.abs(p-5)/25)+15*clamp(a.sales24h/50)+10*buyers;
 if(risk==='HIGH') score=Math.min(score,45);
 return {current:a,score:Math.round(score),volumeGrowth:v,salesGrowth:s,priceGrowth:p,risk};
}
export function format(s:Signal){return `${s.current.collection} | ${s.current.market}\nScore: ${s.score}/100 (heuristic)\nFloor: ${s.current.floor} TON\nVolume: ${s.volumeGrowth.toFixed(1)}% | Sales: ${s.salesGrowth.toFixed(1)}%\nFloor change: ${s.priceGrowth.toFixed(1)}%\nRisk: ${s.risk}`;}
