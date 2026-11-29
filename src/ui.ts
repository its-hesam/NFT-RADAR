import type { Snapshot, Signal } from './engine.ts';
export type Button={text:string;callback_data:string};
export type Screen={text:string;reply_markup:{inline_keyboard:Button[][]}};
const btn=(text:string,callback_data:string):Button=>({text,callback_data});
export const screen=(text:string,rows:Button[][]=[]):Screen=>({text,reply_markup:{inline_keyboard:rows}});
export const home=()=>screen('📡 NFT Trend Radar\nResearch Telegram gifts · TON\nChoose a view.',[[btn('🔥 Trending','trend:0'),btn('💎 Early signals','early:0')],[btn('📊 Market','market:0'),btn('🔄 Price gaps','gaps:0')],[btn('⭐ Watchlist','watchlist:0'),btn('💰 Portfolio','portfolio:0')],[btn('🌀 Portals','portals:0'),btn('🧪 Backtest','backtest')],[btn('🔔 Alerts','alerts'),btn('⚙️ Status','status')]]);
export const page=(title:string,items:string[],index:number,route:string,details:Button[]=[]):Screen=>{const size=5;const p=Math.max(0,Math.min(Math.floor(Math.max(0,items.length-1)/size),index));const nav:Button[]=[];if(p>0)nav.push(btn('‹ Previous',`${route}:${p-1}`));if((p+1)*size<items.length)nav.push(btn('Next ›',`${route}:${p+1}`));return screen(`${title}\n\n${items.slice(p*size,p*size+size).join('\n\n')||'No eligible data yet.'}\n\nPage ${p+1}/${Math.max(1,Math.ceil(items.length/size))}`, [...details.slice(p*size,p*size+size).map(b=>[b]),...(nav.length?[nav]:[]),[btn('⌂ Home','home')]]);};
export const delta=(n:number)=>`${n>=0?'+':''}${n.toFixed(1)}%`;
export const compact=(s:Signal)=>`${s.current.collection} · ${s.current.market}\n${s.score}/100 | ${s.current.floor} TON | Vol ${delta(s.volumeGrowth)}`;
export function gaps(rows:Snapshot[]){const groups=new Map<string,Snapshot[]>();for(const s of rows){const a=groups.get(s.collection)||[];a.push(s);groups.set(s.collection,a);}return [...groups.values()].filter(a=>a.length>1).map(a=>{a.sort((x,y)=>x.floor-y.floor);const low=a[0],high=a[a.length-1];return {low,high,gap:100*(high.floor/low.floor-1)};}).sort((a,b)=>b.gap-a.gap);}
