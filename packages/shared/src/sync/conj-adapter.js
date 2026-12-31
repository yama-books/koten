/* Sync adapter for the conjugation notebook. It has no imports so a unit test
 * can run it against the record-transfer module and an in-memory remote. */
export function conjAdapter(api,storage,notify=()=>{}){
  return {
    // One immutable record per owned card: cards are never taken away. Cards go before answers: if another
    // device syncs halfway, it must not count answers toward the next card without knowing they were spent.
    async read(){const l=api.read(storage),sources=api.readCardSources?.(storage)||{};return [{id:l.baselineId,type:'baseline',value:l.baseline},...l.backups.map(b=>({id:b.id,type:'baseline',value:b.stats})),...(api.readCards?.(storage)||[]).map(id=>({id,type:'card',value:{id,...(Object.hasOwn(sources,id)?{by:sources[id]}:{})}})),...l.events.map(e=>({id:e.id,type:'answer',value:e}))];},
    async merge(records,active=()=>true){
      let l=api.read(storage);
      for(const r of records.filter(r=>r.type==='baseline').sort((a,b)=>a.id.localeCompare(b.id)))l=api.merge(l,{version:1,baselineId:r.id,baseline:r.value,events:[],backups:[]});
      const events=records.filter(r=>r.type==='answer').map(r=>{if(r.value?.id!==r.id)throw Error('解答IDが一致しません。');return r.value;});
      const cards=records.filter(r=>r.type==='card').map(r=>{if(r.value?.id!==r.id)throw Error('カードIDが一致しません。');return r.id;});
      const sources=Object.fromEntries(records.filter(r=>r.type==='card'&&r.value.by!==undefined).map(r=>[r.id,r.value.by]));
      if(records.some(r=>!['baseline','answer','card'].includes(r.type)))throw Error('活用表以外の記録です。');
      // commitImport re-reads the canonical ledger under the same writer lock.
      await api.commitImport(storage,{incoming:{...l,events,backups:[]},cards,sources},active);
      notify();
    },
  };
}
