export const reviewModes = ['full', 'step', 'lower', 'off'] as const;
export type ReviewMode = typeof reviewModes[number];
export type ViewMode = 'full' | 'lower';
export const reviewLabels: Record<ReviewMode,string> = { full:'あり', step:'あり', lower:'あり', off:'なし' };
/** 札の確認は「あり」か「なし」だけ。半分（下の句のみ・下の句から全文へ）は2026-12-04 利用者指示でルールから外した。古い記録の読み取りのため型には残す。 */
export const reviewChoices = ['full', 'off'] as const;
export const standardReview = (level: number): ReviewMode => level <= 6 ? 'full' : 'off';
export const maxExtensions = 6;
export type StudySummary = { version: 1; standardMs: number | null; elapsedMs: number; extensions: number; early: boolean; extraUpper: boolean; views: { poemId: string; mode: ViewMode; count: number }[]; eligible: boolean };
export type Study = { budget: number | null; due: number | null; left: number | null; since: number | null; spent: number; extensions: number; inspected: string | null; full: boolean; extraUpper: boolean; views: StudySummary['views'] };
export function newStudy(now: number, budget: number | null): Study {
  return { budget, due: budget === null ? null : now + budget, left: null, since: now, spent: 0, extensions: 0, inspected: null, full: false, extraUpper: false, views: [] };
}
const elapsed = (s: Study, now: number) => s.spent + (s.since === null ? 0 : Math.max(0, now-s.since));
export function extendStudy(s: Study, now: number): Study {
  return s.inspected || s.due === null || now >= s.due || s.extensions >= maxExtensions ? s : { ...s, due: s.due+10000, extensions:s.extensions+1 };
}
export function inspectStudy(s: Study, now: number, id: string, policy: ReviewMode, reveal = false): Study {
  if (policy === 'off' || s.since === null || (s.due !== null && now >= s.due) || (s.inspected && s.inspected !== id)) return s;
  if (reveal && (policy !== 'step' || s.inspected !== id || s.full)) return s;
  if (!reveal && s.inspected) return s;
  const mode: ViewMode = reveal || policy === 'full' ? 'full' : 'lower';
  const prior = s.views.find(v => v.poemId === id && v.mode === mode);
  const views = prior ? s.views.map(v => v === prior ? {...v,count:Math.min(999,v.count+1)} : v) : [...s.views,{poemId:id,mode,count:1}];
  return { ...s, inspected:id, full:mode==='full', due:null, left:s.inspected ? s.left : s.due===null?null:Math.max(0,s.due-now), extraUpper:s.extraUpper||reveal, views };
}
export function closeStudy(s: Study, now: number): Study {
  return s.inspected ? {...s, inspected:null, full:false, due:s.left===null?null:now+s.left, left:null} : s;
}
export function pauseStudy(s: Study, now: number): Study {
  const c=closeStudy(s,now);
  return {...c, spent:elapsed(c,now), since:null, due:null, left:c.due===null?null:Math.max(0,c.due-now)};
}
export function resumeStudy(s: Study, now: number): Study {
  return {...s,since:now,due:s.left===null?null:now+s.left,left:null};
}
export function finishStudy(s: Study, now: number): StudySummary {
  const elapsedMs=Math.min(86400000,Math.round(elapsed(s,now)));
  return {version:1,standardMs:s.budget,elapsedMs,extensions:s.extensions,early:s.due===null||now<s.due,extraUpper:s.extraUpper,views:s.views,
    eligible:s.budget!==null && s.extensions===0 && !s.extraUpper && elapsedMs<=s.budget+250};
}
export function validStudySummary(x: unknown): x is StudySummary {
  if (!x || typeof x!=='object') return false;
  const s=x as StudySummary;
  const int=(v:unknown,max:number)=>typeof v==='number' && Number.isInteger(v) && v>=0 && v<=max;
  return s.version===1 && (s.standardMs===null || (int(s.standardMs,60000)&&s.standardMs>0)) && int(s.elapsedMs,86400000) &&
    int(s.extensions,maxExtensions) && typeof s.early==='boolean' && typeof s.extraUpper==='boolean' &&
    s.eligible===(s.standardMs!==null&&s.extensions===0&&!s.extraUpper&&s.elapsedMs<=s.standardMs+250) &&
    Array.isArray(s.views)&&s.views.length<=40&&s.views.every(v=>v&&typeof v.poemId==='string'&&/^p(?:0(?:0[1-9]|[1-9][0-9])|100)$/.test(v.poemId)&&(v.mode==='lower'||v.mode==='full')&&int(v.count,999)&&v.count>0) && new Set(s.views.map(v=>v.poemId+':'+v.mode)).size===s.views.length;
}
