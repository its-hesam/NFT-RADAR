import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snapshotResearch} from '../src/snapshot-research.ts';
const current={collection:'Gift',market:'A',timestamp:86400000*40,floor:10,volume24h:400,sales24h:40,buyers24h:30,listedCount:70};
const prior={...current,timestamp:current.timestamp-86400000,volume24h:200,sales24h:20,buyers24h:15,listedCount:100};
test('native Snapshot integration',()=>assert.equal(snapshotResearch(current,[prior])[1].status,'candidate'));
test('does not mix markets or collections',()=>assert.equal(snapshotResearch(current,[{...prior,market:'B'},{...prior,collection:'Other'}])[0].status,'unavailable'));
