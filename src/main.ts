import { rarityScore, netEstimate } from './advanced.ts';
import { portalsMarket, type PortalCollection } from './portals.ts';
import { Store } from './store.ts';
import { readFeed } from './feed.ts';
import { home, page, screen, compact, gaps, type Screen } from './ui.ts';
import { createHash } from 'node:crypto';
import { alphaText } from './alpha.ts';
import { replay } from './replay.ts';
import { setTimeout as sleep } from 'node:timers/promises';
const token=process.env.BOT_TOKEN, owner=process.env.OWNER_CHAT_ID, url=process.env.FEED_URL;
if(!token||!owner||(!url&&!process.env.PORTALS_TOKEN)||!/^\d+$/.test(owner))throw Error('Set BOT_TOKEN, OWNER_CHAT_ID and FEED_URL or PORTALS_TOKEN');
const db=new Store(process.env.DB_PATH||'data/radar.sqlite');
const interval=Number(process.env.POLL_SECONDS||300);if(!Number.isFinite(interval)||interval<60||interval>3600)throw Error('POLL_SECONDS must be 60–3600');
let stopping=false;for(const sig of ['SIGINT','SIGTERM'] as const)process.on(sig,()=>{stopping=true;});
async function telegram(method:string,body:object):Promise<any>{const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(40000)});if(!r.ok)throw Error(`Telegram HTTP ${r.status}`);const j=await r.json();if(!j.ok)throw Error('Telegram API error');return j.result;}
const send=async(text:string)=>{for(const chunk of text.match(/[\s\S]{1,3800}/g)||[])await telegram('sendMessage',{chat_id:owner,text:chunk});};
const help='/trending — ranked signals\n/market — current floors\n/watch Collection — add watch\n/watchlist — watch list\n/unwatch Collection — remove watch\n/add Collection | Market | cost — record purchase\n/portfolio — indicative floor valuation\n/remove ID — remove purchase\n/status — feed status\nAlerts are research only; no trading.';
let status='Waiting for feed';
let portalRows:PortalCollection[]=[]; let portalTime=0;
const freshPortals=()=>Date.now()-portalTime<3600000?portalRows:[];
db.db.exec("CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT)");
const enabled=()=>db.db.prepare("SELECT value FROM settings WHERE key='alerts'").get()?.value!=='off';
const id=(s:{collection:string;market:string})=>createHash('sha256').update(JSON.stringify([s.collection,s.market])).digest('hex').slice(0,20);
const show=async(s:Screen,messageId?:number)=>{if(messageId){try{await telegram('editMessageText',{chat_id:owner,message_id:messageId,...s});}catch{ /* stale or unchanged message: do not spam */ }}else await telegram('sendMessage',{chat_id:owner,...s});};
function view(action:string):Screen{const [route,arg]=action.split(':');const n=Math.max(0,Number(arg)||0);const signals=db.signals();const latest=db.latest();const back=[[{text:'⌂ Home',callback_data:'home'}]];switch(route){
case 'home':return home();
case 'portals':return page('🌀 Portals · GRAM · 24h volume',freshPortals().map(r=>`${r.name} · ${r.floor} GRAM\nVol ${r.volume} · Supply ${r.supply}`),n,route);
case 'backtest':{const rows=db.db.prepare('SELECT data FROM snapshots ORDER BY ts').all().map(r=>JSON.parse(String(r.data)));const b=replay(rows);return screen(`🧪 Historical floor simulation\nTrades: ${b.trades}\nWin rate: ${b.winRate?.toFixed(1)??'N/A'}%\nMean return: ${b.meanReturn?.toFixed(1)??'N/A'}%\n72h hold · ${b.unresolved} unresolved\n95% lower win-rate bound: ${b.winRateLower95?.toFixed(1)??'N/A'}%\nFloor proxy; fees + haircuts; fills not verified.`,back);}
case 'trend':case 'early':{const rows=route==='early'?signals.filter(s=>s.eligible):signals;return page(route==='early'?'💎 Early signals':'🔥 Trending',rows.map(compact),n,route,rows.map(s=>({text:s.current.collection.slice(0,40)+' · Details',callback_data:'detail:'+id(s.current)})));}
case 'detail':{const s=signals.find(s=>id(s.current)===arg);return s?screen(alphaText(s),[[{text:'⭐ Watch collection',callback_data:'save:'+arg}],[{text:'‹ Trending',callback_data:'trend:0'}],...back]):screen('Signal expired.',back);}
case 'save':{const s=latest.find(s=>id(s)===arg);if(s)db.db.prepare('INSERT OR IGNORE INTO watch VALUES(?)').run(s.collection);return screen(s?'⭐ Added to watchlist':'Data expired',back);}
case 'market':return page('📊 Market',latest.map(s=>`${s.collection} · ${s.market}\n${s.floor} TON | ${s.sales24h} sales / 24h`),n,route);
case 'gaps':return page('🔄 Asking-price gaps (not executable profit)',gaps(latest).map(g=>`${g.low.collection} · ${g.gap.toFixed(1)}%\n${g.low.market}: ${g.low.floor} → ${g.high.market}: ${g.high.floor} TON`),n,route);
case 'watchlist':return page('⭐ Watchlist · /watch or /unwatch',db.db.prepare('SELECT collection FROM watch ORDER BY collection').all().map(r=>String(r.collection)),n,route);
case 'portfolio':return page('💰 Portfolio · /add Collection | Market | cost',db.db.prepare('SELECT * FROM portfolio ORDER BY id').all().map(r=>{const s=latest.find(x=>x.collection===r.collection&&x.market===r.market);return `#${r.id} ${r.collection} · ${r.cost} TON cost\n${s?'Indicative gross P/L '+(s.floor-Number(r.cost)).toFixed(2)+' TON':'No fresh floor'}`;}),n,route);
case 'toggle':db.db.prepare("INSERT OR REPLACE INTO settings VALUES('alerts',?)").run(enabled()?'off':'on');
case 'alerts':return screen(`🔔 Alerts: ${enabled()?'ON':'OFF'}\nEligible only · 24h cooldown · max 5/day`,[[{text:enabled()?'Pause alerts':'Resume alerts',callback_data:'toggle'}],...back]);
case 'status':return screen(`⚙️ ${status}\n${latest.length} fresh snapshots · ${signals.length} signals`,back);
default:return home();}}

async function command(text:string){const [raw,...args]=text.trim().split(/\s+/);const cmd=raw.split('@')[0],arg=args.join(' ');switch(cmd){
 case '/rarity':{const a=arg.split(/\s+/).map(Number);try{return send('Trait rarity index: '+rarityScore(a).toFixed(2)+' (not a price estimate)');}catch{return send('Usage: /rarity model% backdrop% symbol%');}}
 case '/net':{try{const a=arg.split(/\s+/).map(Number);if(a.length!==5)throw Error();const r=netEstimate(a[0],a[1],a[2]/100,a[3]/100,a[4]);return send(`Estimated net: ${r.net.toFixed(2)} TON | ROI ${r.roi.toFixed(1)}% (assumed sale)`);}catch{return send('Usage: /net buy sell buyFee% sellFee% transferTON');}}
 case '/start':return show(home());case '/help':return send(help);
 case '/menu':return show(home());
 case '/status':return send(status);
 case '/trending':return show(view('trend:0'));
 case '/market':return show(view('market:0'));
 case '/watch':if(arg){db.db.prepare('INSERT OR IGNORE INTO watch VALUES(?)').run(arg);return send('Watch added');}break;
 case '/unwatch':db.db.prepare('DELETE FROM watch WHERE collection=?').run(arg);return send('Watch removed');
 case '/watchlist':return send(db.db.prepare('SELECT collection FROM watch').all().map(r=>r.collection).join('\n')||'Empty');
 case '/add':{const [c,m,p,...extra]=arg.split('|').map(x=>x.trim());const cost=Number(p);if(c&&m&&Number.isFinite(cost)&&cost>0&&!extra.length){db.db.prepare('INSERT INTO portfolio(collection,market,cost) VALUES(?,?,?)').run(c,m,cost);return send('Purchase recorded');}break;}
 case '/remove':if(/^\d+$/.test(arg)){db.db.prepare('DELETE FROM portfolio WHERE id=?').run(Number(arg));return send('Removed');}break;
 case '/portfolio':{const rows=db.db.prepare('SELECT * FROM portfolio').all();const latest=db.latest();return send(rows.map(r=>{const s=latest.find(x=>x.collection===r.collection&&x.market===r.market);return `#${r.id} ${r.collection}: cost ${r.cost} TON; ${s?`floor ${s.floor}, indicative gross P/L ${(s.floor-Number(r.cost)).toFixed(2)} TON`:'no fresh floor'}`;}).join('\n')||'Empty portfolio');}
 }return send(help);}
async function collect(){while(!stopping){try{if(process.env.PORTALS_TOKEN){try{portalRows=await portalsMarket(process.env.PORTALS_TOKEN);portalTime=Date.now();}catch{console.error('Portals fetch failed');}}const rows=url?await readFeed(url,process.env.FEED_TOKEN):[];db.save(rows);status=`Last successful fetch: ${new Date().toISOString()} | ${rows.length} rows`;const watch=db.db.prepare('SELECT collection FROM watch').all().map(r=>r.collection);for(const s of (enabled()?db.signals():[]).filter(s=>s.eligible&&(watch.length===0||watch.includes(s.current.collection))).slice(0,5)){if(Number(db.db.prepare("SELECT COUNT(*) AS n FROM alerts WHERE ts>=?").get(Date.now()-86400000)?.n)>=5)break;const key=JSON.stringify([s.current.market,s.current.collection]);if(db.due(key)){await show(screen('📡 Trend alert · research only\n'+compact(s),[[{text:'View details',callback_data:'detail:'+id(s.current)}]]));db.mark(key);}}}catch{status='Feed or notification error; check server configuration.';console.error(status);}await sleep(interval*1000);}}
async function bot(){let offset=0;while(!stopping){try{const updates=await telegram('getUpdates',{offset,timeout:25,allowed_updates:['message','callback_query']});for(const u of updates){offset=u.update_id+1;const q=u.callback_query;if(q?.message?.chat?.type==='private'&&String(q.message.chat.id)===owner&&String(q.from?.id)===owner){await telegram('answerCallbackQuery',{callback_query_id:q.id});if(typeof q.data==='string')await show(view(q.data),q.message.message_id);}const m=u.message;if(m?.chat?.type==='private'&&String(m.chat.id)===owner&&typeof m.text==='string')await command(m.text);}}catch{console.error('Telegram polling/command failed');await sleep(5000);}}}
await Promise.all([collect(),bot()]);
