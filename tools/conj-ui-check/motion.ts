// 押したときの揺れと、記録の画面の切り替わり。動きを減らす設定では何も動かさない。
import assert from 'node:assert/strict';
import type { Context } from './harness.ts';

const running = (selector: string) => `document.querySelector(${JSON.stringify(selector)}).getAnimations().filter(a=>a.constructor.name==='Animation').map(a=>({duration:a.effect.getTiming().duration,easing:a.effect.getTiming().easing,frames:a.effect.getKeyframes().map(f=>({scale:f.scale,transform:f.transform,opacity:f.opacity}))}))`;
const press = (selector: string) => `document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}))`;

export async function motion(context: Context): Promise<void> {
  const page = await context.open({ width: 375, height: 667 });
  await page.evaluate(press('#openRecord'));
  const wobble = await page.evaluate(running('#openRecord'));
  assert.equal(wobble.length, 1, '押したボタンが1回だけ揺れる');
  assert.equal(wobble[0].duration, 420);
  assert.deepEqual(wobble[0].frames.map((frame: any) => frame.scale), ['1', '1.04 0.93', '0.98 1.04', '1.01 0.99', '1']);
  assert.deepEqual(await page.evaluate(`document.getElementById('check').disabled=true;${press('#check')};${running('#check')}`), [], '押せないボタンは揺れない');

  const opened = await page.evaluate(`document.getElementById("openRecord").click();${running('#recordScreen')}`);
  assert.deepEqual(opened.map((one: any) => [one.duration, one.easing, one.frames[0].transform, one.frames[0].opacity]), [[280, 'cubic-bezier(0.2, 0, 0, 1)', 'translateX(24px)', '0']], '記録は右から入る');
  const closed = await page.evaluate(`document.getElementById("closeRecord").click();${running('.wrap')}`);
  assert.deepEqual(closed.map((one: any) => [one.duration, one.frames[0].transform]), [[240, 'translateX(-24px)']], '学習は左から戻る');
  await page.waitForFunction("document.querySelector('.wrap').getAnimations().length===0");
  assert.equal(await page.evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
  // animate が使えなくても、操作は止まらない。
  await page.evaluate("Element.prototype.animate=()=>{throw Error('animate は使えない')}");
  await page.locator('#openRecord').click();
  assert.equal(await page.locator('#recordScreen').isVisible(), true);
  await page.context().close();

  const still = await context.open({ width: 375, height: 667 }, { reducedMotion: 'reduce' });
  await still.evaluate(press('#openRecord'));
  assert.deepEqual(await still.evaluate(running('#openRecord')), []);
  assert.deepEqual(await still.evaluate(`document.getElementById("openRecord").click();${running('#recordScreen')}`), []);
  assert.deepEqual(await still.evaluate(`document.getElementById("closeRecord").click();${running('.wrap')}`), []);
  await still.context().close();
}
