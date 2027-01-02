// The operator's page: counts only, no name, token or address. Everything is drawn here, so it needs no script:
// each app is a section picked by the address's hash, and each bar is a radio button that opens the day's bubble.
const DAY = 86_400_000;
export const DAYS = 28;
/** The app's statistics are kept for a year. */
export const aYearAgo = (now) => new Date(now + 9 * 3_600_000 - 365 * DAY).toISOString().slice(0, 10);
/** The last 28 dates in Japan, oldest first. */
export const lastDays = (now) => Array.from({ length: DAYS }, (_, i) => new Date(now + 9 * 3_600_000 - (DAYS - 1 - i) * DAY).toISOString().slice(0, 10));
const short = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
const weekday = (date) => '日月火水木金土'[new Date(date + 'T00:00:00Z').getUTCDay()];
const number = (value) => Number(value).toLocaleString('ja-JP');
const tile = (label, value, unit, note = '') => `<div class="tile"><span>${label}</span><b>${value}<small>${unit}</small></b><em>${note}</em></div>`;

/** One chart a measure. A measure is [title, unit, date → count, whether its days may be added up]; a bubble shows all of them for its day. */
function charts(id, days, measures) {
  const rows = measures.map(([, , valueOf]) => days.map((date) => valueOf(date) ?? 0));
  const bubble = (i, own) => `<span class="tip" aria-hidden="true"><strong>${short(days[i])}（${weekday(days[i])}）</strong>${measures.map(([title, unit], m) =>
    `<span${m === own ? ' class="own"' : ''}>${title}<b>${number(rows[m][i])}${unit}</b></span>`).join('')}</span>`;
  return `<div class="charts">${measures.map(([title, unit, , adds], m) => {
    const values = rows[m];
    const top = Math.max(...values);
    const head = `<figcaption>${title}${adds ? `<b>${number(values.reduce((sum, value) => sum + value, 0))}<small>${unit}</small></b>` : ''}</figcaption>`;
    if (!top) return `<figure>${head}<p class="note">まだありません</p></figure>`;
    return `<figure>${head}<div class="top">${number(top)}</div><div class="plot" role="radiogroup" aria-label="${title}">${values.map((value, i) =>
      `<label${i < days.length / 2 ? '' : ' class="late"'}><input type="radio" name="${id}-${m}" aria-label="${short(days[i])}　${number(value)}${unit}"><u style="height:${Math.round(value / top * 1000) / 10}%"></u>${bubble(i, m)}</label>`).join('')}</div>
<div class="axis"><span>${short(days[0])}</span><span>${short(days[days.length / 2])}</span><span>${short(days.at(-1))}</span></div></figure>`;
  }).join('')}</div>`;
}
const table = (days, measures) => `<details><summary>日ごとの数を表で見る</summary><div class="scroll"><table><tr><th>日付</th>${measures.map(([title]) => `<th>${title}</th>`).join('')}</tr>${
  [...days].reverse().map((date) => `<tr><th>${short(date)}</th>${measures.map(([, , valueOf]) => `<td>${number(valueOf(date) ?? 0)}</td>`).join('')}</tr>`).join('')}</table></div></details>`;

/** `app` is the app's statistics, null without a key, or 'failed'. */
export function adminPage({ status, battle, app, now }) {
  const days = lastDays(now);
  const of = (kind) => (date) => battle.days[date]?.[kind];
  const today = battle.days[days.at(-1)] ?? {};
  const modes = { open: '受付中', drain: '締切中', emergency: '停止中' };
  const time = new Date(now).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const year = app && app !== 'failed' ? Object.values(app.days) : [];
  const total = (kind) => number(year.reduce((sum, day) => sum + day[kind], 0));
  const matches = [['参加者', '台', of('people')], ['CPU との対戦', '回', of('cpu'), true], ['ランダム対戦', '回', of('random'), true]];
  const use = (valueOf) => [['使った端末', '台', valueOf('devices')], ['開いた回数', '回', valueOf('views'), true], ['解いた問題', '問', valueOf('answers'), true]];
  const appUse = use((kind) => (date) => app.days[date]?.[kind]);
  const appPart = app === null ? '<p class="note">鍵を登録すると、ここにアプリ全体の利用数が出ます。</p>'
    : app === 'failed' ? '<p class="note" role="alert">利用数を読み込めませんでした。少し待ってから開き直してください。</p>'
      : `<div class="tiles">${tile('使った端末', number(app.devices), '台')}${tile('開いた回数', total('views'), '回')}${tile('解いた問題', total('answers'), '問')}</div>
<p class="note">これまでの合計（最長1年）です。下のグラフは直近28日です。</p>
${charts('app', days, appUse)}
<p class="note">その日の数は、端末が次にアプリを開いたときに届きます。最近の日は、あとから増えます。</p>
${table(days, appUse)}`;
  // The sister apps count on the spot (/v1/visit); the prefix is that of VISIT_APPS, and the last item holds what VISIT_EVENTS adds.
  const sisters = [['vintage-kana', '変体仮名メーカー', 'kana', [['変換した数', '回', of('kanaConversions'), true], ['画像の保存', '回', of('kanaImages'), true]]], ['conj', '古典文法活用ノート', 'conj', []]];
  const sister = ([id, title, prefix, more]) => {
    const measures = [...use((kind) => of(prefix + kind[0].toUpperCase() + kind.slice(1))), ...more];
    return `<section id="${id}"><h2>${title}</h2><div class="tiles">${measures.map(([label, unit, valueOf]) => tile(`今日${label}`, number(valueOf(days.at(-1)) ?? 0), unit)).join('')}</div>
${charts(id, days, measures)}
<p class="note">開いたときにすぐ数えます。グラフは直近28日です。</p>
${table(days, measures)}</section>`;
  };
  const tabs = [['hyakunin', '百人一首'], ['vintage-kana', '変体仮名'], ['conj', '活用ノート']];
  const shown = tabs.map(([id]) => `main:has(#${id}:target) nav a[href="#${id}"]`).join(',');
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>古典アプリ 管理画面</title><style>
*{box-sizing:border-box}body{margin:0;padding:1.25rem 1rem 3rem;background:#fbf7ef;color:#211815;font:1rem/1.6 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif}main{max-width:56rem;margin:auto}
header{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.25rem 1rem}h1{margin:0;font-size:1.3rem}h2{margin:1.6rem 0 .6rem;font-size:1.05rem;color:#9b3a4c}.time,.note,em,.top,.axis,figcaption,.tile span{color:#5d534c;font-size:.85rem}
nav{display:grid;grid-template-columns:repeat(3,1fr);gap:.25rem;margin-top:.9rem;padding:.25rem;border-radius:.75rem;background:#efe6d8}nav a{display:grid;place-items:center;min-height:2.75rem;border-radius:.55rem;color:#5d534c;text-decoration:none;white-space:nowrap}
main:not(:has(section:target)) nav a:first-child,${shown}{background:#fffdf8;color:#9b3a4c;font-weight:700;box-shadow:0 1px 3px #0002}
section{display:none;scroll-margin-top:100vh}section:target,main:not(:has(section:target)) #hyakunin{display:block}
.tiles,.charts{display:grid;gap:.75rem;grid-template-columns:repeat(3,minmax(0,1fr))}.charts{margin-top:.75rem;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr))}
.tile,figure{margin:0;padding:.8rem;border:1px solid #d9d0c2;border-radius:.75rem;background:#fffdf8}.tile span,.tile b,.tile em{display:block}.tile{padding:.7rem .6rem}.tile span,.tile b,.tile em{white-space:nowrap}.tile span{font-size:clamp(.7rem,3.1vw,.85rem)}.tile b{font-size:clamp(1.2rem,6.4vw,1.9rem);line-height:1.4}.tile em{font-size:.75rem}small{margin-inline-start:.15rem;font-size:.85rem;font-weight:400}em{font-style:normal}.tile em:empty{display:none}
figcaption{display:flex;justify-content:space-between;align-items:center;min-height:2.3rem}figcaption b{color:#211815;font-size:1.2rem}.top{font-size:.75rem;line-height:1.3}
.plot{display:flex;height:9rem;border-top:1px solid #ece3d5;border-bottom:1px solid #b9ada0}.plot label{position:relative;flex:1;display:flex;align-items:flex-end;padding:0 1px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.plot input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}.plot u{display:block;width:100%;border-radius:3px 3px 0 0;background:#b9677a}
.plot label::before{content:"";position:absolute;inset:0 auto 0 50%;border-left:2px dotted #5d534c;transform:translateX(-50%);visibility:hidden}
.tip{position:absolute;z-index:2;top:.25rem;left:calc(50% + .6rem);display:grid;gap:.1rem;width:max-content;padding:.45rem .7rem;border-radius:.6rem;background:#332723;color:#fff;font-size:.8rem;line-height:1.45;visibility:hidden;pointer-events:none}
.tip::before{content:"";position:absolute;top:.75rem;left:-.35rem;border:.35rem solid transparent;border-left:0;border-right-color:#332723}.late .tip{left:auto;right:calc(50% + .6rem)}.late .tip::before{left:auto;right:-.35rem;border:.35rem solid transparent;border-right:0;border-left-color:#332723}
.tip span{display:flex;justify-content:space-between;gap:1rem;color:#dccfc6}.tip b{font-weight:400}.tip .own,.tip .own b{color:#fff;font-weight:700}
.plot label:has(:checked)::before,.plot label:has(:checked) .tip{visibility:visible}.plot label:has(:checked) u{background:#842a3c}.plot label:has(:focus-visible){outline:2px solid #842a3c;outline-offset:1px}
@media(hover:hover){.plot:has(label:hover) label:not(:hover)::before,.plot:has(label:hover) label:not(:hover) .tip{visibility:hidden}.plot label:hover::before,.plot label:hover .tip{visibility:visible}.plot label:hover u{background:#842a3c}}
.axis{display:flex;justify-content:space-between}details{margin-top:1rem}summary{cursor:pointer;padding:.6rem 0}.scroll{overflow-x:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.9rem}th,td{padding:.3rem .8rem;border-bottom:1px solid #d9d0c2;text-align:right;white-space:nowrap}
</style></head><body><main><header><h1>管理画面</h1><span class="time">${time} 時点</span></header>
<nav aria-label="アプリ">${tabs.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}</nav>
<p class="note">グラフの棒をタップすると、その日の数が出ます。「台」は端末やブラウザの数で、実際の人数とは一致しません。</p>
<section id="hyakunin"><h2>アプリ全体の利用</h2>${appPart}
<h2>ランキングの参加者</h2><div class="tiles">${tile('今週', number(battle.week), '台', battle.week < battle.needed ? `あと${battle.needed - battle.week}台で開始` : '公開中')}${tile('先週', number(battle.lastWeek), '台')}${tile('今日', number(today.people ?? 0), '台')}</div>
<h2>かるた対戦</h2><div class="tiles">${tile('対戦の受付', modes[status.mode] ?? status.mode, '')}${tile('今の部屋', number(status.activeRooms), '室', `上限${status.limits.rooms}室`)}${tile('今日の部屋', number(status.roomsToday), '室', `上限${status.limits.dailyRooms}室`)}</div>
${charts('battle', days, matches)}
<p class="note">グラフは、ランキングに参加している端末の対戦だけを数えます。今日の部屋の数は、朝9時に0へ戻ります。</p>
${table(days, matches)}</section>
${sisters.map(sister).join('\n')}
</main></body></html>`;
}
