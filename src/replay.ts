import {alpha,defaults,type AlphaConfig} from './alpha.ts';
import type {Snapshot} from './engine.ts';
// Conservative floor proxy, not an executable backtest. No overlapping positions per collection/market.
export function replay(rows:Snapshot[],cfg:AlphaConfig=defaults,holdHours=72){
 const groups=new Map<string,Snapshot[]>();for(const s of rows){const k=JSON.stringify([s.collection,s.market]);const a=groups.get(k)||[];a.push(s);groups.set(k,a);}
 const trades:{entry:number;exit:number;roi:number}[]=[];let unresolved=0;
 for(const a of groups.values()){a.sort((x,y)=>x.timestamp-y.timestamp);let next=0;for(let i=0;i<a.length;i++){const s=a[i];if(s.timestamp<next)continue;const peers=rows.filter(p=>p.timestamp<=s.timestamp&&p.timestamp>=s.timestamp-3600000);const sig=alpha(s,a.slice(0,i),peers,cfg);if(!sig?.eligible)continue;const entry=a.slice(i+1).find(p=>p.timestamp>s.timestamp&&p.timestamp<=s.timestamp+3600000);if(!entry){unresolved++;continue;}const target=entry.timestamp+holdHours*3600000;const exit=a.find(p=>p.timestamp>=target&&p.timestamp<=target+3600000);if(!exit){unresolved++;next=target;continue;}const cost=entry.floor*1.02*(1+cfg.buyFee)+cfg.transfer;const proceeds=exit.floor*0.95*(1-cfg.sellFee);trades.push({entry:entry.timestamp,exit:exit.timestamp,roi:100*(proceeds-cost)/cost});next=exit.timestamp;}}
 const n=trades.length, wins=trades.filter(t=>t.roi>0).length;const p=n?wins/n:0,z=1.96;const lower=n?(p+z*z/(2*n)-z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n):null;
 return {trades:n,unresolved,winRate:n?100*p:null,meanReturn:n?trades.reduce((v,t)=>v+t.roi,0)/n:null,winRateLower95:lower===null?null:100*lower,assumption:'Floor proxy; 2% entry and 5% exit haircut, fees; no fill guarantee'};
}
