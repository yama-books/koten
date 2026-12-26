# 歴史的仮名遣い確認ツール 同期の引き継ぎ（Firebase 担当向け）

2026-12-26 時点。Firebase に関わる変更は**何もしていない**。Firestore の規則、接続先、合言葉の画面、ポイントの合算を、この文書から引き継ぐ。

## 1. できていること

| 内容 | 場所 |
|---|---|
| 端末内の保存（IndexedDB `koten-kana`、開けないときは一時保存） | `packages/kanazukai/src/storage/records.ts` |
| 同期へ渡すアダプター `createSyncAdapter(store, onMerged)` | `packages/kanazukai/src/storage/sync-adapter.ts` |
| 届いた記録の検査 `isKanaEvent` | `packages/kanazukai/src/domain/event-check.ts` |
| 2台の記録が `syncApp` を通してそろう試験（通信はにせもの） | `tests/unit/kanazukai/records.test.ts` |
| 端末内のポイント（`computePoints(events)` をそのまま使用） | `packages/kanazukai/src/ui/App.tsx` |

アダプターは `packages/shared/src/sync/app-engine.ts` の `AppAdapter` と同じ形である。

- `read()` は解答を `{ id: eventId, type: 'answer', value: Event }` の配列で返す。
- `merge(records, active)` は、手元に無い `eventId` だけを足す。1件でも形が合わなければ、全体を書かずに例外を投げる。`active()` が偽になったときも書かない。
- 解答は後から書き換わらない。衝突の解決は要らない。
- 習熟度、ポイント、規則到達度は解答から計算し直すため、送らない。問題の報告（自由記述）も送らない。

## 2. 引き継ぐ作業

1. **アプリ名を足す。** `kanazukai` を推奨する（`Event.product` と同じ名前）。少なくとも次の4か所に一覧がある。
   - `packages/shared/src/sync/app-engine.ts` の `AppId`
   - `packages/shared/src/sync/portable-invite.ts` の `KotenApp` と `RX`
   - `packages/shared/src/sync/points-state.ts` の `POINTS_APPS` と、`points-view.ts`・`points-projection.ts` のうちアプリ数3を前提にした箇所
   - `firebase/firestore.rules` の `appId in ['vintage-kana', 'conj']`
2. **規則の試験を足す。** `tests/rules/app-sync.test.mjs` に、`kanazukai` の作成・読み取り・上限と、ほかのグループからの拒否を加える。
3. **接続の画面を足す。** 静的アプリ用の `static-sync.js` は、そのままでは使えない（こちらは Preact と Vite）。画面の置き場は `ui/screens/Records.tsx`（「記録」）を想定している。
4. **ポイントの合算を足す。** 他のアプリの合計に入れるかは表示の問題なので、依頼者に画面を見せて決める。

## 3. 注意

- **本番の規則を先に配備し、そのあとでアプリを公開する。** 逆にすると、同期が拒否される。
- **初期化のあとに同期すると、消した記録が戻る。** クラウドの記録は作成だけができ、削除できないためである。`conj` と同じ性質で、接続の画面で先に知らせる必要がある。今の「記録を消す」の文は端末内だけを前提にしているので、接続を入れるときに直す。
- **共有の保存処理は、百人一首の同期用の送信待ち（`sync-outbox`）にも書く。** 本アプリでは使わないので、起動時に空にしている（`openRecordStore`）。百人一首用の同期処理をこの保存領域につながない。
- `eventId` は「日付-連番-乱数」で、時刻を含まない（憲章 第8条）。
- 1回の練習で増える記録は、ふつう10〜20件である。
- 日付が端末ごとにずれても、記録は失われない。習熟度の計算順だけが `localDate` と `eventId` の順で決まる。
- 合言葉、鍵、接続先の値を、公開リポジトリの文書や試験に書かない。

## 4. 確かめ方

```text
node --experimental-strip-types --test tests/unit/kanazukai/records.test.ts
npx vitest run tests/screen/kanazukai
npm run test:app-sync
npm run test:rules
```

このうち `test:rules` は Firestore のエミュレーターを使う。本ツールの作業では実行していない。
