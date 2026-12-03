/** Scoped motion. Snapshot before applying transforms; never defer DOM mutation. */
export function measureCollection(root:HTMLElement|null):Map<string,DOMRect>{
 return new Map(Array.from(root?.querySelectorAll<HTMLElement>('[data-record-card]')??[]).map(el=>[el.dataset.recordCard!,el.getBoundingClientRect()]));
}
export function animateCollection(root:HTMLElement|null,previous:Map<string,DOMRect>|null,active:Animation[],gained:ReadonlySet<string>=new Set()):void{
 for(const a of active.splice(0))a.cancel();
 if(!root||typeof window==='undefined'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const viewport=window.innerHeight;let index=0;
 for(const el of root.querySelectorAll<HTMLElement>('[data-record-card]')){
  if(typeof el.animate!=='function')continue;
  const now=el.getBoundingClientRect();if(now.bottom<-100||now.top>viewport+100)continue;
  const id=el.dataset.recordCard!,old=previous?.get(id);
  if(old){const dx=old.left-now.left,dy=old.top-now.top;if(Math.abs(dx)+Math.abs(dy)>1)active.push(el.animate([{transform:`translate(${dx}px, ${dy}px)`},{transform:'none'}],{duration:420,easing:'cubic-bezier(.22,.85,.26,1)'}));}
  else active.push(el.animate([{opacity:0,transform:'translateY(8px) rotate(-2deg)'},{opacity:1,transform:'none'}],{duration:280,delay:Math.min(160,index++*14),fill:'backwards',easing:'ease-out'}));
  // Only a genuinely new acquisition, not a filter change, pulses the face.
  if(gained.has(id)&&old){const face=el.querySelector<HTMLElement>('.rv-card-face');if(face&&typeof face.animate==='function')active.push(face.animate([{opacity:.5,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:300,easing:'ease-out'}));}
 }
}
