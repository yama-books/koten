import {Metrics} from './RecordParts.tsx';
import type {LoadState,Metric} from './record-view-model.ts';
export function RecordMetricsPanel({state,onRetry}:{state:LoadState<readonly Metric[]>;onRetry:()=>void}){
 if(state.status==='ready')return <Metrics items={state.data}/>;
 if(state.status==='notAvailable')return null;
 return <div class="rv-message" role="status">{state.status==='loading'?'記録を読み込んでいます。':'記録を読み込めませんでした。'}{state.status==='error'&&<button type="button" onClick={onRetry}>もう一度読み込む</button>}</div>;
}
