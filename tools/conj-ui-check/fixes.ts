// 用例を出すかどうかの選択は、判別を挟んでも残る。何も書かずに採点するときは確かめる。
import assert from 'node:assert/strict';
import { fillTable, saved, settle, showTable, type Context } from './harness.ts';

const mode = (page: any, name: string) => page.evaluate((value: string) => (document.querySelector(`[data-quiz-mode="${value}"]`) as HTMLElement).click(), name);
const state = (page: any) => page.evaluate('({answered,graded:stats.gradedCells,id:current.id})');

export async function fixes(context: Context): Promise<void> {
  for (const size of [{ width: 375, height: 667 }, { width: 1280, height: 800 }]) {
    const tag = `${size.width}×${size.height}`;
    const page = await context.open(size);
    await page.locator('#rangeChip').click();
    await page.locator('#showExample').uncheck();
    await page.locator('#startStudy').click();
    for (const name of ['form', 'type', 'lemma']) {
      await mode(page, name);
      await settle(page);
      assert.equal(await page.locator('#examplePanel').isVisible(), true, `${tag} ${name}: 判別の例文が消える`);
    }
    await mode(page, 'table');
    await settle(page);
    assert.equal(await page.locator('#examplePanel').isVisible(), false, `${tag}: 前の選択が残らない`);
    assert.equal(await page.locator('[data-settings-tab="record"]').textContent(), '記録');

    // 何も書かずに「採点」。確かめてから採点する。
    const confirm = page.locator('#emptyGradeConfirm');
    await showTable(page, 'naku');
    await page.locator('#check').click();
    assert.equal(await confirm.isVisible(), true, `${tag}: 空のままの採点を確かめない`);
    assert.equal(await page.locator('#emptyGradeText').innerText(), 'まだ何も書いていません。このまま採点しますか？');
    assert.deepEqual(await state(page), { answered: false, graded: 0, id: 'naku' });
    await page.getByRole('button', { name: '戻る', exact: true }).click();
    assert.equal(await confirm.isVisible(), false);
    assert.deepEqual(await state(page), { answered: false, graded: 0, id: 'naku' });
    // マウスのある端末では、戻ったらそのまま書ける。
    if (size.width > 700) {
      // 入力欄は、確認の窓が閉じたあとに開く。
      await page.waitForFunction(() => document.activeElement?.matches('.editor input')).catch(() => assert.fail(`${tag}: 戻ったあとに書けるマスがない`));
      await page.keyboard.type('か');
      assert.equal(await page.locator('.editor input').inputValue(), 'か', `${tag}: 戻ったあとに書けるマスがない`);
      await page.evaluate("closeEditor(false);answers={}");
    }
    await page.locator('#check').click();
    await page.getByRole('button', { name: '採点する', exact: true }).click();
    // 確認の窓が閉じたあとに採点が始まる。始まる前に見ると、保存中でもないので素通りする。
    await page.waitForFunction('answered');
    await saved(page);
    assert.equal(await confirm.isVisible(), false);
    assert.deepEqual(await state(page), { answered: true, graded: 6, id: 'naku' });

    // 1マスでも書けば確かめない。
    await showTable(page, 'naku');
    await fillTable(page);
    await page.evaluate("Object.keys(answers).slice(1).forEach(name=>{answers[name]=''})");
    await page.locator('#check').click();
    await saved(page);
    assert.equal(await confirm.isVisible(), false);
    assert.deepEqual(await state(page), { answered: true, graded: 12, id: 'naku' });

    // 全部が〇のマスなら、空のままが正しい答えなので確かめない。
    await showTable(page, 'kanasi');
    await page.evaluate("blankSlots=new Set(allAnswerSlots().filter(slot=>slotIsZero(slot.row,slot.i)).map(slot=>key(slot.row,slot.i)));render();closeEditor(false)");
    await page.locator('#check').click();
    await saved(page);
    assert.equal(await confirm.isVisible(), false, `${tag}: 〇だけの表で確かめる`);
    assert.equal((await state(page)).answered, true);

    // Enter だけで最後のマスまで空のまま進んでも確かめる。続けて押した Enter は「戻る」になり、採点しない。
    await showTable(page, 'naku');
    await page.locator('.katsuyo .editable-answer').first().click();
    for (let step = 0; step < 6; step += 1) await page.keyboard.press('Enter');
    assert.equal(await confirm.isVisible(), true, `${tag}: Enter で空のまま採点された`);
    assert.equal((await state(page)).answered, false);
    await page.keyboard.press('Enter');
    assert.equal(await confirm.isVisible(), false);
    assert.equal((await state(page)).answered, false);

    // 記録を開いているあいだの Enter は、裏の問題を採点しない。
    await page.locator('#openRecord').click();
    await page.evaluate('document.activeElement.blur()');
    await page.keyboard.press('Enter');
    assert.equal(await confirm.isVisible(), false, `${tag}: 記録の上に確認が出る`);
    assert.equal((await state(page)).answered, false);
    await page.evaluate('closeRecord()');

    // ボタンに焦点があるときの Enter は、そのボタンを押すだけで、採点にも確認にもつながらない。
    for (const [selector, opened] of [['#openSettings', '#settingsDialog'], ['#rangeChip', '#studyDialog'], ['#openRecord', '#recordScreen']]) {
      await showTable(page, 'naku');
      await page.locator(selector).focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator(opened).isVisible(), true, `${tag}: Enter で ${selector} が開かない`);
      assert.equal(await confirm.isVisible(), false, `${tag}: ${selector} の Enter で確認が出る`);
      assert.equal((await state(page)).answered, false);
      await page.evaluate("settingsDialog.close();studyDialog.close();if(!recordScreen.hidden)closeRecord()");
    }
    await showTable(page, 'naku');
    await page.locator('#check').focus();
    await page.keyboard.press('Enter');
    assert.equal(await confirm.isVisible(), true, `${tag}: 採点ボタンの Enter で確かめない`);
    await page.keyboard.press('Escape');
    await page.evaluate('closeEditor(false)');

    // 出せる問題がないときの採点は、何もしない（ページのエラーにもしない）。
    await page.evaluate("window.__kept=current;current=null;requestGrade();current=window.__kept");
    assert.equal(await confirm.isVisible(), false);

    // 「答えを見る」では確かめない。
    await page.locator('#reveal').click();
    await saved(page);
    assert.equal(await confirm.isVisible(), false);
    assert.equal((await state(page)).answered, true);
    await page.context().close();
  }
}
