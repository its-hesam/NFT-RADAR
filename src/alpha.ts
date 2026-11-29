import type { Snapshot, Signal } from './engine.ts';
export type AlphaSignal=Signal & { confidence:number; reasons:string[]; warnings:string[]; eligible:boolean; netUpside:number|null; regime:string };
export type AlphaConfig={ minSales:number; minScore:number; minConfidence:number; buyFee:number; sellFee:number; transfer:number; maxPrice:number };
export const defaults:AlphaConfig={minSales:15,minScore:75,minConfidence:75,buyFee:0.02,sellFee:0.05,transfer:0.1,maxPrice:Infinity};
const H=3600000, clamp=(x:number)=>Math.max(0,Math.min(1,x)), median=(a:number[])=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[Math.floor((b.length-1)/2)]+b[Math.ceil((b.length-1)/2)])/2:0;};
const growth=(a:number,b:number)=>b>0?a/b-1:0;
const pct=(a:number,b:number)=>100*growth(a,b);
const valid=(s:Snapshot)=>Number.isFinite(s.timestamp)&&Number.isFinite(s.floor)&&s.floor>0&&Number.isFinite(s.volume24h)&&s.volume24h>=0&&Number.isInteger(s.sales24h)&&s.sales24h>=0;
// One observation per UTC day for baseline: rolling 24h volumes must not be summed.
export function alpha(current:Snapshot,history:Snapshot[],market:Snapshot[]=[],cfg:AlphaConfig=defaults):AlphaSignal|null {
 if(!valid(current))return null;
 const past=history.filter(s=>valid(s)&&s.collection===current.collection&&s.market===current.market&&s.timestamp<current.timestamp).sort((a,b)=>b.timestamp-a.timestamp);
 const prior=past.find(s=>Math.abs(current.timestamp-s.timestamp-24*H)<=3*H);
 if(!prior||prior.sales24h<5||prior.volume24h<=0)return null;
 const days:Snapshot[]=[];for(let d=1;d<=14;d++){const target=current.timestamp-d*24*H;const p=past.filter(s=>Math.abs(s.timestamp-target)<=3*H).sort((a,b)=>Math.abs(a.timestamp-target)-Math.abs(b.timestamp-target))[0];if(p)days.push(p);}
 const base=days.filter(s=>s.sales24h>0&&s.volume24h>0), vol=median(base.map(s=>s.volume24h)), sales=median(base.map(s=>s.sales24h));
 const vg=growth(current.volume24h,prior.volume24h), sg=growth(current.sales24h,prior.sales24h), pg=growth(current.floor,prior.floor);
 const buyers=current.buyers24h, prevBuyers=prior.buyers24h;
 const known=buyers!==undefined&&prevBuyers!==undefined&&prevBuyers>0&&buyers>=0&&buyers<=current.sales24h;
 const breadth=known?buyers!/Math.max(1,current.sales24h):0;
 const bg=known?growth(buyers!,prevBuyers!):0;
 const recent=past.filter(s=>current.timestamp-s.timestamp<=48*H);
 const short=past.find(s=>Math.abs(current.timestamp-s.timestamp-4*H)<=H);
 const shortMove=short?growth(current.floor,short.floor):0;
 const peers=market.filter(s=>valid(s)&&s.collection===current.collection&&s.market!==current.market&&s.timestamp<=current.timestamp&&current.timestamp-s.timestamp<=H);
 const peerPrice=median(peers.map(s=>s.floor));
 const premium=peerPrice?growth(current.floor,peerPrice):0;
 const cost=current.floor*(1+cfg.buyFee)+cfg.transfer;
 const netUpside=peerPrice?100*(peerPrice*(1-cfg.sellFee)-cost)/cost:null;
 const warnings:string[]=[], reasons:string[]=[];
 if(base.length<7)warnings.push('Less than 7 daily baseline observations');
 if(!known)warnings.push('Unique buyers unavailable');
 if(!short)warnings.push('Missing 4h price history');
 if(!peers.length)warnings.push('No independent market quote');
 if(current.sales24h<cfg.minSales)warnings.push('Thin trading');
 if(pg>0.18||shortMove>0.12)warnings.push('Price spike');
 if(pg< -0.10)warnings.push('Falling floor');
 if(known&&breadth<0.35)warnings.push('Concentrated buying');
 if(vg>4&&sg<0.25)warnings.push('Volume-sales divergence');
 if(premium>0.15)warnings.push('Expensive versus peer floor');
 if(current.floor>cfg.maxPrice)warnings.push('Above budget');
 if(vg>0.25&&sg>0.25)reasons.push('Volume and sales expanding together');
 if(known&&bg>0.2&&breadth>=0.5)reasons.push('Broadening buyer participation');
 if(pg>=-0.03&&pg<=0.10)reasons.push('Price has not sharply repriced');
 if(vol>0&&current.volume24h>vol*1.3&&sales>0&&current.sales24h>sales*1.3)reasons.push('Demand above historical baseline');
 const demand=clamp(vg/1.0)*0.45+clamp(sg/0.8)*0.55;
 const baseline=0.5*clamp(growth(current.volume24h,vol)/1.2)+0.5*clamp(growth(current.sales24h,sales)/1.0);
 const price=clamp(1-Math.abs(pg-0.04)/0.16);
 const liquid=clamp(current.sales24h/40);
 const breadthScore=known?0.5*clamp(bg/0.6)+0.5*clamp(breadth/0.7):0;
 const score=Math.round(100*(0.28*demand+0.22*baseline+0.18*price+0.17*breadthScore+0.15*liquid));
 const confidence=Math.round(100*(0.35*clamp(base.length/10)+0.25*Number(known)+0.15*Number(!!short)+0.15*Number(peers.length>0)+0.10*clamp(recent.length/8)));
 const blocked=current.sales24h<cfg.minSales||pg>0.18||pg< -0.10||shortMove>0.12||(known&&breadth<0.35)||(vg>4&&sg<0.25)||premium>0.15||current.floor>cfg.maxPrice;
 const eligible=!blocked&&known&&base.length>=7&&!!short&&vg>0&&sg>0&&score>=cfg.minScore&&confidence>=cfg.minConfidence;
 return {current,score:blocked?Math.min(score,49):score,confidence,reasons,warnings,eligible,netUpside,regime:pg>0.18?'SPIKE':pg< -0.10?'DECLINE':demand>0.4?'EXPANSION':'QUIET',volumeGrowth:vg*100,salesGrowth:sg*100,priceGrowth:pg*100,risk:blocked?'HIGH':eligible?'MODERATE':'UNVERIFIED'};
}
export function alphaText(s:AlphaSignal){return `${s.current.collection} · ${s.current.market}\nScore ${s.score}/100 · Data ${s.confidence}/100\nFloor ${s.current.floor} TON · ${s.regime}\nVol ${s.volumeGrowth.toFixed(1)}% · Sales ${s.salesGrowth.toFixed(1)}%\n${s.eligible?'Research candidate':'Watch only'} · ${s.risk}\n${s.reasons.slice(0,3).join('\n')}\n${s.warnings.slice(0,4).join('\n')}\nNot a probability of profit.`;}
