import type { Snapshot } from './engine.ts';
import { strategies, type Quote } from './research.ts';
type ExtendedSnapshot = Snapshot & { listedCount?: number };
const toQuote=(s:ExtendedSnapshot):Quote=>({time:s.timestamp,floor:s.floor,sales:s.sales24h,volume:s.volume24h,listed:s.listedCount,buyers:s.buyers24h});
export function snapshotResearch(current:ExtendedSnapshot,history:ExtendedSnapshot[]){
 return strategies(toQuote(current),history.filter(s=>s.collection===current.collection&&s.market===current.market).map(toQuote));
}
