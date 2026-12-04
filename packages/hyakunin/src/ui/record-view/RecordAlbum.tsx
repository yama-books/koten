import type {ComponentChildren} from 'preact';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import {TakenCards} from './RecordParts.tsx';
import {cardRefs} from './record-readers.ts';
import type {Collection,LoadState} from './record-view-model.ts';
import type {Card} from '../../karuta/engine.ts';
import {MissionCard} from '../../karuta/TomofudaQuestion.tsx';
import {FriendPoemDialog} from '../../karuta/FriendPoemDialog.tsx';
import '../../karuta/karuta.css';
import './record-v03.css';
/** Both History and FriendAlbum use this component, with caller-owned filter and source. */
export function RecordAlbum({cards,state,only,onOnlyChange,onRetry,heading}:{cards:readonly Card[];state:LoadState<Collection>;only:boolean;onOnlyChange:(value:boolean)=>void;onRetry?:()=>void;heading?:ComponentChildren}){
 const [selected,setSelected]=useState<Card|null>(null);
 const trigger=useRef<HTMLButtonElement|null>(null);
 const root=useRef<HTMLDivElement>(null);
 const restore=useRef(false);
 useLayoutEffect(()=>{if(selected===null&&restore.current){restore.current=false;const el=trigger.current;const fallback=root.current?.querySelector<HTMLButtonElement>('.rv-chip');(el?.isConnected?el:fallback)?.focus({preventScroll:true});}},[selected]);
 return <div class="rv-album-host" ref={root}>
  <TakenCards cards={cardRefs(cards)} state={state} only={only} onOnlyChange={onOnlyChange} onRetry={onRetry} heading={heading}
   renderFace={p=><MissionCard card={p.card}/>} onOpen={(p,origin)=>{trigger.current=origin;setSelected(p.card);}}/>
  <FriendPoemDialog selected={selected} face={selected&&<MissionCard card={selected}/>} origin={selected?trigger.current?.querySelector('.rv-card-face'):null}
   retained={!!selected&&state.status==='ready'&&state.data.confirmed.has(selected.poem.cardNo)&&state.data.retained.has(selected.poem.cardNo)}
   onClose={()=>{restore.current=true;setSelected(null);}}/>
 </div>;
}
