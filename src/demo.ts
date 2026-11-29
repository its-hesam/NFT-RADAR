import { analyze, format, type Snapshot } from './engine.ts';
const b:Snapshot={collection:'DEMO collection (fictional)',market:'DEMO',floor:10,volume24h:100,sales24h:10,buyers24h:8,timestamp:Date.now()-86400000};
const a={...b,floor:10.5,volume24h:210,sales24h:25,buyers24h:20,timestamp:Date.now()};
console.log('SIMULATED DATA — NOT MARKET PRICES\n'+format(analyze(a,b)!));
