import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CatMascot } from '../ui/components/CatMascot.tsx';
import { motionAllowed } from '../ui/list-motion.ts';

type Exit = { frames: Keyframe[]; duration: number; easing?: string };
const out = (transform: string): Keyframe => ({ transform, opacity: 0 });
const still: Keyframe = { transform: 'none', opacity: 1 };

/** ネコチャンの消え方（2026-12-03 利用者指示）。素早く消える・ふっと消える・跳ぶ・回る・沈む・転がる・三段跳びなど20通り。 */
export const catExits: readonly Exit[] = [
  { frames: [still, { opacity: 0 }], duration: 160 },
  { frames: [still, { opacity: 0 }], duration: 620, easing: 'ease-out' },
  { frames: [still, out('translateY(-48px)')], duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' },
  { frames: [still, out('rotate(360deg) scale(0)')], duration: 520, easing: 'ease-in' },
  { frames: [still, out('translateY(22px) scaleY(.4)')], duration: 520, easing: 'ease-in' },
  { frames: [still, out('translateX(70px) rotate(400deg)')], duration: 640, easing: 'ease-in' },
  { frames: [still, { transform: 'translate(14px,-16px)', offset: .17 }, { transform: 'translate(24px,0)', offset: .33 },
    { transform: 'translate(38px,-20px)', offset: .5 }, { transform: 'translate(50px,0)', offset: .67 },
    { transform: 'translate(68px,-26px)', opacity: 1, offset: .83 }, out('translate(84px,0)')], duration: 900 },
  { frames: [still, out('scale(0)')], duration: 300, easing: 'ease-in' },
  { frames: [still, { transform: 'scale(1.45)', opacity: 1, offset: .35 }, out('scale(0)')], duration: 380 },
  { frames: [still, out('translate(-56px,-56px) rotate(-35deg)')], duration: 520, easing: 'ease-in' },
  { frames: [still, out('translate(56px,-60px) rotate(30deg)')], duration: 520, easing: 'ease-in' },
  { frames: [still, out('translateX(-80px)')], duration: 360, easing: 'ease-in' },
  { frames: [still, { transform: 'translateY(-26px)', offset: .35, easing: 'ease-in' }, out('translateY(70px)')], duration: 700, easing: 'ease-out' },
  { frames: [still, out('perspective(80px) rotateY(90deg)')], duration: 360, easing: 'ease-in' },
  { frames: [{ ...still, transformOrigin: '50% 100%' }, { transform: 'scaleY(0)', opacity: 0, transformOrigin: '50% 100%' }], duration: 300, easing: 'ease-in' },
  { frames: [still, { transform: 'scale(.8,1.3)', offset: .3 }, out('translateY(-70px) scale(.3,2)')], duration: 520, easing: 'ease-in' },
  { frames: [still, { transform: 'rotate(-14deg)', offset: .2 }, { transform: 'rotate(14deg)', offset: .4 },
    { transform: 'rotate(-10deg)', offset: .6, opacity: 1 }, out('rotate(0) scale(.6)')], duration: 700 },
  { frames: [still, out('translateY(-24px)')], duration: 1000, easing: 'ease-out' },
  { frames: [still, out('translateY(-64px) scale(.2)')], duration: 560, easing: 'cubic-bezier(.4,0,1,1)' },
  { frames: [still, out('translateX(-72px) rotate(-560deg)')], duration: 760, easing: 'ease-in' },
];

/** 残りの数だけネコチャンを並べ、減ったぶんは消える動きを見せてから外す。動きを減らす設定ではすぐ外す。 */
export function CatMeter({ count, label }: { count: number; label: string }) {
  const [shown, setShown] = useState(count);
  const root = useRef<HTMLSpanElement>(null);
  const last = useRef(count);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = count;
    if (count >= before) { setShown(count); return; }
    // 左から順に消す（2026-12-04 利用者指示）。key を右端からの位置にしてあるので、外すときも左の猫が外れる。
    const cats = [...(root.current?.children ?? [])].slice(0, before - count) as HTMLElement[];
    if (!cats.length || !motionAllowed(root.current) || document.hidden) { setShown(count); return; }
    let live = true;
    const runs = cats.map((cat, order) => {
      const exit = catExits[Math.floor(Math.random() * catExits.length)]!;
      return cat.animate(exit.frames, { duration: exit.duration, delay: order * 90, easing: exit.easing ?? 'linear', fill: 'forwards' }).finished.catch(() => undefined);
    });
    void Promise.all(runs).then(() => { if (live) setShown(current => Math.min(current, last.current)); });
    return () => { live = false; };
  }, [count]);
  const total = Math.max(count, shown);
  return <span ref={root} class="friend-stage-meter" role="img" aria-label={label}>
    {Array.from({ length: total }, (_, index) => <span key={total - index} class="friend-stage-cat"><CatMascot size="sm" /></span>)}
  </span>;
}
