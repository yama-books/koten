import type {Achievement,Tier} from './model.ts';
/** Derive an optional display title. No new persistent field until profile/reset/sync contract is approved. */
export function resolveProfileTitle(rows:readonly Achievement[],selectedTagId:string|null):{tagId:string;label:string;tier:Exclude<Tier,'none'>}|null{
 const row=rows.find(r=>r.tagId===selectedTagId);return row&&row.tier!=='none'?{tagId:row.tagId,label:row.label,tier:row.tier}:null;
}
