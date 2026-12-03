import { BothFullMark } from '../ui/components/BothFullMark.tsx';
import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { ApplicationPort } from '../ui/adapters/indexeddb-port.ts';
import { summarizeHistory, type HistoryEntry } from '../domain/history.ts';
import { RingMeter } from '../ui/components/RingMeter.tsx';
import { loadSupport } from './support-load.ts';

type Snapshot = ReadonlyMap<string, HistoryEntry> | null;
export const PoemMasteryContext = createContext<Snapshot>(null);
/** 暗記のイベントを読む口。かるた・友札の終了画面が、暗記の点（M・A）を重ねるのに使う。 */
export const PoemEventsContext = createContext<ApplicationPort['listEvents'] | undefined>(undefined);
const ids = Array.from({length:100},(_,i)=>'p'+String(i+1).padStart(3,'0'));

/**
 * Single snapshot per Karuta mount, no writes.
 * かるた系の補助（APP-007）も重ねる。補助が読めなければ、暗記だけの値で出す。
 */
export function usePoemMasterySnapshot(listEvents?: ApplicationPort['listEvents']): Snapshot {
  const [value,setValue]=useState<Snapshot>(null);
  useEffect(()=>{
    let active=true, generation=0;
    if (!listEvents) { setValue(null); return; }
    const load=()=>{
      const request=++generation;
      void Promise.all([listEvents(), loadSupport().catch(()=>undefined)]).then(([events,support])=>{
        if(active&&generation===request) setValue(new Map(summarizeHistory({events,poemIds:ids,...(support&&{support})}).entries.map(entry=>[entry.poemId,entry])));
      },()=>{if(active&&generation===request)setValue(null);});
    };
    load();
    window.addEventListener('koten:record-saved',load);
    window.addEventListener('koten:remote-records',load);
    window.addEventListener('koten:karuta-saved',load);
    return()=>{active=false;window.removeEventListener('koten:record-saved',load);window.removeEventListener('koten:remote-records',load);window.removeEventListener('koten:karuta-saved',load);};
  },[listEvents]);
  return value;
}
export function MiniPoemMastery({poemId}:{poemId:string}) {
  const entry=useContext(PoemMasteryContext)?.get(poemId);
  if(!entry)return null;
  return <span class="karuta-mini-mastery"><RingMeter percent={entry.percent} color={entry.color} label={'この歌（'+entry.cardNo+'番）'} untouched={entry.untouched} support={entry.supportPercent}/>{entry.bothFull&&<BothFullMark/>}</span>;
}
