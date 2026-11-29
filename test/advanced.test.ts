import {test} from 'node:test';import assert from 'node:assert/strict';import {netEstimate,rarityScore,whaleActivity,backtest} from '../src/advanced.ts';import {parsePortals} from '../src/portals.ts';
test('fee-adjusted return',()=>assert.ok(Math.abs(netEstimate(10,12,0,.05,1).net-.4)<1e-8));
test('rarity index',()=>assert.ok(rarityScore([1,2,3])>rarityScore([10,20,30])));
test('whale deduplication',()=>{const s={id:'1',collection:'A',buyer:'wallet',price:10,timestamp:Date.now()};assert.equal(whaleActivity([s,s],5)[0].spend,10);});
test('empty backtest',()=>assert.equal(backtest([]).meanReturn,null));
test('Portals decimal fields',()=>assert.deepEqual(parsePortals({collections:[{id:'collection-a',name:'A',floor_price:'2.5',day_volume:'10',supply:'100'}]}),[{id:'collection-a',name:'A',floor:2.5,volume:10,supply:100,photo:undefined}]));
test('Portals rejects missing collection identity',()=>assert.deepEqual(parsePortals({collections:[{name:'A',floor_price:'2.5',day_volume:'10',supply:'100'}]}),[]));
