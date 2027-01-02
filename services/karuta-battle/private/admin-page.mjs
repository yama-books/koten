// The operator's page: counts only, no name, token or address. Everything is drawn here, so it needs no script.
const DAY = 86_400_000;
export const DAYS = 28;
/** The last 28 dates in Japan, oldest first. */
/** The app's statistics are kept for a year. */
export const aYearAgo = (now) => new Date(now + 9 * 3_600_000 - 365 * DAY).toISOString().slice(0, 10);
export const lastDays = (now) => Array.from({ length: DAYS }, (_, i) => new Date(now + 9 * 3_600_000 - (DAYS - 1 - i) * DAY).toISOString().slice(0, 10));
const short = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
const number = (value) => Number(value).toLocaleString('ja-JP');

function chart(title, unit, days, valueOf) {
  const values = days.map((date) => valueOf(date) ?? 0);
  const top = Math.max(...values);
  return `<figure><figcaption>${title}<b>${number(values.reduce((sum, value) => sum + value, 0))}<small>${unit}</small></b></figcaption>
${top ? '' : '<p class="note">まだありません</p></figure>'}${top ? `<div class="plot"><span class="top">${number(top)}</span>${values.map((value, i) =>
    `<i title="${short(days[i])}　${number(value)}${unit}"><u style="height:${Math.round(value / top * 1000) / 10}%"></u></i>`).join('')}</div>
<div class="axis"><span>${short(days[0])}</span><span>${short(days.at(-1))}</span></div></figure>` : ''}`;
}
const tile = (label, value, unit, note = '') => `<div class="tile"><span>${label}</span><b>${value}<small>${unit}</small></b><em>${note}</em></div>`;

/** `app` is the app's statistics, null without a key, or 'failed'. */
export function adminPage({ status, battle, app, now }) {
  const days = lastDays(now);
  const of = (kind) => (date) => battle.days[date]?.[kind];
  const today = battle.days[days.at(-1)] ?? {};
  const modes = { open: '受付中', drain: '締切中', emergency: '停止中' };
  const time = new Date(now).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const year = app && app !== 'failed' ? Object.values(app.days) : [];
  const total = (kind) => number(year.reduce((sum, day) => sum + day[kind], 0));
  const appPart = app === null ? '<p class="note">鍵を登録すると、ここにアプリ全体の利用数が出ます。</p>'
    : app === 'failed' ? '<p class="note" role="alert">利用数を読み込めませんでした。少し待ってから開き直してください。</p>'
      : `<div class="tiles">${tile('使った端末', number(app.devices), '台')}${tile('開いた回数', total('views'), '回')}${tile('解いた問題', total('answers'), '問')}</div>
<p class="note">これまでの合計（最長1年）です。下のグラフは直近28日です。</p>
<div class="charts">${chart('開いた回数', '回', days, (date) => app.days[date]?.views)}${chart('解いた問題', '問', days, (date) => app.days[date]?.answers)}</div>
<p class="note">その日の数は、端末が次にアプリを開いたときに届きます。最近の日は、あとから増えます。</p>`;
  const cells = (date) => [battle.days[date]?.people, battle.days[date]?.cpu, battle.days[date]?.random,
    battle.days[date]?.kanaDevices, battle.days[date]?.kanaViews, battle.days[date]?.kanaAnswers,
    ...(app && app !== 'failed' ? [app.days[date]?.devices, app.days[date]?.views, app.days[date]?.answers] : [])];
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>百人一首 管理画面</title><style>
*{box-sizing:border-box}body{margin:0;padding:1.25rem 1rem 3rem;background:#fbf7ef;color:#211815;font:1rem/1.6 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif}main{max-width:56rem;margin:auto}
header{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.25rem 1rem}h1{margin:0;font-size:1.3rem}h2{margin:2rem 0 .6rem;font-size:1.05rem;color:#9b3a4c}.time,.note,em,.axis,figcaption,.tile span{color:#5d534c;font-size:.85rem}
.tiles,.charts{display:grid;gap:.75rem;grid-template-columns:repeat(3,minmax(0,1fr))}.charts{margin-top:.75rem;grid-template-columns:repeat(auto-fit,minmax(16rem,1fr))}
.tile,figure{margin:0;padding:.8rem 1rem;border:1px solid #d9d0c2;border-radius:.75rem;background:#fffdf8}.tile span,.tile b,.tile em{display:block}.tile{padding:.7rem .6rem}.tile span,.tile b,.tile em{white-space:nowrap}.tile b{font-size:clamp(1.2rem,6.4vw,1.9rem);line-height:1.4}.tile em{font-size:.75rem}small{margin-inline-start:.15rem;font-size:.85rem;font-weight:400}em{font-style:normal;min-height:1.35rem}
figcaption{display:flex;justify-content:space-between;align-items:baseline}figcaption b{color:#211815;font-size:1.2rem}.plot{position:relative;display:flex;gap:2px;height:6.5rem;margin-top:.4rem;padding-top:1.1rem;border-bottom:1px solid #b9ada0}.top{position:absolute;top:0;left:0;color:#5d534c;font-size:.75rem;line-height:1}
.plot i{flex:1;display:flex;align-items:flex-end;height:100%}.plot i:hover{background:#f3e9dd}.plot u{display:block;width:100%;border-radius:3px 3px 0 0;background:#9b3a4c}.axis{display:flex;justify-content:space-between}
details{margin-top:2rem}summary{cursor:pointer;padding:.6rem 0}.scroll{overflow-x:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.9rem}th,td{padding:.3rem .8rem;border-bottom:1px solid #d9d0c2;text-align:right;white-space:nowrap}
</style></head><body><main><header><h1>百人一首 管理画面</h1><span class="time">${time} 時点</span></header>
<h2>ランキングの参加者</h2><div class="tiles">${tile('今週', number(battle.week), '台', battle.week < battle.needed ? `あと${battle.needed - battle.week}台で開始` : '公開中')}${tile('先週', number(battle.lastWeek), '台')}${tile('今日', number(today.people ?? 0), '台')}</div>
<h2>かるた対戦</h2><div class="tiles">${tile('対戦の受付', modes[status.mode] ?? status.mode, '')}${tile('今の部屋', number(status.activeRooms), '室', `上限${status.limits.rooms}室`)}${tile('今日の部屋', number(status.roomsToday), '室', `上限${status.limits.dailyRooms}室`)}</div>
<div class="charts">${chart('参加者', '台', days, of('people')).replace(/<b>.*?<\/b>/, '')}${chart('CPU との対戦', '回', days, of('cpu'))}${chart('ランダム対戦', '回', days, of('random'))}</div>
<p class="note">グラフは、ランキングに参加している端末の対戦だけを数えます。今日の部屋の数は、朝9時に0へ戻ります。</p>
<h2>アプリ全体の利用</h2>${appPart}
<p class="note">「台」は端末やブラウザの数です。実際の人数とは一致しません。</p>
<h2>変体仮名メーカー</h2><div class="tiles">${tile('今日使った端末', number(today.kanaDevices ?? 0), '台')}${tile('今日開いた回数', number(today.kanaViews ?? 0), '回')}${tile('今日解いた問題', number(today.kanaAnswers ?? 0), '問')}</div>
<div class="charts">${chart('使った端末', '台', days, of('kanaDevices')).replace(/<b>.*?<\/b>/, '')}${chart('開いた回数', '回', days, of('kanaViews'))}${chart('解いた問題', '問', days, of('kanaAnswers'))}</div>
<p class="note">開いたときにすぐ数えます。</p>
<details><summary>日ごとの数を表で見る</summary><div class="scroll"><table><tr>${['日付', '参加者', 'CPU 戦', 'ランダム対戦', '変体仮名の端末', '変体仮名を開いた回数', '変体仮名で解いた問題', ...(app && app !== 'failed' ? ['使った端末', '開いた回数', '解いた問題'] : [])].map((label) => `<th>${label}</th>`).join('')}</tr>${[...days].reverse().map((date) => `<tr><th>${short(date)}</th>${cells(date).map((value) => `<td>${number(value ?? 0)}</td>`).join('')}</tr>`).join('')}</table></div></details>
</main></body></html>`;
}
