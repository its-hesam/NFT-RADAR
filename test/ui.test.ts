import { test } from 'node:test';
import assert from 'node:assert/strict';
import { home,page,gaps } from '../src/ui.ts';
test('home uses compact buttons',()=>assert.equal(home().reply_markup.inline_keyboard.length,5));
test('pagination limits items and clamps page',()=>{const p=page('Test',Array.from({length:11},(_,i)=>`item ${i}`),99,'test');assert.match(p.text,/Page 3\/3/);assert.match(p.text,/item 10/);assert.doesNotMatch(p.text,/item 9/);});
test('price gap compares different markets',()=>{const s={collection:'Gift',floor:10,market:'a',timestamp:1,volume24h:1,sales24h:1};assert.equal(gaps([s,{...s,market:'b',floor:15}])[0].gap,50);});
