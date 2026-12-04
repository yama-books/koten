import { designCompareV03 } from '../design-compare-v03.ts';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { motionAllowed } from '../list-motion.ts';
import { restorePagePosition, type PagePosition } from './page-position.ts';
import './route-v03.css';

export type RouteMotionV03 = 'forward' | 'back' | 'peer' | 'none';
export const ROUTE_V03 = {
  forward: { duration: 280, offset: 24 },
  back: { duration: 240, offset: -24 },
  peer: { duration: 180, offset: 0 },
} as const;
export const ROUTE_EASE_V03 = 'cubic-bezier(.2,0,0,1)';
/** 戻る・進むときの長さ。最初の 2 割は透明のまま待つ。 */
export const ROUTE_BACK_GENTLE_MS = 600;
export const ROUTE_FORWARD_GENTLE_MS = 520;
/** Comparison candidates only. Keep legacy as the integration baseline until device review. */
export type RouteProfileV03 = 'legacy' | '10%' | '20%' | '30%';
export function routeSpecV03(direction: Exclude<RouteMotionV03, 'none'>, width: number, profile: RouteProfileV03 = 'legacy') {
  if (profile === 'legacy') return { ...ROUTE_V03[direction], easing: ROUTE_EASE_V03 };
  const fraction = profile === '10%' ? .1 : profile === '20%' ? .2 : .3;
  const distance = Math.max(0, width) * fraction;
  return {
    duration: direction === 'forward' ? 340 : direction === 'back' ? 300 : 220,
    offset: direction === 'peer' ? Math.min(12, distance) : direction === 'back' ? -distance : distance,
    easing: 'cubic-bezier(.25,.1,.25,1)',
  };
}

/** Animate the whole committed content region, never an arbitrary child.
 * The header remains outside it. Keep this component mounted across routes.
 * No duplicate live screen, snapshots of answers, or delayed navigation. */
/** True while an enclosing route owner has committed a new route it has not handled yet. */
export function routePendingAbove(el: Element | null | undefined): boolean {
  const owner = el?.parentElement?.closest<HTMLElement>('[data-hy-route-owner]');
  return Boolean(owner && owner.dataset.routeKey !== owner.dataset.routeDone);
}

export function RouteViewportV03({ routeKey, direction, children, ready = true,
  timed = false, returnPosition, profile = designCompareV03().route }: {
  routeKey: string; direction: RouteMotionV03; children: ComponentChildren;
  ready?: boolean; timed?: boolean; returnPosition?: PagePosition | null; profile?: RouteProfileV03;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const last = useRef<string>();
  const latest = useRef({ direction, timed, returnPosition, profile });
  latest.current = { direction, timed, returnPosition, profile };
  useLayoutEffect(() => {
    if (!ready || last.current === routeKey) return;
    const previous = last.current;
    last.current = routeKey;
    const el = body.current, frame = shell.current;
    if (frame) frame.dataset.routeDone = routeKey;
    // An outer owner that is changing route this commit moves the whole page; do not move twice.
    if (routePendingAbove(frame)) return;
    const config = latest.current;
    if (config.direction === 'back' && config.returnPosition) restorePagePosition(config.returnPosition);
    // 前進・同列の遷移は新しい画面の先頭から見せる。前の画面の位置を引き継ぐと、短い画面では途中で止まって見える。
    else if (previous !== undefined && config.direction !== 'none' && window.scrollY > 0) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (previous === undefined || config.direction === 'none' || config.timed || !frame ||
      !motionAllowed(el) || document.hidden || el.querySelector('dialog[open], [aria-modal="true"], .karuta-game, .friend-learning')) return;
    const spec = routeSpecV03(config.direction, el.getBoundingClientRect().width, config.profile);
    // The screens render their common header inside their own <main>; keep it still and move
    // everything else of that page together with one timing (one unit, header outside).
    const page = el.firstElementChild;
    /*
     * 進むときも戻るときも、画面全体を 1 つにして、透明から少し待ってふわっと出す（2026-12-03 利用者指示）。
     * ホームは記録を読み終えてから案内のカードなどが差し込まれる。部品ごとに動かすと、
     * 後から入った部品だけが動かずに現れ、がちゃがちゃして見えた。待つ間に差し込みを済ませる。
     */
    const gentle = config.direction === 'back' || config.direction === 'forward';
    const targets = !gentle && page instanceof HTMLElement && page.querySelector(':scope > .hy-nav-v03')
      ? [...page.children].filter((item): item is HTMLElement => item instanceof HTMLElement && !item.matches('.hy-nav-v03, dialog'))
      : [el];
    const from = spec.offset ? 'translateX(' + spec.offset + 'px)' : 'none';
    let animations: Animation[];
    try {
      animations = targets.map(target => gentle
        ? target.animate([
          { transform: from, opacity: 0 },
          { transform: from, opacity: 0, offset: .2, easing: 'cubic-bezier(.25,.1,.25,1)' },
          { transform: 'none', opacity: 1 },
        ], { duration: config.direction === 'back' ? ROUTE_BACK_GENTLE_MS : ROUTE_FORWARD_GENTLE_MS })
        : target.animate([
          { transform: from, opacity: .78 },
          { transform: 'none', opacity: 1 },
        ], { duration: spec.duration, easing: spec.easing }));
    } catch { return; }
    if (!animations.length) return;
    frame.dataset.moving = '';
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      animations.forEach(item => item.cancel());
      delete frame.dataset.moving;
      el.removeEventListener('pointerdown', finish, true);
      el.removeEventListener('keydown', finish, true);
      window.removeEventListener('resize', finish);
      window.removeEventListener('scroll', finish);
      document.removeEventListener('visibilitychange', finish);
      media?.removeEventListener?.('change', finish);
    };
    el.addEventListener('pointerdown', finish, true);
    el.addEventListener('keydown', finish, true);
    window.addEventListener('resize', finish);
    window.addEventListener('scroll', finish, { passive: true });
    document.addEventListener('visibilitychange', finish);
    media?.addEventListener?.('change', finish);
    void Promise.all(animations.map(item => item.finished)).then(finish, finish);
    return finish;
  }, [routeKey, ready, timed]);
  return <div class="hy-route-v03" ref={shell} data-hy-route-owner data-route-key={routeKey}>
    <div class="hy-route-v03-content" ref={body}>{children}</div>
  </div>;
}
