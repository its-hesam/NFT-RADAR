// Independent, deterministic research primitives. Prices must share a currency.
export type Quote = { time:number; floor:number; sales:number; volume:number; listed?:number; buyers?:number };
export type Sale = { id:string; time:number; price:number; model:string; backdrop:string; symbol:string; buyer?:string; seller?:string };
export type Result = { name:string; status:'candidate'|'watch'|'unavailable'; evidence:string };
const pos=(x:number)=>Number.isFinite(x)&&x>0;
const median=(xs:number[])=>{const a=[...xs].sort((a,b)=>a-b); return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:NaN;};
const result=(name:string,pass:boolean|null,evidence:string):Result=>({name,status:pass===null?'unavailable':pass?'candidate':'watch',evidence});
export function strategies(current:Quote,history:Quote[]):Result[]{
 const h=history.filter(q=>q.time<current.time&&pos(q.floor)&&q.sales>=0&&q.volume>=0).sort((a,b)=>a.time-b.time);
 const prior=h.filter(q=>Math.abs(current.time-q.time-86400000)<=10800000).sort((a,b)=>Math.abs(current.time-a.time-86400000)-Math.abs(current.time-b.time-86400000))[0];
 const valid=pos(current.floor)&&Number.isFinite(current.sales)&&Number.isFinite(current.volume)&&current.sales>=0&&current.volume>=0;
 if(!valid||!prior||!pos(prior.sales)||!pos(prior.volume))return ['Momentum','Accumulation','Supply squeeze','Mean reversion','Floor breakout'].map(n=>result(n,null,'Insufficient valid observations'));
 const demand=current.sales/prior.sales-1, volume=current.volume/prior.volume-1, price=current.floor/prior.floor-1;
 const supply=pos(prior.listed??NaN)&&Number.isInteger(current.listed)&&current.listed!>=0?1-current.listed!/prior.listed!:null;
 const breadth=current.buyers!==undefined&&current.sales>0&&current.buyers>=0&&current.buyers<=current.sales?current.buyers/current.sales:null;
 const days=new Map<number,Quote>();for(const q of h.filter(q=>current.time-q.time<=30*86400000))days.set(Math.floor(q.time/86400000),q);
 const baseline=median([...days.values()].map(q=>q.floor));
 return [result('Momentum',demand>.25&&volume>.25&&price<=.18&&price>=-.1,`Sales change ${(100*demand).toFixed(1)}%; volume ${(100*volume).toFixed(1)}%`),result('Accumulation',supply===null||breadth===null?null:demand>.25&&volume>.25&&Math.abs(price)<=.1&&supply>.1&&breadth>=.5,'Demand, buyer breadth and listing contraction'),result('Supply squeeze',supply===null?null:supply>.2&&demand>.25,'Listing contraction with increasing sales; delistings are not sales'),result('Mean reversion',days.size<7?null:current.floor<baseline*.8&&demand>0&&price>=-.1,'Daily median floor discount; not item fair value'),result('Floor breakout',days.size<7?null:current.floor>Math.max(...[...days.values()].map(q=>q.floor))&&demand>.25,'Observed floor breakout; order-book depth not verified')];
}
export function fairValue(item:Pick<Sale,'model'|'backdrop'|'symbol'>,sales:Sale[],asOf:number){
 const seen=new Set<string>();const a=sales.filter(s=>s.time<=asOf&&s.time>asOf-30*86400000&&pos(s.price)&&s.id&&s.model===item.model&&s.backdrop===item.backdrop&&s.symbol===item.symbol&&!(s.buyer&&s.buyer===s.seller)).filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true;}).map(s=>s.price).sort((a,b)=>a-b);
 if(a.length<5)return null;return {median:median(a),low:a[Math.floor((a.length-1)*.25)],high:a[Math.ceil((a.length-1)*.75)],count:a.length};
}
export function netOpportunity(ask:number,bid:number,entryFee:number,exitFee:number,transfer:number){
 if(!pos(ask)||!pos(bid)||![entryFee,exitFee,transfer].every(Number.isFinite)||entryFee<0||entryFee>=1||exitFee<0||exitFee>=1||transfer<0)return null;
 const cost=ask*(1+entryFee)+transfer;const net=bid*(1-exitFee)-cost;return {cost,net,roi:net/cost};
}
export function walletFlow(sales:Sale[],asOf:number){const seen=new Set<string>();const wallets=new Map<string,{bought:number;sold:number;count:number}>();const get=(w:string)=>{if(!wallets.has(w))wallets.set(w,{bought:0,sold:0,count:0});return wallets.get(w)!;};let selfTrades=0;for(const s of sales){if(!s.id||seen.has(s.id)||!pos(s.price)||s.time>asOf||s.time<=asOf-86400000||!s.buyer||!s.seller)continue;seen.add(s.id);if(s.buyer===s.seller){selfTrades++;continue;}const b=get(s.buyer);b.bought+=s.price;b.count++;get(s.seller).sold+=s.price;}return {selfTrades,wallets:[...wallets].map(([wallet,v])=>({wallet,...v,net:v.bought-v.sold})).sort((a,b)=>b.net-a.net)};}
