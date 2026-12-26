# 活用ノート「10問の区切り」とUI手直し Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** conj を「出題を決める → 10問解く → 結果 → 次を選ぶ」で閉じ、レベル・設定・記録への道筋をわかりやすくする。

**Architecture:** 数え方（`conj-session.js`）とレベルの決まり（`conj-level.js`）を、画面に触らない部品として足す。今の `nextQuestion()` は「次へ進む」と「出し直す」を兼ねているので、後者を `startSession()` に分ける。記録の形式と採点は変えない。

**Tech Stack:** 素の HTML / CSS / JS（ビルドなし、クラシックスクリプト）、`node:test`、Playwright。

**Spec:** [2026-12-24-conj-ui-10q-session-design.md](../specs/2026-12-24-conj-ui-10q-session-design.md)。画面の見本は Artifact「活用ノートUI監査」。

## Global Constraints

- 土台: yama-books/koten の PR 160 の先端から切って手元で進める。push と PR の作成は、PR 160 が main に入り、依頼者の了解を得てから。行番号は `2c28242` のもの。ずれていたら関数名で探す。
- PR は5つ。ブランチは `claude/conj-ui-1-touchups`、`-2-levels`、`-3-settings`、`-4-session`、`-5-record`。前の PR が main に入ってから、最新の main で切る。push と PR の作成は依頼者の了解を得てから。マージはしない。
- 変えないもの: `katsuyoProtoV37` と `recordLedger` の形、教材データ、カードの抽選、`hanamaru.png`、表の行高44px以上、5つの配色、縦書きの配置（HANDOFF §38）。
- 移す要素の `id` は変えない。
- 押すものの文字は14px以上、主なボタンは16px、補足は11px以上。押せる範囲は縦44px以上。
- 画面の言葉は「レベル」「記録」「おまかせ」「自分で決める」。画面に「ステージ」「Lv」を残さない。
- 動きは `prefers-reduced-motion: reduce` のとき出さない。
- 新しい実行ファイルは `publish-allowlist.txt` と `docs/PUBLISH_MANIFEST.md` §4.3 に足す。変えた js / css は、読み込み側の `?v=` を `20261224-ui<PR番号>` のように更新する。
- 新しい画面の試験は `tools/conj-ui-check` に足す。今ある試験は、spec §7「書き換えが必要な今の試験」に挙げたもの以外、期待値を変えない。ほかが赤くなったら止めて相談する。
- コミットの末尾に `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` を付ける。

**PR ごとの最後の確認**（各 PR の最後のタスクで行う。全部 exit 0）:

```bash
npm test && npm run lint && npm run typecheck && npm run build
npm run check:eol && npm run scan:publish
npm run check:conj-ui && npm run check:conj-quiz -- --smoke
CONJ_LAYOUT_VIEWPORTS=phoneSE375,pc1280 npm run check:conj-layout
```

そのあと `conj/HANDOFF.md` に節を1つ足す（変えたこと、確かめたこと、確かめていないこと）。

## Review Focus

試験がないと見落としやすく、使う人が困るもの。担当のタスクに試験を入れてある。

1. 「次の問題」や Enter の連打。問題が飛んだり、二重に数えたりしない（Task 10）
2. 範囲が1項目だけのとき。同じ語が続いても10問で終わる（Task 10）
3. 端末の容量がいっぱいで保存できないとき。10問は進み、保存できなかったことを知らせる（Task 10）
4. 結果画面、設定、カード図鑑を開いているときの Enter。裏の問題が動かない（Task 11）
5. 別のタブで記録を消したとき。途中の10問は続き、消した記録からレベルが戻らない（Task 7）

## ファイルの受け持ち

| ファイル | 受け持つこと | 作る PR |
|---|---|---|
| `conj/conj-controls.css` | 操作の文字、押せる範囲、固定するボタンの行、マルの位置 | 1 |
| `conj/conj-motion.js` | 押したときの揺れ、画面の切り替わり | 1 |
| `tools/conj-ui-check/index.ts` | この計画の画面試験 | 1 |
| `conj/conj-level.js` | 段数、説明文、到達レベル、次までの目安 | 2 |
| `conj/conj-session.js` | 10問の状態と集計 | 4 |
| `conj/conj-session-ui.js`・`.css` | 進み具合、結果画面、レベルの説明 | 2で作り、4と5で足す |

---

## PR 1　手直し

### Task 1: マルとチェックを太くする

**Files:**
- Replace: `conj/img/result-ok.png`, `conj/img/result-ng.png`
- Create: `conj/conj-controls.css`, `tools/conj-ui-check/index.ts`
- Modify: `conj/index.html`（840・920行付近の `.cell-result-icon`、`<link>`）、`conj/conj-quiz-ui.js:384`、`conj/conj-quiz-ui.css:51-52`、`package.json`、`.github/workflows/ci.yml`、`tools/conj-layout-check/index.ts:63-70`、公開リスト2つ

**Interfaces:**
- Produces: `npm run check:conj-ui`（`--webkit`、`--only=<組の名前>` を受ける）。組は `marks` `controls` `fixes` `levels` `settings` `session` `record`。サーバーは `tools/conj-quiz-check` と同じ作りで、空いているポートを使う。外部への通信は止める。

- [ ] **Step 1: 失敗する試験を書く**（組 `marks`、375×667 と 1280×800）。活用表は `naku` と `kanasi`（2列）を、1マスだけ誤答にして採点する

```ts
for (const mark of marks) {                       // .cell-result-icon と、その td の矩形
  assert.ok(inside(mark.rect, mark.cell), `${tag}: 印がマスからはみ出す`);
  assert.ok(mark.textZ > mark.markZ, `${tag}: 答えが印の後ろにある`);
}
assert.equal(Math.round(singleColumnMark.height), 40);
assert.ok(pngBytes('result-ok.png') + pngBytes('result-ng.png') < 20_000);
// 判別: 誤答の選択肢に × ではなくチェックの画像が出る
assert.equal(await page.locator('.quiz-choice.is-wrong img.quiz-wrong-mark').getAttribute('src'), './img/result-ng.png');
assert.equal(afterContent, 'none');
```

- [ ] **Step 2: `npm run check:conj-ui -- --only=marks` が、はみ出しで落ちるのを確かめる**
- [ ] **Step 3: 画像を差し替える。** `ui-audit-proposal/img/ok-bold.png` を `result-ok.png` に、`ng-bold.png` を `result-ng.png` に写す（元の線を均等に太らせたもの。線は高さの10%、177×192 と 197×192）
- [ ] **Step 4: 位置を直す。** 1列のマスは高さ40px、中央。`.combo-slot` と `.multi-form-slot` では、その枠に収まる高さまで縮める。印は答えの文字の後ろに置き、採点後の `.blank-frame` の背景を透明にして隠れないようにする。古い `translateY(-36px)` と `-31px` は消す。誤答の選択肢には、正解の印（`conj-quiz-ui.js:387`）と同じ作りで `quiz-wrong-mark` を足し、`::after` の「×」を消す
- [ ] **Step 5: `check:conj-layout` を広げる。** 画面に `{ name: 'pc1280', width: 1280, height: 800, mobile: false }` を足し、全問の採点後に「印が自分のマスの中にある」を確かめる
- [ ] **Step 6: `check:conj-ui -- --only=marks` と `CONJ_LAYOUT_VIEWPORTS=phoneSE375,pc1280 npm run check:conj-layout` が通る。** CI には `check:conj-quiz` の次に、Chromium と `-- --webkit` の2行を足す
- [ ] **Step 7: Commit** `feat(conj): 手書きのマルとチェックを形のまま太くする`

### Task 2: 文字の大きさ、押せる範囲、ボタンの行

**Files:** Modify: `conj/conj-controls.css`、`conj/index.html`（`#rangeChip` の中身を `<span>` で包む。`syncRangeUI` はその `<span>` に書く）／ Test: `tools/conj-ui-check/index.ts`

- [ ] **Step 1: 失敗する試験を書く**（組 `controls`、320×568・375×667・820×1180・1280×800、4モード）

```ts
const controls = ['#rangeChip','#openRecord','#openSettings','#kdEntry','#check','#reveal','#next','[data-quiz-mode]'];
// 見えているものだけを見る。hitHeight は、中心の上下22pxの点で elementFromPoint が自分（か中の要素）を返すか
assert.ok(fontSize >= 14 && hitHeight, `${tag} ${selector}`);
assert.ok(primaryFontSize >= 16);
assert.ok(document.documentElement.scrollWidth <= innerWidth);
assert.ok(rangeChipHeight < 50, '長い範囲名が2行になる');          // 形容詞・形容動詞 で見る
assert.ok(checkRect.bottom <= innerHeight, '採点が画面の外');       // 1280×800
```

- [ ] **Step 2: 落ちるのを確かめる**（今は 10px、下端 924px）
- [ ] **Step 3: `conj-controls.css` に書く。** `index.html` の最後の `<link>` として読み、散らばった上書きに勝つ。高さ700px以下のスマホでは見た目の高さを変えず、`::after` で範囲だけ広げる。隣の範囲とは重ねない。701px以上では `.actions` を `position:sticky; bottom:0` にし、カードと同じ背景を付ける。出典などの補足は11px以上にする
- [ ] **Step 4: `check:conj-ui -- --only=controls` と、7画面すべての `npm run check:conj-layout` が通る。** 「答えの後のボタンが画面外」が出たら、文字ではなく余白を詰める
- [ ] **Step 5: Commit** `feat(conj): 操作の文字と押せる範囲を広げる`

### Task 3: 押したときの揺れと画面の切り替わり

**Files:** Create: `conj/conj-motion.js` ／ Modify: `conj/index.html`（`openRecord` 6532、`closeRecord` 6537）

**Interfaces:**
- Produces: `window.ConjMotion.enter(el: Element, direction: 'forward' | 'back'): void`。読み込むと、押したときの揺れも `document` に付く。

- [ ] **Step 1: 失敗する試験を書く**（組 `controls`）。`#openRecord` を押すと `getAnimations()` に 420ms の動きが1つ。記録を開くと `#recordScreen` に 280ms、戻ると学習側に 240ms。reduced motion ではどれも0件。`disabled` のボタンは揺れない
- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** 揺れの値は `press-puyo.ts` の `WOBBLE` をそのまま写す（420ms、`ease-out`、`scale` だけを動かす）。`enter` は `RouteViewportV03.tsx` の値で、forward 280ms・右24px、back 240ms・左24px、`cubic-bezier(.2,0,0,1)`。`animate` が使えなくても操作は止めない
- [ ] **Step 4: 通るのを確かめる**
- [ ] **Step 5: Commit** `feat(conj): 押し心地と画面の切り替わりを百人一首にそろえる`

### Task 4: 細かな不具合と名前

**Files:** Modify: `conj/index.html`（3240・3292・3360行付近、`grade` 5690、`check.onclick` 6596、Enter の処理 6842–6870）、`conj/conj-quiz-ui.css` ／ Test: `tools/conj-ui-check/index.ts`

**Interfaces:**
- Produces: `requestGrade(): void`。活用表で全部の答えが空なら確認を出し、そうでなければ `grade(false)`。判別のときは、今どおり `grade(false)` へ渡す。

- [ ] **Step 1: 失敗する試験を書く**（組 `fixes`）

```ts
// 判別の3モードで .example-toggle が見えない。活用表に戻ると、前の選択のまま見える
// 何も書かずに #check → #emptyGradeConfirm が見え、answered は false、記録は増えない
assert.equal(await page.locator('#emptyGradeText').innerText(), 'まだ何も書いていません。このまま採点しますか？');
// 「戻る」で閉じて問題に戻る。「採点する」で1回だけ採点する。1マスでも書けば確認は出ない
// Enter だけで最後のマスまで空のまま進んでも、同じ確認が出る。次の問題へ行くと確認は消えている
assert.equal(await page.locator('#openRecord').innerText(), '記録');
assert.equal(await page.locator('[data-settings-tab="record"]').innerText(), '記録');
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** 「採点」を押したときと Enter の `grade(false)` を `requestGrade()` に替える。`.example-toggle[hidden]{display:none}` を足す。`conj-record-screen.test.ts` の「データ」のタブ名だけを「記録」に直す
- [ ] **Step 4: `check:conj-ui` と「PR ごとの最後の確認」が通る**
- [ ] **Step 5: HANDOFF を書いて Commit** `fix(conj): 空のままの採点を確かめ、使えない用例の欄を隠す`

---

## PR 2　レベル

### Task 5: 判定から降格をなくし、どの段でも中身が変わるようにする

**Files:** Modify: `conj/conj-quiz-engine.mjs:275-309`、`conj/conj-range.js:177-196`、`conj/index.html:4331-4339,4366-4374` ／ Test: `tests/unit/conj-quiz-integration.test.ts:105-106`、`tests/unit/conj-range.test.ts`、`tests/unit/conj-record-screen.test.ts:158-167`

**Interfaces:**
- Produces: `quizMasteryStage(history, partOfSpeech, quizMode)` は、これまでに達した最高の段（0〜3）を返す。`ConjRange.tableMastery(slotStats, keys): number`（0〜1）。`autoTableLevel` はこれを使う。

- [ ] **Step 1: 試験を直して足す**

```ts
assert.equal(engine.quizMasteryStage({events:[...earned.events,...Array.from({length:4},badRow)]},'動詞'),2,'誤答4問でも下がらない');
assert.equal(engine.quizMasteryStage({events:[...earned.events,...Array.from({length:8},badRow)]},'動詞'),2,'誤答が続いても下がらない');
// 24マスのうち12マスを1回ずつ正解
assert.equal(range.tableMastery(slots,keys),.5);
assert.equal(range.autoTableLevel(slots,keys),4);
```

- [ ] **Step 2: `node --experimental-strip-types --test tests/unit/conj-quiz-integration.test.ts tests/unit/conj-range.test.ts` が落ちる**
- [ ] **Step 3: 降格の2行と使わなくなる変数を消し、`tableMastery` を切り出す。昇格の条件としきい値は変えない**
- [ ] **Step 4: 通るのを確かめて Commit** `feat(conj): 一度上がったレベルを下げない`
- [ ] **Step 5: 空欄の割合を直す。** 依頼者が承認済み（spec §0 の終わり）。割合は用言も助動詞も `.16 .33 .50 .66 .66 .83 1`。`includeZero` と `hideKind` は変えない。`label` の「活用型・接続なし」は残す（`conj-gloss.test.ts:237` が見ている）。先に次の試験を足して、落ちるのを見る

```ts
const blanks=(cells,ratios)=>ratios.map(r=>Math.max(1,Math.ceil(cells*r)));
assert.deepEqual(blanks(6,generalRatios),[1,2,3,4,4,5,6]);
assert.deepEqual(auxRatios,generalRatios);
```

- [ ] **Step 6: 通るのを確かめて Commit** `fix(conj): レベルが上がれば必ず出題が変わるようにする`

### Task 6: `conj-level.js`

**Files:** Create: `conj/conj-level.js`、`tests/unit/conj-level.test.ts` ／ Modify: 公開リスト2つ

**Interfaces:**
- Produces: `window.ConjLevel`（`conj-range.js` と同じく、読み込むだけで `globalThis` に付く）

```ts
type Mode = 'table' | 'form' | 'type' | 'lemma';   type Group = 'yogen' | 'aux';
type Levels = Record<Mode, Record<Group, number>>;  type Up = { mode: Mode; group: Group; from: number; to: number };
STORAGE_KEY = 'conjLevels';  MAX = { table: 7, form: 3, type: 4, lemma: 3 };
steps(mode, group): string[];  MODE_NAMES: Record<Mode, string>;  GROUP_NAMES = { yogen: '用言', aux: '助動詞' };
groupOf(itemOrPartOfSpeech): Group;                 // pos でも「助動詞」などの品詞名でも受ける
load(storage): Levels | null;                       // ない・壊れている → null。範囲外の値は端に寄せる
save(storage, levels): boolean;                     // 失敗しても投げず false
raise(reached: Levels | null, computed): { reached: Levels; ups: Up[] };  // 高いほう。null からは ups なし
quizLevel(mode, group, history, stageFn): number;   // min(stage + 1, MAX[mode])
remaining(mode, group, history, level, stageFn): number | null;  // あと最短何問。最高なら null
tableProgress(mastery, level): number | null;       // 次のレベルまで 0〜1。7なら null
```

> 2026-12-24 依頼者の指示で、段ごとの説明（下の表と `steps()`）はやめ、一言の `describe(mode, group)` と階段の図に替えた。用語は「活用の種類」。

`steps` の言葉（活用表だけ、用言と助動詞で違う）:

| モード | レベル1から順に |
|---|---|
| table・用言 | 空欄は2割ほど／空欄は3割ほど／空欄は半分ほど／空欄は7割ほど／空欄は7割ほど・活用の型を隠す／空欄は8割ほど・活用の型を隠す／全部空欄・活用の型を隠す |
| table・助動詞 | 空欄は2割ほど／空欄は3割ほど／空欄は半分ほど／空欄は7割ほど・〇のマスも出る／空欄は7割ほど・活用の型と接続を隠す／空欄は8割ほど・活用の型と接続を隠す／全部空欄・活用の型と接続を隠す |
| form | ヒントで4行見える／ヒントで3行見える／ヒントで2行見える |
| type | 近い型から選ぶ／同じ品詞から選ぶ／品詞をまたいで選び、動詞は行も答える／全候補から選び、動詞は行も答える |
| lemma | ヒントに品詞と活用の種類が出る／ヒントに品詞だけが出る／ヒントの文が出ない |

- [ ] **Step 1: 失敗する試験を書く**（値は、今の判定コードで確かめてある。`ok(mode, pos)` はヒントなしの正解1件、`R(event, n)` はその n 件）

```ts
assert.equal(quiz('type','yogen',R(ok('type','動詞'),20)),4);
assert.equal(quiz('form','yogen',R(ok('form','動詞'),20)),3);
assert.equal(quiz('type','aux',R(ok('type','動詞'),20)),1,'動詞の正解は助動詞のレベルを上げない');
assert.equal(quiz('type','yogen',R(ok('type','形容詞'),10)),3);
assert.equal(remaining([],1),5);  assert.equal(remaining(R(ok(),3),1),2);
assert.equal(remaining(R(ok(),5),2),5);  assert.equal(remaining(R(ok(),10),3),8);  assert.equal(remaining(R(ok(),18),4),null);
assert.equal(level.load(storageWith('{bad')),null);
assert.equal(level.load(storageWith('{"version":1,"reached":{"form":{"aux":99}}}')).form.aux,3);
assert.equal(level.save(fullStorage,levels),false);
assert.deepEqual(level.raise(null,{table:{yogen:4}}).ups,[]);
const next=level.raise(reached /* table.yogen=4 */,{table:{yogen:2,aux:3}});
assert.equal(next.reached.table.yogen,4);
assert.deepEqual(next.ups,[{mode:'table',group:'aux',from:1,to:3}]);
assert.equal(level.tableProgress(.95,7),null);  assert.equal(level.tableProgress(.1,3),0);
for (const mode of Object.keys(level.MAX)) for (const group of ['yogen','aux']) assert.equal(new Set(level.steps(mode,group)).size,level.MAX[mode]);
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** `remaining` は、ヒントなしの正解を履歴の末尾に1件ずつ足し、`quizLevel` が `level` を超えるまで数える（上限20）
- [ ] **Step 4: 通るのを確かめて Commit** `feat(conj): 到達レベルの決まりを1か所にまとめる`

### Task 7: 画面にレベルをつなぐ

**Files:**
- Create: `conj/conj-session-ui.js`、`conj/conj-session-ui.css`
- Modify: `conj/index.html`（3252–3290、3570–3581、4341–4364、5312、5751、6143、6180、6617–6636、7219–7242）、`conj/conj-quiz-ui.js:70-150`、`tools/conj-layout-check/index.ts:314,383-385,447,536`、`tools/conj-quiz-check/index.ts:464-471,705-710`、`tests/unit/conj-record-screen.test.ts:858-860`

**Interfaces:**
- Consumes: Task 5・6
- Produces（どれも `index.html` の広域関数）:
  - `activeLevels: Levels` — いま出題に使っているレベル
  - `computeLevels(): Levels` — 記録から計算。活用表は、範囲に関係なく用言・助動詞それぞれの全項目のマスを使う
  - `raiseLevels(options?: { silent?: boolean }): Up[]` — 計算し、高いほうを保存して `activeLevels` に入れる。`silent` なら空の配列を返す
  - `levelFor(mode: Mode, group: Group): number` — 自分で決めた値があればそれ、なければ `activeLevels`
  - `levelForPos(pos = current?.pos): number` — `levelFor('table', groupOf(pos))`
  - `isManualLevel(mode: Mode): boolean`
  - `openLevelDialog(): void`

- [ ] **Step 1: 失敗する試験を書く**（組 `levels`）

```ts
// 用言だけ正解を20件入れて判別（種類）で両方の問題を出す
assert.equal(badgeOnVerb,'用言 レベル4');  assert.equal(badgeOnAux,'助動詞 レベル1');
// 範囲を「動詞」→「四段だけ」→「すべて」と変えても、活用表の用言のレベルが同じ
// 初回: conjLevels なし + 旧計算で Lv5 の記録 → レベル5以上で始まり、案内は出ない
// conjLevels が '{bad' でも起動し、setItem が例外でも採点と記録が続く。page error は0件
// 記録を消す → conjLevels が消え、全部レベル1。別タブで消したとき（storage イベント）も同じで、解いている問題は変わらない
// #levelBadge → 「ヒントなしの正解が、あと最短5問続くと上がります」「いまここ」が見える。終止形では終止形の3段だけが並ぶ
// 「活用表を常に表示」 → 「活用表を出しているあいだは、レベルは上がりません」
assert.ok(!/ステージ|Lv\d/.test(await page.locator('body').innerText()));
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: レベルの取り出し口をつなぐ。** `autoLevelCache` と `refreshTableLevel` を上の関数に置き換える。`bootConj` で `ConjRecordReady` になり判別の部品も読めたあと、`conjLevels` がなければ、計算値と「今の範囲での旧計算の値」の高いほうを、範囲に入っているまとまりに入れて保存する。それまでは計算値を保存せずに使う。この PR では `nextQuestion()` のたびに `raiseLevels()` を呼ぶ（Task 10 で10問ごとに変える）。取り込みと同期のあとは `silent` で呼ぶ
- [ ] **Step 4: 判別につなぐ。** `masteryStage` を `levelFor(mode, group) - 1` にする。略称は `masteryStage >= 2` で決め、使わなくなる `shouldUseShortTypeLabels` は消す。その試験（`conj-quiz-integration.test.ts:86-87`）は、同じことを `quizState.shortLabels` で画面の試験として残す
- [ ] **Step 5: バッジと説明を作る。** `#quizStageBadge`・`#openQuizStageHelp`・`#tableLevelBadge`・使われていない5本のつまみ（3262–3290行と `bindLevelMeter`）をなくし、ボタン `#levelBadge` 1つにする。表示は「用言 レベル3」、自分で決めているときは「レベル3（固定）」。色は、レベルを段数で割って今の4色に当てる。`#quizStageDialog` は `#levelDialog` にし、中身は `steps()` から作る
- [ ] **Step 6: 今の試験を直す。** `check:conj-layout` は、つまみの代わりに `tablePrefs={version:1,mode:'manual',manualLevel:level}` を入れ、`levelForPos()===level` を確かめてから解く。今はレベル4と7を頼んでも1で走っている。`check:conj-quiz` は、履歴を入れる前に `conjLevels` を消し、入れたあと `raiseLevels()` を呼ぶ。期待する段は変えない
- [ ] **Step 7: 「PR ごとの最後の確認」が通る。** レベル7の全問走査で初めて見つかる不具合があれば、直す前に報告する
- [ ] **Step 8: HANDOFF を書いて Commit** `feat(conj): レベルの表示を用言と助動詞に分け、説明を実態に合わせる`

---

## PR 3　出題設定

### Task 8: 出題設定を1枚にまとめる

**Files:** Modify: `conj/index.html`（3240–3293、3388–3540、6190–6210、6700–6795）、`conj/conj-quiz-ui.js:40-72`、`conj/conj-session-ui.css`、`tools/conj-quiz-check/index.ts:112-131,140-191,268-275,455-461`、`tests/unit/conj-record-screen.test.ts:841-857`

**Interfaces:**
- Consumes: `levelFor`、`isManualLevel`、`ConjLevel.steps`
- Produces:
  - `openStudySettings(focusId?: string): void` — `#studyDialog` を開く
  - `studyChanged: boolean` — 開いてから、モード・範囲・難しさが変わったか
  - `restartQuestions(): void` — 新しく出し直す入口。この PR では `nextQuestion()` を呼ぶだけ（Task 10 で `startSession()` に替わる）
  - `applyQuizMode(mode: Mode): void` — モードの表示と保存だけを行い、出し直さない
  - `conjQuizPreferences.levels: { form, type, lemma: number | null }`。`null` はおまかせ。活用表は今の `conjTablePreferences` を使う

- [ ] **Step 1: 失敗する試験を書く**（組 `settings`、320×568 と 820×1180）

```ts
// #rangeChip の文字は「出題：動詞 ▾」。押すと #studyDialog に4つの見出し
assert.deepEqual(headings,['何を練習する？','どこから出す？','難しさは？','見せ方']);
// 活用表: 用例あり・活用表の表示なし。判別: その逆。「細かく決める」は活用の種類だけ
// 自分で決める → #levelSlider の最大が 7 / 3 / 4 / 3。活用表では空欄の見本の数が 1,2,3,4,4,5,6（用言の6マス）
// 範囲を2回変えても、開いているあいだは current が同じ。閉じると1回だけ変わる
// 用例の表示だけを変えて閉じる → current も答えの書きかけも同じ
// 「この設定で始める」と「とじる」で結果が同じ
// 古い保存 {choiceScope:'near',rowMode:'select',supportLevel:2} がそのまま効く
// 先生のコードを使っているあいだ、範囲は押せず、難しさは変えられる。全部外す → 直前の範囲を保つ
// 歯車には「表示」「記録」のタブだけ。横はみ出しなし、「この設定で始める」は常に見える
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 要素を移す。** `#quizMode`、範囲と先生のコードの部品、`#choiceScope`、`#rowMode`、`#supportLevel`、`#showExample` を `id` のまま `#studyDialog` に移す。`#tableLevelMode` と `#tableManualLevel` は、`name="levelMode"` のラジオと `#levelSlider` に替える。「細かく選ぶ」「先生のコード」「細かく決める」は `<details>`。「習熟度に合わせる」は「おまかせ」に直す
- [ ] **Step 4: 出し直しを閉じるときにまとめる。** 変更は今どおりその場で保存し、`studyChanged` を立てる。`#studyDialog` の `close` で `restartQuestions()` を1回だけ呼ぶ。画面を開かずに変わるとき（モードのタブ、隠れた `#pos`）は、今どおりすぐ出し直す
- [ ] **Step 5: 入口を直す。** `#rangeChip`、`#openQuizModes`、読めない範囲コードの案内（6789・6793行）は `openStudySettings` へ。`activateSettingsTab` の初めのタブは `display`
- [ ] **Step 6: 今の試験は、開く場所だけを直す。** `chooseMode`・`setAdvanced`・先生の範囲の手順は `#studyDialog` を開く形にする
- [ ] **Step 7: 「PR ごとの最後の確認」が通る。HANDOFF を書いて Commit** `feat(conj): 出題設定を1枚にまとめる`

---

## PR 4　10問の区切り

### Task 9: `conj-session.js`

**Files:** Create: `conj/conj-session.js`、`tests/unit/conj-session.test.ts` ／ Modify: 公開リスト2つ

**Interfaces:**
- Produces: `window.ConjSession`。どの関数も、渡された状態を書き換えずに新しい状態を返す

```ts
type Entry = { itemId: string; blankSlots?: string[]; example?: object };   // もう一度出すための材料
type Result = Entry & { heading: string; revealed: boolean; correct: boolean;
  cells: { correct: number; total: number }; misses: { label: string; answer: string }[] };
type Session = { mode: Mode; kind: 'normal' | 'retry' | 'weak'; size: number; label: string;
  itemIds: string[] | null; queue: Entry[] | null; startPoints: number; results: Result[]; cards: string[] };
SIZE = 10;
create(options: Partial<Session> & { mode: Mode }): Session;    // retry の size は queue の長さ
record(session, result): Session;                                // 終わっていたら足さない
isDone(session): boolean;
position(session, answered: boolean): number;                    // いま何問目か（1〜size）
nextEntry(session): Entry | null;                                // retry の次の1問
addCard(session, id: string): Session;                           // 同じカードは1回
summary(session): { graded: number; correct: number; revealed: number;
  cells: { correct: number; total: number }; missed: Result[]; perfect: boolean; low: boolean };
```

- [ ] **Step 1: 失敗する試験を書く**

```ts
assert.equal(isDone(after(9)),false);  assert.equal(isDone(after(10)),true);
assert.equal(record(after(10),miss).results.length,10,'11問目は足さない');
assert.equal(position(after(3),false),4);  assert.equal(position(after(4),true),4);
// 答えを見た2問 + 正解5 + 誤答3
assert.deepEqual(pick(summary(s)),{graded:8,correct:5,revealed:2,perfect:false,low:false});
assert.equal(summary(allRevealed).perfect,false);  assert.equal(summary(allRevealed).low,false);
assert.equal(summary(tableWith(17,36)).low,true);  assert.equal(summary(tableWith(18,36)).low,false);
assert.equal(create({mode:'form',kind:'retry',queue:[a,b]}).size,2);
assert.deepEqual(before,snapshot,'渡した状態を書き換えない');
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** `low` は、活用表ではマス、ほかは問題の数で、半分に届かないとき。採点した問題がなければ false。`perfect` は1問以上を採点し、まちがいも答えを見た問題もないとき
- [ ] **Step 4: 通るのを確かめて Commit** `feat(conj): 10問の状態と集計を足す`

### Task 10: 出題を10問で区切る

**Files:** Modify: `conj/index.html`（4087–4089、4328、5690–5793、6571–6600、6842–6870、7219–7242）、`conj/conj-quiz-ui.js:84-110,440-485`、`conj/conj-session-ui.js`・`.css`、`tools/conj-layout-check/index.ts:380-395`

**Interfaces:**
- Consumes: Task 7・8・9
- Produces:
  - `session: Session`
  - `startSession(options?: { kind?, queue?, itemIds?, label? }): Up[]` — `raiseLevels()` を呼んでレベルを固定し、`create` して1問目を出す。`options` なしはふつうの10問
  - `noteResult(result: Result): void` — 採点と記録の保存のあとに1回呼ぶ
  - `sessionAllowsItem(item): boolean` — `itemIds` があればそれだけで判定し、先生の範囲を使っているときは両方を満たすもの。なければ今の範囲
  - `nextQuestion()` は「次へ進む」だけになる。終わっていれば `showResult()`（Task 11。それまでは `startSession()`）

- [ ] **Step 1: 失敗する試験を書く**（組 `session`）

```ts
// 4モードとも、10問目の答えのあと #next の文字が「結果を見る」。それまでは「次の問題」
// 進み具合は「1 / 10」から。「答えを見る」でも1つ進み、記録は増えない
// モード・範囲・レベルを変えると「1 / 10」に戻る。配色と用例の表示では戻らない
// #next を続けて3回押す、Enter を続けて3回押す → 1問だけ進み、results は1問に1件
// 範囲が「ナ変」だけ → 10問で終わる。出せる問題がない → 今の案内が出て、進み具合は隠れる
// setItem が例外を投げる → 「記録を保存できませんでした」が見え、進み具合は進む
// 途中でレベルが上がる条件を満たしても、バッジは10問のあいだ同じ
// 5問でモードを変える → 次の1問目の上に「用言がレベル2に上がりました」。もう一度変えても出ない
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 入口を分ける。** `restartQuestions()`、先生の範囲の適用と解除、`#pos`、モードのタブ、起動の1回目を `startSession()` にする。答えのあとの Enter と `#next` だけが `nextQuestion()` を呼ぶ。Task 7 で入れた、1問ごとの `raiseLevels()` はここへ移す
- [ ] **Step 4: 結果を渡す。** `grade()` と `gradeQuiz()` の最後で `noteResult` を呼ぶ。活用表の `misses` は「命令形」と正答、判別は設問の種類と正答。`pool()` と `quizEntryMatchesRange` は `sessionAllowsItem` を使う。`retry` は `nextEntry` のとおりに出す（活用表は同じ `blankSlots`、判別は同じ `example`）
- [ ] **Step 5: 進み具合を出す。** `#sessionProgress`（細い線）と「4 / 10」をカードの上端に置く。高さは合わせて18px以内。途中でやめたときのレベルアップの1行は `role="status"`、4秒で消え、押す場所をふさがない
- [ ] **Step 6: `check:conj-layout` の Enter の走査は、1問ごとに `startSession()` を呼んでから問題を入れる。** 確かめることは変えない
- [ ] **Step 7: 通るのを確かめて Commit** `feat(conj): 出題を10問で区切る`

### Task 11: 結果画面

**Files:** Modify: `conj/index.html`（`main.card` の次に `<section id="sessionResult" hidden>`、Enter の処理）、`conj/conj-session-ui.js`・`.css`

**Interfaces:**
- Consumes: `ConjSession.summary`、`raiseLevels`、`ConjMotion.enter`、`startSession`、`openRecord`
- Produces: `showResult(): void`、`hideResult(): void`（`startSession` が呼ぶ）

- [ ] **Step 1: 失敗する試験を書く**（組 `session`、320×568・375×667・820×1180）

```ts
// 開くと main.card が隠れ、見出し「10問の結果」にフォーカス。横はみ出しなし
assert.match(quizResult,/8 \/ 10問 正解/);
assert.match(tableResult,/31 \/ 36マス 正解/);  assert.match(tableResult,/全部できた表 6 \/ 10/);
// 答えを見た2問 → 「答えを見た 2問」。全部見た → 成績は「—」、「レベルを1つ下げる」なし
// レベルアップ → 「助動詞がレベル3に上がりました」と steps() の文。結果を開き直しても、次の10問でも、二度目は出ない
// 自分で決めているとき → 案内なし。おまかせに戻すと上がったレベル
// 誤答8問 → 5件と「ほか3件」。押すと8件。全問正解 → はなまる
// 「まちがえた2問をもう一度」→「1 / 2」。同じ空欄、同じ例文。終わると結果。全部正解なら、このボタンはない
// 半分未満でレベル2以上 → 「レベルを1つ下げる」→ 自分で決める・1つ下で次の10問。おまかせに戻すと元の到達レベル
// 記録を見る → 戻る → 同じ結果画面
// 結果・#studyDialog・#kdCollection を開いて Enter（ボタンの外）→ current と session.results が変わらない
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** 並びは spec §2「結果画面」のとおり。`showResult` で1度だけ `raiseLevels()` を呼び、今のモードの `ups` だけを見せる（今の10問で動くのは、そのモードだけ）。主ボタンは「次の10問へ」。ポイントは `stats.points - session.startPoints`。Enter の処理の先頭で、結果画面か `#studyDialog` か `#levelDialog` が開いていたら何もせず戻る
- [ ] **Step 4: 通るのを確かめて Commit** `feat(conj): 10問の結果とレベルアップの案内を出す`

### Task 12: カードの通知

**Files:** Modify: `conj/kotodama-reward-ui.js:327-346,585,640`、`conj/kotodama-reward-ui.css:565-573`、`conj/index.html`（設定の「表示」）、`conj/conj-session-ui.js`

**Interfaces:**
- Produces: `showReward(id)` の先頭で `window.dispatchEvent(new CustomEvent('koten:conj-card', { detail: { id, name } }))`

- [ ] **Step 1: 失敗する試験を書く**（組 `session`、375×667 と 820×1180）

```ts
// 保存がない人は小さい通知。':compact-notice' が 'false' の人は大きい通知のまま
// 小さい通知の矩形は #next・#feedback・.katsuyo・#gloss のどれとも重ならない
// 2枚もらった10問の結果に「札 2枚」。結果を開いたあとに届いた1枚も足される
// 設定「表示」とカード図鑑のチェックが、どちらを変えても同じになる
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** 小さい通知は画面の右上（`env(safe-area-inset-top)` を守る）に移す。抽選と保存の関数には触らない
- [ ] **Step 4: 「PR ごとの最後の確認」が通る。HANDOFF を書いて Commit** `feat(conj): カードの獲得を小さく知らせ、結果にまとめる`

---

## PR 5　記録

### Task 13: 記録から練習へ

**Files:** Modify: `conj/index.html`（3583–3680、`renderRecord` 5911、`openReviewModal` 6362）、`conj/conj-session-ui.js`・`.css`

**Interfaces:**
- Consumes: `startSession({ kind: 'weak', itemIds, label })`、`applyQuizMode`、`activeLevels`、`kindRings`
- Produces: `practiceKind(ring, prefix: '苦手' | '練習'): void`

- [ ] **Step 1: 失敗する試験を書く**（組 `record`、375×667 と 820×1180）

```ts
// 「いまのレベル」に4モード × 用言・助動詞の8つ。activeLevels と同じ値
// 枠付きの種類が ナ変 → 「苦手なナ変を10問練習」。押すと記録が閉じ、出る語が全部 ナ変、上に「苦手：ナ変」
// 3回以上解いた種類がない → ボタンなし
// 円 → 例題 → 「この種類を10問練習」→ 上に「練習：四段」
// 結果に「もう10問」「いつもの出題に戻る」。戻ると元の範囲。localStorage の conjRangePreferences は最初から変わらない
// 判別で出せない種類 → 活用表で出る
// 先生の範囲が助動詞だけ → 動詞の円に練習ボタンがなく、苦手の候補にも出ない
// 「書き出し・読み込み・同期」→ 設定の「記録」が開く
```

- [ ] **Step 2: 落ちるのを確かめる**
- [ ] **Step 3: 実装する。** 苦手は、今の `ring.weak` のうち習熟度が最も低いもの。4つの品詞すべてから選ぶ。`practiceKind` は `itemIds` を `ring.exampleItems` から作る。今のモードに出せる問題がなければ、先に `applyQuizMode('table')` を呼ぶ。`weak` の結果画面では、「次の10問へ」を「もう10問」に替え、「いつもの出題に戻る」を足す
- [ ] **Step 4: 「PR ごとの最後の確認」が通る。** `check:conj-ui -- --webkit` も手元で1回通す
- [ ] **Step 5: HANDOFF を書いて Commit** `feat(conj): 記録から苦手を10問練習できるようにする`

---

## 公開の前に依頼者が確かめること

- iPhone と iPad の実機で、4つのモードを10問ずつ。文字入力、結果画面、戻る動き
- マルとチェックの太さ。変えるときは画像2枚の差し替えだけで済む
- 今の記録が入った端末で更新し、レベルが下がらないこと
