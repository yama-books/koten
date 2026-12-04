import {useCallback,useEffect,useState} from 'preact/hooks';
import type {LoadState} from './record-view-model.ts';
const DEFAULT_NOTICES=['koten:karuta-saved','koten:record-saved','koten:remote-records'] as const;
/** Stable loader supplied by caller. A new loader cannot display an earlier source's data. */
export function useRecordSource<T>(load:(()=>Promise<T>)|undefined,notice:string|readonly string[]=DEFAULT_NOTICES):{state:LoadState<T>;retry:()=>void;refreshing:boolean}{
 const [snapshot,setSnapshot]=useState<{loader:typeof load;state:LoadState<T>;refreshing:boolean}>({loader:load,state:{status:load?'loading':'notAvailable'},refreshing:false});
 const [revision,setRevision]=useState(0);
 const retry=useCallback(()=>setRevision(n=>n+1),[]);
 // String key keeps an equivalent caller array from causing a subscription loop.
 const noticeKey=JSON.stringify(typeof notice==='string'?[notice]:[...new Set(notice)]);
 useEffect(()=>{if(!load){setSnapshot({loader:load,state:{status:'notAvailable'},refreshing:false});return;}let live=true;let generation=0;
  const refresh=()=>{const request=++generation;
   setSnapshot(old=>old.loader===load&&old.state.status==='ready'?{...old,refreshing:true}:{loader:load,state:{status:'loading'},refreshing:false});
   void Promise.resolve().then(load).then(data=>{if(live&&request===generation)setSnapshot({loader:load,state:{status:'ready',data},refreshing:false});},()=>{if(live&&request===generation)setSnapshot({loader:load,state:{status:'error'},refreshing:false});});};
  const notices=JSON.parse(noticeKey) as string[];refresh();for(const name of notices)window.addEventListener(name,refresh);
  return()=>{live=false;for(const name of notices)window.removeEventListener(name,refresh);};
 },[load,noticeKey,revision]);
 return !load?{state:{status:'notAvailable'},retry,refreshing:false}:snapshot.loader!==load?{state:{status:'loading'},retry,refreshing:false}:{state:snapshot.state,retry,refreshing:snapshot.refreshing};
}
