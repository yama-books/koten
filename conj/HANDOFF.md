# HANDOFF: 古典活用表ドリル `conj`

更新: 2026-10-05

## 1. 目的

古典文法の活用を、活用表暗記だけでなく実際の古典本文の用例と結びつけて学習できるアプリを作る。

重要原則は次の二層構造。

1. **活用表ドリル**: 一次資料に載る正規の活用セルをすべて学習する。
2. **実例ドリル**: 実在が確認できた歴史的用例だけを出題する。

実例が確認できないセルを、人工例で水増ししない。

## 2. 学校文法の正本

最優先の一次資料は『新しい古典文法 四訂新版』付録。

CHJ / UniDicのラベルは候補発見・コーパス検索に用いるが、学校文法表示をそのまま決定しない。

### 今回一次資料で確定した重要事項

- `たし` 補助活用連体形: `たかる`
- `たし` に補助活用命令形 `たかれ` は置かない
- ナリ活用: なら / なり・に / なり / なる / なれ / なれ
- タリ活用: たら / たり・と / たり / たる / たれ / たれ

## 3. Google Drive

作業フォルダ:
- 名称: `活用表アプリ`
- Folder ID: `14yu_3H1MeHkc9rQbwl6_HGhoL_mqHqbU`

主要資料:
- `活用表アプリ_コーパス収集・監査ログ`
  - File ID: `1wQOPXy0Ia245QenqyuIEbHkLKkTsh3qpk9FEpZk9TXs`
- 旧HANDOFF:
  - `HANDOFF_活用表アプリ_コーパス増補_2026-09-18`
  - File ID: `1lE0wLOatT_9cDJavkcAFUlK35Duf1_53Dxz_cALDFD8`
- 動詞360例 公開前注記分類済:
  - File ID: `1gbQjqqBuutZTYoU1kPudwtZ0KPRrXBtp`
- 動詞360＋形容詞140、500例マイルストーン:
  - File ID: `1_wXHHe4j-yPxuENmS-leMsnudsWXcVzT`
- 助動詞5種180例 一次採用候補:
  - File ID: `1ELVAclhwDd08bUY6VzOUgcD0TTM9gPrz`
- 助動詞5種180例 学校文法セル監査AI案:
  - File ID: `1pL6VsYgzdQfyI-kgrOQZlO3ZJpXHVTXB`
- 形容動詞最新検索:
  - Folder ID: `1t5HuAv8eLxXEF4J5AlS-MS1RzDK3FoKT`
  - ナリ活用CSV: `10DBk_65n-63AyRfeiPVAohhRQvpqNtz6`
  - タリ活用CSV: `1-uJawlrPIY5XYnxzOQV_QoZMXc-Nl7Hf`
- 形容動詞120例 公開前本文・anchor監査:
  - File ID: `1b-LU-wVx-hKinWEuMDlUqphAzfObYyw7xfKg8Ab4Ov8`
  - 120 / 120で raw CSV 再照合・target検出・anchor一意化を通過

## 4. 既存データ

### 動詞

六活用形各60例、計360例。
公開前整理後:
- 公開可 329
- 公開可（教材注記あり）31
- 公開ブロッカー 0

### 形容詞

140例。
動詞360と合わせて500例。

### 助動詞第一陣

対象:
- ず
- べし
- まじ
- まほし
- たし

一次採用候補180例。

target / anchor最終確認:
- anchor必須: 8例
- 8例すべて、anchor内にtargetが1回だけ存在
- 原文targetと正規化キーの表記差: 32例
- 32例すべて、原文targetが本文中に存在
- target / anchor起因の公開ブロッカー: 0

代表的な正規化と原文表示の分離:
- `ざり -> さり`: 9
- `べかり -> へかり`: 7
- `ず -> ズ`: 5
- `ざる -> さる`: 4
- `べかる -> へかる`: 2
- その他: `ず -> す`, `ざり -> ゝり`, `まじき -> ましき`, `まじかり -> ましかり`, `ま欲く -> マ欲ク`

**解析用キーと画面表示用targetを分離すること。**

## 5. 助動詞の希少セル

### べし
- `べかる`: 一次資料上の正規セル
- CHJ 6例
- 『蜻蛉日記』『金葉和歌集』『保元物語』『平治物語』
- 実例ドリル出題可

### まじ
- `まじかる`: 一次資料上の正規セル
- 既存CHJ検索では表面形0
- 外部資料では `まじかる + なり` が音便・表記上 `まじかなる` となる用例を確認
- 実例採用時は音便・本文異同の注記を残す

### まほし
- `まほしかる`: 一次資料上の正規セル
- CHJ 3例、すべて『徒然草』
- 実例ドリル出題可

### たし
CHJ全体検索では1,277件。古典側（奈良〜江戸）233件。

重要セル:
- `たから`: 古典側8例
- `たかり`: 2例
- 終止形: 古典側58例（表記異形を含む）
- `たかる`: CHJ全1,277件で0
- 外部調査でも確実な歴史的実例は未取得

方針:
- `たかる` は活用表ドリルで学習
- 実例ドリルでは出題しない
- 状態は「一次資料上の正規セル / 実例未確認」
- 実例探索は低優先の継続調査へ移行

## 6. 形容動詞の最新分析

検索対象は平安仮名文学・鎌倉説話随筆・鎌倉軍記の主要作品。

### ナリ活用

raw: 4,644件

表面形:
- `に`: 3,312
- `なる`: 819
- `なり`: 283（このほか文境界表記 `|(なり)#...` が3件）
- `なら`: 153
- `なれ`: 59
- `也`: 9
- その他音便・異形: 少数

時代:
- 平安 2,362
- 鎌倉 2,282

`なれ` 59例の内訳:
- `なれば`: 26
- `なれど`: 9
- `なれども`: 5
- 文末 `なれ。`: 18。全例で前に係助詞 `こそ` を確認し、係り結びの已然形
- `なれかし`: 1。命令形候補

したがって、今回の `なれ` 群は已然形58、命令形候補1まで切り分けられる。

### タリ活用

raw: 46件

表面形:
- `と`: 22
- `たる`: 16
- `たり`: 8
- `たら`: 0
- `たれ`: 0

時代:
- 平安 1
- 鎌倉 45

作品:
- 平家物語 28
- 十訓抄 9
- 保元物語 5
- 平治物語 2
- 枕草子 1
- 宇治拾遺物語 1

今回の対象ではタリ活用が極端に少なく、未然形・已然形・命令形の実例は取れていない。
活用表では一次資料どおり学習し、実例ドリルでは無理に均等化しない。

## 7. 形容動詞120例の一次選抜

一次選抜を完了。

- ナリ活用 96
- タリ活用 24
- 平安 58 / 鎌倉 62
- target監査 120 / 120通過

ナリ活用96の配分:
- 未然形「なら」15
- 連用形「に」20
- 連用形「なり」8
- 終止形「なり」16
- 連体形「なる」18
- 已然形「なれ」18
- 命令形「なれ」1

タリ活用24の配分:
- 連用形「と」8
- 連用形「たり」1
- 終止形「たり」7
- 連体形「たる」8
- 未然形「たら」0
- 已然形・命令形「たれ」0

選抜メタデータ:
- `conj/data/adjectival-noun-selection-120.json`

原文本文はGitHubへ複製せず、sample ID・開始位置・作品・原文target等の軽量メタデータだけを保持する。

## 8. 次にやること

1. 現行 `index.html` にはまだ120例を直接流し込まない
   - 現行は「1活用表項目 = 1用例」が密結合
   - 新設した二層データを並列ロードできる互換層を先に作る
2. 形容動詞の表ドリルは次の軽量データを使う
   - `conj/data/adjectival-noun-paradigms.json`
   - `conj/data/adjectival-noun-lemma-pool.json`
3. 実例ドリル候補は `conj/data/adjectival-noun-example-index-120.json` を入口にする
   - 本文・anchorはDriveの公開前監査シートに保持
   - CHJ取得本文をそのままGitHubへ自動複製しない
   - 公開本文は再配布可能な典拠または公開可否を確認したものへ差し替えてから接続する
4. `conj/data/adjectival-noun-integration-audit.json` の全件通過を回帰条件にする
5. タリ活用 `たら / たれ` は必要なら作品・時代を拡張して探索する
6. ナリ活用の特殊形 `な／なん／なっ` 6件は音便・縮約研究候補として別管理する
7. 助動詞180例を一次資料確認済みの正本候補へ更新する

## 9. 禁止・注意

- CHJ生コーパス全量をGitHubへ公開しない
- CHJラベルを学校文法の正本として扱わない
- 実例未確認セルに人工例を入れて「実例」としない
- 原文の表記を正規化キーで上書きしない
- `target` と `anchor` の役割を混同しない

---

## 10. 継続セッション更新（2026-09-19）

直前の「`なり`分類未完／120例選抜前」という終了時追記は、コミット順と現行データに照らすと古い状態を後から追記したものだったため、ここで訂正する。

### 実際の現行状態

- `なり` の連用形／終止形分類は完了
  - 連用形 `なり`: 56
  - 終止形 `なり`: 237
  - `也` 9件は連用2・終止7
- 形容動詞120例の一次選抜・target監査は完了
- Driveのraw CSVを再取得して120例を再照合
  - raw行未検出: 0
  - originalTarget未検出: 0
  - anchor一意化失敗: 0
- Driveに公開前本文・anchor監査シートを作成
  - File ID: `1b-LU-wVx-hKinWEuMDlUqphAzfObYyw7xfKg8Ab4Ov8`
  - 保存先: `活用表アプリ`
- GitHubに二層データを追加
  - `data/adjectival-noun-paradigms.json`
  - `data/adjectival-noun-example-index-120.json`
  - `data/adjectival-noun-lemma-pool.json`
  - `data/adjectival-noun-integration-audit.json`
- 統合監査
  - 120 / 120が正規の活用セルへ対応
  - 実例禁止セル参照: 0
  - target監査通過: 120 / 120
- 表ドリル用語幹プール
  - 計117語幹
  - ナリ94 / タリ23

### 現行アプリの棚卸し

`conj/index.html` の埋め込み `items` は129項目。
- 動詞 89
- 形容詞 11
- 形容動詞 1
- 助動詞 28

現在は各項目に `target` と `example` が直結している。このため120例をそのまま `items` に追加せず、活用表データと実例データを分離した互換層を先に実装する。


---

## 11. ホーム画面アイコン・表示名（2026-09-24）

ホーム画面アイコン対応は **main 反映・GitHub Pages 公開反映まで完了**。公開URLでの反映は依頼者が確認済み。

### 現行構成

- `conj/icon.svg`
  - 1024×1024 のSVGコンテナ
  - 採用済みの「ネコチャン＋縦長吹き出し＋縦書き1列『活用練習』」画像を埋め込み
  - 画像実体はSVG内のWebPデータとして保持し、別PNGは置かない構成
- `conj/manifest.webmanifest`
  - `name`: 「古典文法活用ノート」
  - `short_name`: 「活用ノート」
  - `display`: `standalone`
  - icon は `./icon.svg`（`sizes: "any"`）
- `conj/index.html`
  - favicon: `./icon.svg`
  - apple-touch-icon: `./icon.svg`
  - manifest: `./manifest.webmanifest`
  - `theme-color` 設定済み
  - `apple-mobile-web-app-title`: 「活用ノート」

**アイコン画像内の文字は「活用練習」だが、ホーム画面に保存したときのアプリ名は「活用ノート」**。これは現行の確定状態として扱う。

### 関連コミット

- `5152510242bf810c765beecb760a53a4e561cda4` — `feat(conj): add home screen icon`
- `5f686405d048913faf218fc67832614f49dba9ba` — `fix(conj): use approved home screen icon artwork`
- `be777a04ebec2f956a2d650c68c0d15ba1c5a472` — `fix(conj): repair approved icon asset`
- `3fdc62ff0907ef76a0112d22f000b9d0ddaf2438` — タイトル下キャプション削除・タイトルを丸ゴシックへ
- `b371c4debe5f07c7d5a491cdb0f3f8cc2670e729` — ホーム画面保存時の表示名を「活用ノート」へ

このアイコン対応については **追加作業なし**。端末固有の表示不具合が報告された場合のみ再調査する。


---

## 12. ChatGPT 非ローカル再開指示・停止記録（2026-09-24）

### 最重要: 今回はローカル作業ではない

**正本は GitHub `yama-books/koten` の `main`。対象は `conj/`。**

- `C:\\Users\\user\\AI開発\\koten` などのローカルリポジトリは、今回の作業では使用しない。
- GitHub 上の `yama-books/koten` を直接読み、GitHub 上で作業する。
- 「非公開リポジトリなのでローカルから読む」という旧資料の一般指示を、今回の `yama-books/koten` の `conj` 作業へ誤適用しない。
- `conj` 以外は原則変更しない。例外は `conj` 専用テスト `tests/unit/conj-record-screen.test.ts` など、引継ぎで明示された対象のみ。
- 実装は一度に進めず、**残作業を1節ずつ実装 → 検証 → 作業記録 → いったん停止**する。コンテキストが長くなったら、区切りのよい地点で本HANDOFFを更新して次セッションへリレーする。

### 今回の停止状態

このセッションでは、認識修正後に GitHub `yama-books/koten/main` へ接続し、`conj/` の存在と以下を確認した。

- `conj/HANDOFF.md` が現行の引継ぎファイルとして存在する。
- `tests/unit/conj-record-screen.test.ts` を取得できた。
- 同テストには現在、`.review-copy small` の `font-size:8px` や、記録画面の既存CSS値を直接検査するテストが残っている。作業1でCSSを直す際は、テストを削除せず、新しいレイアウト意図・最低文字サイズに合わせて更新する。
- `conj/index.html` は GitHub 上に存在し、確認時の blob SHA は `95381ceef189a491d09a73f15d91f5903b81eea7`、サイズは約 2.9 MB（2,924,151 bytes）。
- このセッションの GitHub connector の通常 `fetch_file` では、巨大な `conj/index.html` の本文が空文字で返った。**これはファイルが空という意味ではない。** 次セッションでは、GitHub の別の取得経路（blob/API等）または部分取得可能な方法を使い、実体を読んでから編集すること。ローカルへ切り替える理由にはしない。
- コード実装・CSS変更・テスト変更・ブランチ作成・PR作成・mainへの実装反映・Pages公開は、このセッションではまだ行っていない。

### 次に着手するのは「作業1」だけ

**作業1: 記録画面の PC 表示崩れを直す。**

対象:
- `conj/index.html`
- `tests/unit/conj-record-screen.test.ts`

確認・修正する主なCSS:
- `.record-overview`
- `.record-grid`
- `.record-stat`
- `.record-breakdown-panel`
- `.record-breakdown`
- `.record-review`
- `.review-copy`
- スマホ用 `@media(max-width:700px)` / `@media(max-width:350px)`

症状:
1. PC幅で「取り組んだ問題／正答数／正答率」の箱が、ドーナツ横の凡例へ重なる。
2. 8〜9px指定が多く、文字が小さすぎる。
3. 「要確認」カードの活用種類名（上二段活用・下二段活用等）が途中改行される。

受入条件:
- PC 1024〜1280px とスマホ 375〜390px の両方で要素が重ならない。
- 本文文字は原則12px以上、補足文字も10px以上を目安にする。
- 活用種類名は1行（`white-space:nowrap` とカード幅を調整）。
- 現在の8px等の値を直に期待するテストは、新しい意図を検査する形へ書き換える。単にテストを削除しない。

### 作業1の完了後

- 必要なテスト／CI相当の確認結果を記録する。
- 変更ファイル、受入条件の結果、未確認点、コミット／PR／公開の状態を本HANDOFFへ追記する。
- **作業2（配色のCSS変数化）へは同じセッションで自動的に進まず、一度停止する。**

### その後の残作業順

1. 作業1: 記録画面のPC表示崩れ修正
2. 作業2: 配色の土台（直書き色をCSS変数へ）
3. 作業3: 配色切替・既定コーヒー化（系統数5/6は人確認事項）
4. 作業4: 設定画面（配色・記録の書き出し／読み込み／消去）
5. 作業4.6: ホーム画面追加案内の「×」改行修正
6. 作業4.7: CHJ引用用例の縦書き「…」と抜粋端の監査
7. 作業5: 全体確認・公開

作業4.5「ホーム画面への追加案内」の基本実装は完了済みなので、再実装しない。


---

## 13. 作業1 完了記録（2026-09-24）

### 実施範囲

今回実施したのは **作業1「記録画面のPC表示崩れ修正」だけ**。作業2「配色の土台（直書き色をCSS変数へ）」以降には着手していない。

実際に変更したファイル:
- `conj/index.html`
- `tests/unit/conj-record-screen.test.ts`
- `conj/HANDOFF.md`（本記録のみ）

### 実装内容

`conj/index.html` の既存v44レイアウトを巻き戻さず、末尾に **v46: record layout readability guard** を追加した。

- PC側は `860px` 以上で `.record-shell` を最大 `900px` まで広げる。
- PC側の `.record-detail-grid` は、内訳側に `minmax(420px,1fr)` を確保する。
- `.record-overview` は「内訳」と「3統計」の領域を明示的に分離し、内訳側は `minmax(220px,1fr)`、統計側は `150px` とした。
- `.record-overview .record-breakdown-panel` の凡例側を `max-content` ではなく `minmax(0,1fr)` に変更し、凡例が統計欄へ侵入しない構造にした。
- `859px` 以下では `.record-detail-grid` を1列にし、中間幅でも窮屈な2列配置を作らない。
- `700px` 以下では内訳と統計の幅を再配分し、凡例側も `minmax(0,1fr)` のまま収める。
- `460px` 以下では「要確認」カードを1列に落とす。375〜390pxはこの分岐に入る。
- `.review-kind-line strong` に `white-space:nowrap` を追加し、「上二段活用」「下二段活用」等を途中改行しない。

### PC表示の受入条件

対象: 1024〜1280px。

**CSS構造上は受入条件を満たすことを確認済み。** `box-sizing:border-box` の現行前提で、1024px以上では900pxのrecord shell内に、内訳側420px以上＋要確認側を確保する。内訳カード内も、ドーナツ・凡例・150pxの統計列を別グリッド領域へ分離したため、旧状態の「凡例が統計箱へ重なる」原因だった `max-content` のはみ出しを除去した。

ただし、今回の非ローカルGitHub connector環境には実ブラウザを任意viewportで起動する経路がなく、**1024 / 1280pxの実ピクセル描画スクリーンショット確認は未実施**。構造・CSS契約の検証までを完了としている。

### スマホ表示の受入条件

対象: 375〜390px。

**CSS構造上は受入条件を満たすことを確認済み。** `max-width:460px` で要確認カードを1列化し、`max-width:700px` では内訳の凡例列を縮小可能な `minmax(0,1fr)` とした。旧v44の後段指定で2列に戻っていた要確認カードを、v46の後段指定で確実に1列へ戻している。

ただしPCと同様、**375 / 390pxの実ブラウザ描画確認は未実施**。

### 最低文字サイズ対応

v46で記録画面の主要表示を次の下限へ上書きした。

- 主要表示: 12px以上
  - 統計ラベル
  - ポイントラベル
  - 内訳ラベル／件数
  - 要確認フィルタ
  - 空状態表示
- 補足表示: 10px以上
  - ドーナツ中央の「問」
  - 誤答率ラベル
  - `review-copy small`
  - 品詞バッジ

旧CSS中の8〜9px指定そのものは過去の版として残るが、**v46が後段で上書きする**。新しいテストは旧値の存在ではなく最終ガードの下限を検査する。

### 活用種類名のnowrap対応

`.review-kind-line strong` に:

- `white-space:nowrap`
- `overflow-wrap:normal`

を設定。スマホではカード自体を1列化して横幅を確保するため、nowrapだけで無理に押し込む構造にはしていない。

### テスト更新内容

`tests/unit/conj-record-screen.test.ts` の旧テスト
`conj: review status stays readable and summary stats use compact rows`
を、
`conj: record screen keeps summary, legend, and review cards readable across widths`
へ置き換えた。

削除ではなく、以下の表示意図を検査するテストへ更新した。

- PC用record shell／detail gridの幅確保
- `record-overview` の内訳・統計の領域分離
- 凡例側が `max-content` で外へ張り出さないこと
- 700px以下でも凡例側が縮小可能であること
- 460px以下で要確認カードが1列になること
- 活用種類名がnowrapであること
- 主要表示が12px以上であること
- 補足表示が10px以上であること
- 「取り組んだ問題」表示自体が残っていること

### 実行した検証と結果

GitHub上の更新後blobに対し、新テストと同じ条件を直接評価した。

結果:
- desktop shell幅ガード: PASS
- desktop detail grid幅ガード: PASS
- overview領域分離: PASS
- breakdown凡例の `minmax(0,1fr)`: PASS
- breakdownの `max-content` 除去: PASS
- 700px以下の凡例縮小ガード: PASS
- 460px以下の要確認1列化: PASS
- 活用種類名nowrap: PASS
- 主要表示の最小font-size: **12px**
- 補足表示の最小font-size: **10px**
- 旧 `font-size:8px` を期待するテスト: **残存なし**

PR作成後にGitHubのチェック状態も確認したが、PR head commitに対する **Actions workflow run 0件 / commit status 0件** だった。このため、GitHub側の自動CIとしての `npm test` は実行されていない。非ローカル作業の制約を守るため、ローカルへ切り替えてのnpm実行は行っていない。

### 未確認事項

- 1024px / 1280px の実ブラウザ描画スクリーンショット
- 375px / 390px の実ブラウザ描画スクリーンショット
- `npm run test:node -- ...` 相当のNode実行（GitHub側にPR CIが起動しなかったため）
- GitHub Pagesの公開URL実体。公開URLを外部Web経路から取得しようとしたが、このセッションではアクセスできず、GitHub connectorにもPages build状態を読むアクションがないため、**Pages反映は未確認**。

次の担当者が実機／ブラウザで見る場合は、上記4幅を優先する。表示不具合がなければ作業1を再実装しない。

### コミット／PR／main／Pages状態

- 実装commit: `2a02739d79a8600a5c4e6b12885057f268bc26d1` — `fix(conj): stabilize record screen layout`
- テストcommit: `fcea4890fc1b2792c9c30d5e33064cad93e7c524` — `test(conj): assert record screen readability`
- PR: **#32** `fix(conj): stabilize record screen layout`
- PR状態: **merged**
- main merge commit: `738dff508846d57e2382865d3b577b7b38188d35`
- main反映: **完了**
- Pages公開反映: **未確認**（公開URL／Pages build状態をこの環境から確認できなかったため）

### 停止位置

**作業1はここで停止。作業2「配色の土台（直書き色をCSS変数へ）」へは進まない。**


---

## 14. 作業2 着手前停止記録（2026-09-24）

### 今回実施したこと

作業2「配色の土台（直書き色をCSS変数へ）」へ着手する前段として、GitHub `yama-books/koten` の `main` を正本に以下を再確認した。

- §12「ChatGPT 非ローカル再開指示・停止記録（2026-09-24）」を再読。
- §13「作業1 完了記録（2026-09-24）」を再読。
- 作業1は完了済みであり、再実装・巻き戻ししないことを確認。
- `conj/index.html` を `main` から部分取得しようとしたが、GitHub connector の通常 `fetch_file` では今回も本文が空文字で返った。
- ただし現行 `conj/index.html` の blob SHA は **`a487ac57c37b8f61f747e3b44f307fe2c574b7d9`** と取得できており、ファイル自体が空ではない。
- 前回記録時の blob SHA `95381ceef189a491d09a73f15d91f5903b81eea7` から更新されているため、次回は必ず現行 `main` の blob/API 等の別取得経路を使う。過去blobを固定利用しない。

### 今回は未実施

ユーザー指示により、ここで停止したため以下は未実施。

- 色指定の棚卸し
- CSSカスタムプロパティ設計
- 直書き色のCSS変数化
- `conj/index.html` の変更
- テスト追加・更新
- 作業2用ブランチ／PR
- 作業2のcommit
- mainへの作業2反映
- Pages公開確認

したがって、**作業2は未着手のまま**である。

### 次回の再開位置

次のセッションでは、まず本節と§12・§13を読む。その後、

1. `conj/index.html` の現行 `main` blob `a487ac57c37b8f61f747e3b44f307fe2c574b7d9` を入口に、`fetch_blob` 等のGitHub側の別取得経路で本文を取得する。
2. 現行CSSの色指定を用途別に棚卸しする。
3. 作業1のv46記録画面ガードを維持したまま、作業2「配色の土台」だけを実装する。
4. 既定配色は変えない。
5. テスト・検証・HANDOFF追記まで完了したら停止する。
6. **作業3「配色切替・既定コーヒー化」へは進まない。**

### 停止位置

**作業2は未着手。次回は現行mainの巨大 `conj/index.html` をGitHub blob/API経路で取得するところから再開する。**


---

## 15. 作業2 進行記録（2026-09-24・着手）

### 状態

**作業2「配色の土台（直書き色をCSS変数へ）」へ着手済み。未着手ではない。**

- 正本: GitHub `yama-books/koten` の `main`
- 作業ブランチ: `work/conj-css-color-foundation-20260924`
- ローカルファイルは使用していない。
- §12〜§14を再読し、作業1のv46記録画面ガードを維持する前提を確認した。
- 現行mainの `conj/index.html` blob `a487ac57c37b8f61f747e3b44f307fe2c574b7d9` を `fetch_blob` 経路で取得できた。
- 色指定の棚卸しを開始した。現行 `:root` には既存の色変数がある一方、CSS本文には `#fff`、状態色、半透明背景・影などの直書き指定が多数残っている。

### 次の作業

1. CSS内の色指定を用途別に全件棚卸しする。
2. 巨大なデザイントークン化は避け、現行用途に必要な最小限の意味変数を追加する。
3. 既定色を変えずに直書き色を対応変数へ置換する。
4. 作業2用テストを追加／更新し、作業1 v46ガードも回帰確認する。
5. 本節を完了記録へ更新し、PR・main反映後に停止する。

**作業3以降には進まない。**


### 作業2 中間チェックポイント（CSS変数化実装済み・テスト前）

- `conj/index.html` のCSS配色土台を実装済み。
- 実装commit: `203437800ec8a0c54bd1bac541c0fc1f9d3552e0` — `refactor(conj): route palette colors through CSS variables`
- `:root` の色変数は既存分を含め **70個**。単なる連番トークンではなく、surface/text、accent/learning state、translucent layer、level/help、record/review、elevation の用途別に整理した。
- `.record-screen` に局所定義されていた `--record-verb / --record-adj / --record-adjv / --record-aux / --record-empty` は、後続テーマ切替から上書きできるよう `:root` へ移した。値は変更していない。
- CSS本文の固体色（hex）は `:root` 外で0件まで置換した。
- 背景・境界・outlineに使うテーマ依存の直書き `rgba(...)` も変数化した。
- `box-shadow` の半透明色、`transparent` は装飾・透明指定として現時点では直書きを残した。これらまで機械的にトークン化することは作業2の目的に不要と判断した。
- 作業1の `v46: record layout readability guard` は変更前後で文字列一致を確認し、変更していない。
- 既定色の値はすべて元の値をCSS変数へ移しただけで、意図的な配色変更は行っていない。

**現在は「実装済み・テスト更新前」。作業2は明確に進行中。**


### 作業2 中間チェックポイント（テスト更新・静的検証完了）

- テストcommit: `297ddc027b3b0a4b9c0d974af60b4597c3292894` — `test(conj): guard semantic palette variables`
- `tests/unit/conj-record-screen.test.ts` に作業2用ガードを追加。既存テストは削除していない。
- 新規ガードは、主要CSS変数の既定値が従来色と一致すること、`:root` 外のCSS本文に固体色hexが残っていないこと、非shadow用途の直書き `rgba(...)` が残っていないこと、主要UIが用途別変数を参照することを検査する。
- GitHub connector上で変更前main blobと変更後branch blobを直接比較して、以下を確認した。
  - `<style>` 外のHTML/JS: **完全一致**
  - 作業1 v46ブロック: **完全一致**
  - `:root` 外の固体色hex: **0件**
  - 背景・境界・outline等の非shadow直書きrgba: **0件**
  - `:root` 色変数: **70個**
  - record分類色5種: 従来値のまま `:root` に存在
  - 460px以下の要確認1列化: 維持
  - 活用種類名nowrap: 維持
  - 主要文字12px以上／補足文字10px以上のv46ガード: 維持

### テスト実行上の注意

この非ローカルconnector環境では任意のNodeコマンドを直接起動する実行器がないため、現時点では `node --test` / npm test のプロセス実行はしていない。代わりに、追加テストと同じ正規表現・不変条件をGitHub上の実blobに対して直接評価し、すべてPASSした。PR作成後にGitHub Actionsの有無も確認する。

**現在は「実装・テスト更新・静的検証済み、PR作成前」。作業3には未着手。**


---

## 16. 作業2 完了記録（2026-09-24）

### 実施範囲

今回実施したのは **作業2「配色の土台（直書き色をCSS変数へ）」だけ**。作業3「配色切替・既定コーヒー化」以降には着手していない。

実際に変更したファイル:
- `conj/index.html`
- `tests/unit/conj-record-screen.test.ts`
- `conj/HANDOFF.md`

### CSS変数の整理方針

既存の `:root` 変数を残しつつ、直書き色を「値」ではなく用途で参照できるように整理した。最終的な `:root` のカスタムプロパティは70個。巨大なテーマ定義を別層に増設したのではなく、現行単一配色を安全に切り替えられる最小の意味層として、次の6群に整理している。

- Core surfaces and text
- Accent and learning states
- Translucent theme layers
- Level/help text
- Record screen and review states
- Decorative elevation

既存変数 `--bg / --card / --ink / --muted / --line / --line-strong / --soft / --soft2 / --good / --bad / --accent / --accent-strong / --accent-soft / --peach-soft / --lavender-soft / --shadow` は値を変えていない。

### 新設・移設した主なCSS変数と移行元

Core / surface:
- `#304b45 -> --heading-ink`
- `#ffffff（accent上の文字） -> --on-accent`
- `#fbfefd -> --surface-faint`
- `#fdfefd -> --card-gradient-end`
- 背景としての `#fff` は既存 `--card:#ffffff` へ統一

Accent / learning state:
- `#50776d -> --tag-ink`
- `#84938f -> --zero-ink`
- `#f4faf8 -> --subrow-bg`
- `#abc9c0 -> --blank-border`
- `#c8ddd7 -> --blank-filled-border`
- `#eef9f5 -> --editable-hover`
- `#e8f7f2 -> --editable-selected`
- `#8fb8ad -> --editor-border`
- `#b8d5cd -> --aux-border`
- `#f3faf8 -> --aux-bg`
- `#506c65 -> --aux-ink`
- `#f1f8f5 -> --table-label-bg`
- `#334d47 -> --table-label-ink`
- `#9fc4b9 -> --control-hover-border`
- `#f2faf7 -> --control-hover-bg`

Translucent theme layer:
- `rgba(210,241,233,.62) -> --page-glow-primary`
- `rgba(226,236,250,.48) -> --page-glow-secondary`
- `rgba(255,255,255,.88) -> --toolbar-bg`
- `rgba(142,211,191,.36) -> --example-mark-bg`
- `rgba(0,0,0,.35) -> --source-backdrop`
- `rgba(111,166,150,.16) -> --focus-ring-soft`
- `rgba(111,166,150,.24) -> --focus-ring`
- `rgba(255,255,255,.82) -> --level-meter-bg`
- `rgba(255,255,255,.72) -> --surface-glass`

Level/help:
- `#82938e -> --level-tick-ink`
- `#657872 -> --level-desc-ink`
- `#667873 -> --level-note-ink`
- `#c9dcd6 -> --level-aux-border`

Record/review:
- 既存の `--record-verb:#935568 / --record-adj:#b77d55 / --record-adjv:#39756f / --record-aux:#3d566b / --record-empty:#e8eef1` は、`.record-screen` の局所定義から `:root` へ移設。値は不変。
- `#e7f1ee -> --record-donut-base`
- `#d2dfe5 -> --record-points-border`
- `#eef3f6 -> --record-points-bg-end`
- `#e0e5e7 -> --record-review-border`
- `#fcfcfb -> --record-review-bg`
- `#fbfcfc -> --record-stat-bg`
- `#f2f5f6 -> --record-empty-bg`
- `#f3d8df -> --review-error-border-base`
- `#906674 -> --review-error-ink-base`
- `#ead9df -> --review-error-border`
- `#f8eff2 -> --review-error-bg`
- `#825d69 -> --review-error-ink`
- `#f5f7f7 -> --review-hover-bg`
- `rgba(220,231,238,.5) -> --record-glow-primary`
- `rgba(222,237,234,.44) -> --record-glow-secondary`
- `rgba(29,45,42,.5) -> --review-backdrop`
- `rgba(92,119,112,.22) -> --review-modal-border`

### あえて変数化しなかった色・理由

「直書き色ゼロ」は機械目標にしていない。次は意図的に残した。

- `box-shadow` 内の半透明 `rgba(...)`: 現在は色相そのものより elevation / 奥行き表現の固定装飾として働いており、今回これを個別トークン化すると変数層だけが肥大化するため残した。
- `transparent`: 色相を持たない透明指定なので変数化しない。
- `<meta name="theme-color" content="#f7fbfa">`: CSSではなくHTMLメタデータ。作業3で実テーマ切替を入れる場合に、必要ならテーマと同期する。
- JS内のrecord色フォールバック（`#935568 / #b77d55 / #39756f / #3d566b / #e8eef1`）: 通常経路では `getComputedStyle(...).getPropertyValue("--record-*")` が必ず先に使われる防御用fallbackで、CSS配色の正本ではない。今回はJSロジックを変更しない範囲を優先した。
- SVG / 埋め込み画像の固定色: 今回は画像資産のテーマ化を対象外とした。

### 現行配色の維持

**維持できている。**

- すべての新規変数には置換前の値をそのまま設定した。
- 変更前main blobと変更後branch blobを比較し、`<style>` 外のHTML/JSが完全一致することを確認した。
- CSSは色参照経路だけを変更しており、HTML構造・JSロジック・寸法・レイアウト値は変更していない。
- 実ブラウザのスクリーンショットによるピクセル比較は未実施。

### 作業1 v46記録画面ガード

**維持済み。**

変更前後の `/* ===== v46: record layout readability guard ===== */` 以降を文字列比較し、完全一致を確認した。

したがって以下も維持:
- PC側の記録画面領域分離
- 460px以下で「要確認」カード1列
- 活用種類名 `white-space:nowrap`
- 主要文字12px以上
- 補足文字10px以上

### テスト更新

`tests/unit/conj-record-screen.test.ts` に
`conj: palette defaults are semantic CSS variables and preserve the current colors`
を追加した。既存テストは削除していない。

追加ガード:
- 主要CSS変数の既定値が従来色と一致
- `:root` 外のCSS本文に固体色hexが残らない
- `:root` 外で残る直書き `rgba(...)` は `box-shadow` 用だけ
- ページ背景・hover/selected・review error・review hover・record背景が意味変数を参照
- 既存v46テストはそのまま残し、回帰検査を継続

### 実行した検証と結果

PR #37 の GitHub Actions CI run #1306 で、以下を含む **verify job 全体がsuccess**。

- `npm run check:eol`: success
- `npm ci`: success
- `npm run typecheck`: success
- `npm run lint`: success
- `npm test`: success
- `npm run data:check`: success
- `npm run build`: success
- Playwright Chromium install: success
- `npm run check:font`: success
- `npm run check:font-assets`: success
- `npm run check:font-weight`: success
- `npm run check:overflow`: success
- `npm run scan:publish`: success

加えてGitHub connector上の実blob監査:
- `:root` 外の固体色hex: 0件
- 背景・境界・outline等の非shadow直書きrgba: 0件
- `<style>` 外のHTML/JS: 変更前mainと完全一致
- v46 block: 変更前mainと完全一致

### commit / PR / main

- 着手記録commit: `f66e1f262aeaca3f0266f43b2b567432941108f4`
- 実装commit: `203437800ec8a0c54bd1bac541c0fc1f9d3552e0`
- 中間記録commit: `926f7b0c5ea7e4471c012103a7d9c1380cf8519b`
- テストcommit: `297ddc027b3b0a4b9c0d974af60b4597c3292894`
- 検証記録commit: `4e9d604336009aeb7b13f16d23cf77223b46232c`
- PR: **#37** `refactor(conj): establish semantic color variable foundation`
- PR状態: **merged**
- main merge commit: `729c24b21d23e47e63b45ca2f43fc4b4757e975b`
- main反映: **完了**

### Pages公開状態

mainへの反映は完了。GitHub connectorにはPages build状態を直接読むアクションがなく、公開URL `https://yama-books.github.io/koten/conj/` もこのセッションの外部Web取得経路ではアクセスできなかったため、**Pages公開実体の反映確認は未確認**。

### 未確認事項

- 公開URL上でのPages反映
- 変更前後の実ブラウザ・スクリーンショットによるピクセル比較

CIの `check:overflow` を含む機械検証は全項目成功している。

### 最終停止位置

**作業2完了。次は作業3: 配色切替・既定コーヒー化。**

ただし配色系統数5/6は人確認事項であり、AIだけで決めない。作業3はこのセッションでは開始しない。


---

## 17. 作業2 補足修正チェックポイント（2026-09-24）

### 追加指示と優先関係

作業2のPR #37がmainへ反映された後、ユーザーから次の追加指示を受けた。

> ドーナツグラフと記録欄の品詞別の色は固定。今回は変更しないこと。

この指示を作業2の最終境界として優先する。§16のうち、`--record-verb / --record-adj / --record-adjv / --record-aux / --record-empty` を `:root` へ移して後続テーマから上書き可能にした、という部分だけは本節で補正する。その他の作業2成果・意味変数化・CI成功記録は維持する。

### main進行の検出と stale branch の扱い

本セッション開始時に作成した `codex/conj-work2-color-tokens-20260924` は、作業中にmainが7コミット進み、同時進行のPR #37が作業2を完了・mergeしていたため **mergeしない**。巻き戻し事故を避けるため、このstale branchの変更は正本へ採用しない。

補正は現行mainから新規に作成した以下のbranchだけで行う。

- `codex/conj-work2-fixed-record-colors-20260924`

### 実装した補正

変更ファイル:
- `conj/index.html`
- `tests/unit/conj-record-screen.test.ts`
- `conj/HANDOFF.md`

`conj/index.html`:
- `:root` から以下を除外した。
  - `--record-verb:#935568`
  - `--record-adj:#b77d55`
  - `--record-adjv:#39756f`
  - `--record-aux:#3d566b`
  - `--record-empty:#e8eef1`
  - `--record-donut-base:#e7f1ee`
- 品詞4色と空状態色は、作業2以前と同じく `v42 .record-screen` の局所固定変数へ戻した。値は一切変更していない。
- ドーナツ基底色は `background:#e7f1ee` の固定指定へ戻した。
- JS側の品詞色・空状態色fallbackも従来値のまま変更していない。
- 記録画面以外の作業2意味変数化は維持した。

### テスト更新

既存の作業2テストを削除せず、境界だけを追加指示へ合わせて更新した。

- 通常テーマ用の色は引き続き `:root` の意味変数であることを検査。
- record品詞色・ドーナツ色が `:root` に存在しないことを検査。
- `v42 .record-screen` に品詞色4種＋空状態色が従来値のまま固定されることを検査。
- ドーナツ基底色 `#e7f1ee` が固定指定であることを検査。
- 上記固定色を除いたCSS本文に固体色hexが残らないことを検査。
- rgba直書きは従来どおりbox-shadow用途だけであることを検査。

### connector上の静的検証

現行mainの作業2完了blobと補正後blobを直接比較し、以下を確認した。

- record色6項目が `:root` から除外: PASS
- 品詞4色＋空状態色が `.record-screen` に従来値で存在: PASS
- ドーナツ基底色 `#e7f1ee` 固定: PASS
- 固定record色を除く `:root` 外の固体色hex: 0件
- 非shadow用途の直書きrgba: 0件
- 作業1 `v46: record layout readability guard`: **補正前mainとバイト単位で完全一致**
- 460px以下の要確認1列化: PASS
- 活用種類名 `white-space:nowrap`: PASS

### 現時点のcommit

- 補正実装: `2eae70a272235acbb7cc5683cb40f63c56721806` — `fix(conj): keep record palette fixed`
- テスト更新: `c09715d7615e2a8a6a8150f40a484885a50be845` — `test(conj): keep record colors outside theme tokens`

PR / GitHub Actions / main / Pages 状態は次のチェックポイントで追記する。

### 停止境界

作業3へは進んでいない。補正PRを検証・main反映し、作業2の最終状態を固定した時点で停止する。

### PR / CI / main / Pages 確定記録

- HANDOFF補足記録commit: `d2166b168fa279ccecb7a6134dbd957929f20583` — `docs(conj): record fixed record-color boundary`
- PR: **#38** `fix(conj): keep record palette fixed`
- GitHub Actions: **CI run #1318 / verify = success**
- CIで成功した主な工程:
  - `npm run check:eol`
  - `npm ci`
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `npm run data:check`
  - `npm run build`
  - Playwright Chromium install
  - `npm run check:font`
  - `npm run check:font-assets`
  - `npm run check:font-weight`
  - `npm run check:overflow`
  - `npm run scan:publish`
- PR状態: **merged**
- main merge commit: `d32a9af8955ab0ce2760bf657ba8b7d54623aa82`
- main反映: **完了**
- Pages公開状態: **未確認**。公開URL `https://yama-books.github.io/koten/conj/` を外部Web経路から確認したが、この環境ではURLへアクセスできなかった。GitHub connectorにもPages build状態を直接取得するアクションはない。

### 作業2 最終停止位置

**作業2完了。次は作業3: 配色切替・既定コーヒー化。**

ただし、ドーナツグラフと記録欄の品詞別カラーは固定色として扱い、後続テーマ切替の対象にしない。配色系統数5/6は引き続き人確認事項であり、AIだけで決めない。**作業3には未着手のまま停止する。**



---

## 18. 作業2 完了状態監査・中間記録（2026-09-24）

今回は新規実装ではなく、現行 `main` 上で作業2がすでに完了しているかを確認する監査セッション。

### ここまでにGitHub実体で確認できたこと

- 正本: `yama-books/koten`
- 基準ブランチ: `main`
- 対象: `conj/`
- ローカルファイルは使用していない。
- コード変更・CSS追加置換・作業3への着手は行っていない。
- `main` と `codex/conj-work2-css-vars-20260924` の比較では、作業ブランチ側の差分は `conj/HANDOFF.md` の記録だけで、未反映の `conj/index.html` 実装は存在しない。
- 現行 `main` の `conj/index.html` blob SHA は `7ccf2172ccdfe49fee9cfa75caad8a736f6c3326`。
- PR #38 merge commit `d32a9af8955ab0ce2760bf657ba8b7d54623aa82` 以降、現行 `main` で進んだ変更は `conj/HANDOFF.md` だけで、`conj/index.html` と `tests/unit/conj-record-screen.test.ts` のblobはPR #38 merge時点から変化していない。

### PR / CI 監査

PR #37:
- `refactor(conj): establish semantic color variable foundation`
- 状態: **merged**
- merge commit: `729c24b21d23e47e63b45ca2f43fc4b4757e975b`
- GitHub Actions CI: **success**

PR #38:
- `fix(conj): keep record palette fixed`
- 状態: **merged**
- merge commit: `d32a9af8955ab0ce2760bf657ba8b7d54623aa82`
- GitHub Actions CI: **success**

したがって、少なくとも **作業2本体のPR #37と固定色補正PR #38はいずれもGitHub上でmerge済みで、両PRのCIも成功している** ことをHANDOFF記録ではなくGitHub実体で再確認した。

### 監査の停止位置

この記録は監査の中間チェックポイントであり、作業2を再実装する根拠ではない。
次は現行 `main` の実体について、CSS変数化・固定色境界・作業1 v46ガード・テスト内容を引き続き監査する。
作業3には進まない。


---

## 19. 作業2 完了状態監査・再開チェックポイント（2026-09-24）

ユーザー指示により、監査を小刻みに区切って進める。

### 再開時点で確定していること

- 完全非ローカル作業。正本は `yama-books/koten`、基準ブランチは `main`、対象は `conj/`。
- 新規実装は行わない。作業3へ進まない。
- 現行 `main` HEAD は `cfe62fb4d4b46b0050be31ff02d4be38c4f98eb4`。
- `conj/index.html` blob SHA は `7ccf2172ccdfe49fee9cfa75caad8a736f6c3326`。
- `tests/unit/conj-record-screen.test.ts` blob SHA は `84c6f610d8d459b21c87b6c5b2ab30971edc45d9`。
- 上記2 blob は前セッション監査時と同一で、監査開始後の実装巻き戻りは検出されていない。
- PR #37 / #38 は merged、両CI success であることは前段監査でGitHub実体確認済み。再調査しない。
- 作業2完了判定までの残監査は、(1) CSS実体、(2) 作業1 v46ガード、(3) テスト最終監査、の3段階。

### 今回の実施範囲

このチェックポイント記録後、**第1段階のCSS実体監査のみ**を行う。
第2段階 v46ガード、第3段階 テスト最終監査には進まない。
コード変更・CSS置換・PR作成は行わない。


### 第1段階完了: CSS実体監査（2026-09-24）

対象: 現行 `main` の `conj/index.html` blob `7ccf2172ccdfe49fee9cfa75caad8a736f6c3326`。
GitHub blob経路で全文を取得して監査した。

結果:
- `:root` の意味CSS変数は64個。
- 記録欄固定色 `--record-verb / --record-adj / --record-adjv / --record-aux / --record-empty` は `:root` に存在しない。
- 上記5色は `.record-screen` に局所固定変数として、最終仕様どおり
  `#935568 / #b77d55 / #39756f / #3d566b / #e8eef1` で存在する。
- ドーナツ基底色は `.record-donut` の `background:#e7f1ee` として固定指定されている。
- `:root` 外のsolid hexは6件だけで、上記固定5色＋ドーナツ基底色の6色と完全一致。固定対象外のsolid hex直書きは0件。
- `:root` 外の直書き `rgb/rgba` は14件。すべて `box-shadow` / `text-shadow` 用で、背景・境界・outline等の非shadow用途は0件。
- ページ背景、カード、本文・補助文字、境界、アクセント、hover/active系、正解・不正解系、記録画面一般UI、review UI、編集セルhover/selectedは意味変数参照を確認。
- ボタン系も個別確認し、`.chip/.ghost/.primary`、active primary、record header button、focus-visible、review filters、review toggle が意味変数を参照している。直書きrgbaはshadow用途のみ。
- 作業2直前のmain（PR #37 mergeの第1親 `3eeed9b67298e85a8fe5db6ce201ab85d0e23713`、旧index blob `a487ac57c37b8f61f747e3b44f307fe2c574b7d9`）とも色集合を照合。旧CSSに存在した色は `#fff` を除き現行の変数値または固定色として保持され、`#fff` は現行 `#ffffff` と同値。現行 `:root` に旧CSSになかった新規色値は0件。
- 作業2直前版と現行版で `<style>` 外のHTML/JSはバイト単位で一致。したがって、作業2の色整理に伴うHTML構造・JSロジックの混入変更は検出されなかった。

**第1段階「CSS実体監査」はPASS。作業2のCSS変数化・既定配色維持・固定色境界に欠落や巻き戻りは検出されなかった。**

この時点で停止。第2段階「作業1 v46ガード最終確認」と第3段階「テスト最終監査」は未実施のまま残す。


### 監査一時停止記録（2026-09-24）

ユーザー指示によりここで一時停止する。

- 直前のチェックポイント記録commit: `30f7681b1de94723e7712a413e2c3fc86f3e0df3`
- 作業2完了判定の残監査3段階のうち、第1段階「`conj/index.html` のCSS実体監査」を開始した。
- GitHub blob `7ccf2172ccdfe49fee9cfa75caad8a736f6c3326` を対象に、`:root` の意味変数、record固定色、ドーナツ固定色、直書きhex/rgba、主要UIの変数参照を一括確認する処理を開始した。
- ただし処理結果の確定前にセッションを区切ったため、**第1段階は未完了として扱う**。途中結果を完了判定に使用しない。
- 第2段階 v46ガード監査、第3段階 テスト最終監査には未着手。
- コード変更、CSS置換、PR作成、作業3への着手は行っていない。

次回は第1段階を、項目をさらに小分けにして再開する。


### 第1段階-① 完了: `:root` と固定色境界（2026-09-24）

GitHub上の現行 `main` の `conj/index.html` をblob経路で監査した。

- 現行blob SHA: `7ccf2172ccdfe49fee9cfa75caad8a736f6c3326`（前回監査値と一致）
- `:root` のCSSカスタムプロパティ: 64個
- 作業2で必要な通常UI用の意味変数群: 欠落なし
- 次の固定色は `:root` に存在しない: `--record-verb / --record-adj / --record-adjv / --record-aux / --record-empty / --record-donut-base`
- `.record-screen` の局所固定色:
  - `--record-verb:#935568`: PASS
  - `--record-adj:#b77d55`: PASS
  - `--record-adjv:#39756f`: PASS
  - `--record-aux:#3d566b`: PASS
  - `--record-empty:#e8eef1`: PASS
- ドーナツ基底色 `#e7f1ee` の固定指定: PASS

結論: **第1段階-①「:root と固定色境界」はPASS。** PR #38で確定した固定色境界の巻き戻りは認められない。

ここで停止する。第1段階-②「直書きhex/rgba監査」には未着手。


### 監査リレー停止記録（2026-09-24・CSS監査①）

ユーザー指示によりここでセッションを停止し、次セッションへリレーする。

#### このセッションで確定している前提

- 完全非ローカル作業。正本は `yama-books/koten`、基準ブランチは `main`、対象は `conj/`。
- 作業2の再実装はしない。作業3へ進まない。
- コード変更・CSS変更・PR作成は行っていない。
- 前回までに、作業2完了判定の残監査を次の3段階に分割した。
  1. `conj/index.html` のCSS実体監査
  2. 作業1 v46ガード最終監査
  3. `tests/unit/conj-record-screen.test.ts` 最終監査
- さらに第1段階を次の3小段階へ分割した。
  - ① `:root` と固定色境界
  - ② 直書きhex / rgba
  - ③ 主要UIの意味変数参照

#### 今回の停止位置

- ユーザー指示により **①だけ** を開始した。
- 対象blobは従来どおり `conj/index.html` の `7ccf2172ccdfe49fee9cfa75caad8a736f6c3326` を使用する方針で開始した。
- ①では次だけを確認する処理を開始した。
  - 通常UI用の意味CSS変数が `:root` に存在するか
  - `--record-verb / --record-adj / --record-adjv / --record-aux / --record-empty` が `:root` に戻っていないか
  - 上記5色が `.record-screen` の局所固定変数として従来値で存在するか
  - ドーナツ基底色 `#e7f1ee` が固定指定のままか
- ただし、**ツール結果が会話へ返却される前にユーザーが停止を指示したため、①のPASS/FAILは未確定として扱う。**
- ①を完了扱いにしない。途中結果を推測・再構成しない。
- ②「直書きhex / rgba」、③「主要UIの意味変数参照」、第2段階v46、第3段階テスト監査には進んでいない。

#### 次セッションの再開位置

まず①だけを再実行して結果を確定し、そこで一度停止する。
①がPASSなら次のセッションで②へ進む。FAILなら修正せず差異だけ報告する。

## 20. 作業2完了監査 完遂・作業3実装（2026-09-24・Claude Code）

Claude Codeへ引き継がれ、クラウド環境で作業を再開した。`main` を再fetchし、HEAD `e99cebe`（PR #39 `fix(conj): preserve fixed donut base color`）が既にマージ済みであることを確認した。①-C（`.record-donut` が後置 `background:var(--record-empty)` で上書きされる問題）はこのPRで既に修正・ガードテスト追加済みであり、追加の修正は不要だった。

### 作業2完了判定・残監査の結論

- ①-A `:root`：PASS（既存確認を再確認のみ）
- ①-B `.record-screen` 局所固定変数：PASS
- ①-C `.record-donut` 固定色：PASS（PR #39で解消済み。`background:#e7f1ee` のみが有効、後置の `var(--record-empty)` 上書きは削除済み）
- ② 直書きhex/rgba：PASS。`:root` 外のsolid hexは6件（記録品詞4色+空状態色+ドーナツ基底色）のみで、想定外の直書きは0件。rgba/rgbは14件で全件 `box-shadow` 用途のみ（`text-shadow` の使用自体なし）。
- ③ 主要UIの意味変数参照：PASS。`.chip/.ghost/.primary`、`.review-filters`、`.review-toggle` 等の主要UIはすべて `var(--...)` 経由。②で全hex/rgbaを網羅したため独立の漏れはなし。
- v46ガード監査：PASS。`v46: record layout readability guard` ブロックとそのテストは変更なく機能。
- テストファイル監査：PASS。31/31（当時）テストが成功、work1/work2のガードテストは削除されていない。

**作業2は正式に完了確定。**

### 作業3「配色切替・既定コーヒー化」実装

ユーザーから「作業3以降もすべて、まとめて継続してください」との指示を受け、実装に着手した。配色系統数（5/6）は過去記録で「人確認事項」と明記されていたため、ユーザーに確認し、**5系統**の回答を得た。

実装内容：

- `:root` の色トークン（Core surfaces/Accent/Translucent layers/Level help text/Record screen neutrals/Decorative elevation の6群、`good`/`bad`/`review-error-*`/`source-backdrop` を除く）を、HSL色相回転（既存パレットの相対的な色相差を保ったまま、基準色相を目標色相へ回転）によって5系統ぶん機械的に生成した。
  - **コーヒー**（既定・新規）：色相 約32°
  - **抹茶**（旧来の既定配色をそのまま保持。色相回転なし）
  - **藍**：色相 約224°
  - **墨**：彩度を大幅に落としたほぼ無彩色
  - **桜**：色相 約342°
- 生成方法：`:root{...}` を新しい既定（コーヒー）値に置き換え、`:root[data-theme="matcha|indigo|sumi|sakura"]{...}` の4オーバーライドブロックを追加。`good`/`bad`/`review-error-*`/`source-backdrop` は正誤フィードバック・エラー色として全テーマで固定値のまま。記録画面のPOS別色とドーナツ基底色（`.record-screen` 局所変数・`.record-donut` 固定hex）はテーマ切替の対象外のまま。
- UI：`<label class="theme-control">` に `<select id="themeSelect">` を追加（`source-credits-link` と `installGuide` の間には置かず、`installGuide` の後・`sourceCredits` ダイアログの前に配置し、既存の隣接テストと衝突しないようにした）。
- JS：`<head>` 内の早期スクリプトで `localStorage.getItem("conjTheme")` を読み、非デフォルトテーマなら `<html data-theme="...">` を即時設定（FOUC防止）。本体スクリプトに `CONJ_THEMES`／`applyConjTheme`／`initThemeSwitcher` を追加し、`bootConj()` の先頭で呼び出す。選択変更時に `localStorage` へ保存し、`<meta name="theme-color">` を現在の `--bg` に同期。
- `<meta name="theme-color">` の既定値を新デフォルト（コーヒー）の `--bg:#fbf9f7` に更新。

### テスト更新

`tests/unit/conj-record-screen.test.ts` の `conj: palette defaults are semantic CSS variables...` テストを、5テーマ構成・既定コーヒー・universal色（good/bad/review-error-*/source-backdrop）が全テーマで同一値・record/donut固定色が全テーマブロックに漏れていないことを検査する内容に更新した（削除ではなく更新）。テーマ切替UIとFOUC防止スクリプトを検証する新規テストを1本追加した。

### 検証結果

- `node --test tests/unit/conj-record-screen.test.ts`：32/32 pass
- `npm run test:node`（全体）：651件中633 pass、18 fail。failしたのは `conj/` 以外（`tests/unit/record.test.ts` 等、`main` 上で元々失敗する既存の無関係な失敗）であることを `git stash` で作業前の `main` に対しても同じ失敗が起きることを確認して切り分け済み。
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで5テーマすべてのトップ画面を目視確認（配色が意図通り切り替わる）。記録画面をコーヒー・桜の2テーマで比較し、ドーナツ・POS別配色・要確認チップの色が完全に同一であることを確認した。テーマ選択がlocalStorageへ永続化され、リロード後も復元されることを確認した。

作業4「設定画面（配色・記録の書き出し／読み込み／消去）」には着手していない。

## 21. 作業4「設定画面」実装（2026-09-24・Claude Code）

ユーザーから「作業4以降の内容についても続けて着手してください」との指示を受け、PR #40のブランチに引き続き実装した。

### 実装内容

- ヘッダーの `.header-record`（「記録」ボタンの隣）に「設定」ボタン（`#openSettings`）を追加した。
- 作業3で追加した独立の配色セレクタ（`.theme-control`、`installGuide`と`sourceCredits`の間に単独配置）を廃止し、`<dialog class="settings-dialog" id="settingsDialog">` に統合した。ダイアログは`source-credits`と同じ`showModal()`/`close()`パターンで開閉する。
  - 「配色」セクション：既存の`#themeSelect`（5系統）をそのまま移設。id・選択肢は変更していないため、`initThemeSwitcher()`等の既存JSは無改修で動作する。
  - 「記録」セクション：「記録を書き出す」(`#exportRecord`)・「記録を読み込む」(`#importRecordTrigger`+隠しfile input `#importRecordFile`)・「記録を消去する」(`#eraseRecord`)の3操作と、結果を示す`#settingsRecordStatus`を追加。
- 記録データは`localStorage`の`katsuyoProtoV37`キー1個に格納された単一JSONオブジェクト（`stats`）であることを確認し、これを対象に実装した。
  - 書き出し：`{app:"conj-katsuyo-record",exportVersion:1,exportedAt,stats}`の形でJSONファイルをダウンロードする。
  - 読み込み：選択ファイルを読み、`{stats:...}`包装・生の`stats`どちらの形式も許容した上で、既存の`normalizeStats()`（起動時のロードと同じサニタイザ）を必ず通してから`stats`変数とlocalStorageへ反映する。不正なJSON・想定外の形は例外を捕捉し、危険系トーンのメッセージを表示するだけで状態を変更しない。
  - 消去：誤操作防止のため、ネイティブ`confirm()`は使わず2クリック方式（1回目でボタン文言が「本当に消去しますか？」に変わり、2回目で実行）とした。ダイアログを閉じると確認状態はリセットされる。
  - 3操作共通で`refreshAfterRecordChange()`を呼び、ヘッダーの累計正答（`updateScore()`）と、記録画面が開いていれば`renderRecord()`を再描画する。
- 消去ボタンの警告色として新しいuniversalトークン`--danger-ink`（`#a5384a`）を`:root`に追加した。`good`/`bad`/`review-error-*`と同じ扱いで、5テーマいずれでも同一値になる（テーマ別オーバーライドブロックには追加していないため、CSSのカスケードにより自動的に`:root`の値が全テーマで有効になる）。
- 記録画面が開いている間の`Enter`キー処理をスキップする既存ガード（`sourceCredits`用）と同様に、`settingsDialog`が開いている間もスキップするガードを追加した。

### テスト更新

`tests/unit/conj-record-screen.test.ts` に新規テスト1本を追加した（既存テストは削除せず維持）。設定ダイアログの構造、danger-inkがuniversalトークンであること、export/import/eraseの主要ロジック（`normalizeStats()`を必ず通す、2クリック消去、`refreshAfterRecordChange()`呼び出し、確認状態のリセット、Enterキーガード）を検査する。

### 検証結果

- `node --test tests/unit/conj-record-screen.test.ts`：33/33 pass
- `npm run test:node`（全体）：859/859 pass（work3セッション時点で無関係に失敗していた18件も含め、今回はすべて成功。詳細な原因切り分けはしていないが、`conj/`関連は全件passしており本作業には影響なし）
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで実機確認：設定ダイアログの表示、記録データを書き出し→消去（スコアが0に戻ることを確認）→書き出したファイルを読み込み（スコアが元の値に復元されることを確認）の一連の流れが正しく動作することを確認した。

### ユーザー追加指示によるUI修正（同セッション内）

上記実装の直後、ユーザーから次の2点の追加指示を受け、同じPR #40ブランチ上で修正した。

1. 「配色選択はプルダウンではなく、色の雰囲気を示しつつボタン選択できるようにしてください」
   - `<select id="themeSelect">` を廃止し、`<div class="theme-picker" id="themePicker" role="group">` 配下に5つの `<button class="theme-swatch" data-theme="...">` を配置する構成に変更した。各ボタンは丸い色見本（`.theme-swatch__dot`）＋テーマ名のラベルを持つ。
   - 色見本は各テーマの `--accent` 固定値（コーヒー`#a68c6f`／抹茶`#6fa696`／藍`#6f7ea6`／墨`#878e8c`／桜`#a66f7f`）を直書きした装飾用の固定色とした。現在アクティブなテーマに関わらず「そのテーマ自体の色」を常に示す必要があるため、意図的に`var(--accent)`を使わず固定hexにしている。既存の作業3 CSS実体監査テスト（「`:root`外の想定外直書きhexは0件」）は、この5色を明示的に許容するよう更新した（`themedBody`の除外リストに追加）。
   - 選択中のテーマは `aria-pressed="true"` で表現し、`initThemeSwitcher()` をselect用からbutton群用に書き換えた。
2. 「消去の場合は、本当に消去しますか？もとには戻せません、との確認が出るようにする」
   - 従来の「同じボタンをもう一度押す」2クリック方式から、明示的な確認パネル方式に変更した。「記録を消去する」を押すと、そのボタンが隠れて `#eraseConfirm`（「本当に消去しますか？もとには戻せません。」＋「消去する」／「キャンセル」ボタン）が表示される。「消去する」を押した場合のみ実際に消去する。ダイアログを閉じる、または「キャンセル」を押すと元の状態に戻る。
   - JS関数名を`eraseRecord()`から`armEraseRecord()`（確認パネル表示）／`confirmEraseRecord()`（実消去）に分割した。

テスト（`tests/unit/conj-record-screen.test.ts`）も上記の新UI構造・新関数名に合わせて全面的に更新した（削除ではなく書き換え）。

### 修正後の再検証

- `node --test tests/unit/conj-record-screen.test.ts`：33/33 pass
- `npm run test:node`（全体）：859/859 pass
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで実機確認：配色ボタンをクリックして即座にテーマが切り替わりアクティブ表示になること、記録消去が確認パネル経由でのみ実行され「キャンセル」で取り消せること、を確認した。

## 22. 作業4.6・作業4.7 実装（2026-09-24・Claude Code）

`conj/HANDOFF.md`の残作業順（§17付近）に記載の作業4.6「ホーム画面追加案内の「×」改行修正」・作業4.7「CHJ引用用例の縦書き「…」と抜粋端の監査」に着手した。指示書にはタイトルのみで詳細仕様がなかったため、実装前に実際の描画をPlaywrightで確認して不具合の実体を特定した。

### 作業4.6：ホーム画面追加案内の「×」改行修正

- `.install-guide`は`flex-wrap:wrap;justify-content:center`のため、狭い画面で案内文が複数行に折り返すと、閉じるボタン「×」だけが単独で中央寄せの行に取り残され、不格好に見える不具合を確認した（幅340pxで実機確認）。
- 修正：`.install-guide`に`position:relative`と右側の余白（`padding-right:26px`）を追加し、`.install-guide__dismiss`を`position:absolute;top:2px;right:4px`でバナー右上に固定した。「×」をflexの折り返し対象から外すことで、本文の折り返し行数に関わらず孤立行が発生しなくなる。
- ガードテストを1本追加（CSSの該当プロパティを検査）。

### 作業4.7：CHJ引用用例の縦書き「…」と抜粋端の監査

- `.example-text`は`writing-mode:vertical-rl;text-orientation:upright`。`text-orientation:upright`はかな・漢字を正立させるためのものだが、水平三点リーダー「…」もつられて正立し、本来なら縦書きの読み進行に合わせて縦に3点が並ぶべきところ、横に3点が並んだまま表示される不具合をPlaywrightのズーム画像で確認した。
- `conj/data/adjectival-noun-chj-quotations.json`の`records[].excerpt`には、契約上の抜粋範囲を示すため文頭・文末に「…」を付与した例が多数含まれており、この不具合の影響を直接受ける。
- 修正：`highlight()`関数が返すHTMLに対し、新設のヘルパー`markVerticalEllipsis()`で全ての「…」を`<span class="v-ellipsis">…</span>`にラップするようにした。CSS側で`.v-ellipsis{text-orientation:sideways}`を追加し、この文字だけ90度回転させて縦の読み進行に合わせた。`<mark>`によるハイライトと共存することを確認済み。
- `renderRecord()`側は変更していない（ハイライト対象外の記録画面には影響しない）。`exampleText`・`reviewExampleText`の両方が`highlight()`を経由するため、両画面に自動的に適用される。
- ガードテストを1本追加：CSSルールの存在、`highlight()`が実際に「…」をラップすること（単独の場合・`<mark>`と共存する場合の両方）、実データ（CHJ引用JSON）中の「…」を含む抜粋が実際にラップされることを検査する。

### ユーザー追加指示によるUI修正（同セッション内、続き）

作業4.6/4.7の作業中、ユーザーから追加指示を受けた：「『設定』は縦書きではないです。そもそもかわいい歯車のアイコンなどで文字なしで設定とわかる状態がのぞましい。」

- ヘッダーの「設定」ボタンをテキストラベルから、歯車アイコン（Material Iconsの`settings`グリフを転用したSVG、`fill="currentColor"`）のみのアイコンボタンに変更した。`aria-label="設定"`でアクセシビリティ上のラベルは維持し、視覚的なテキストは撤去した。
- `.icon-button`（丸型・中央寄せのアイコンボタン共通クラス）と`.settings-icon`（18×18px）を追加。
- 対応するテストを更新（ボタンにテキスト「設定」が含まれないことを明示的に検査する行を追加）。

### 検証結果（本節全体）

- `node --test tests/unit/conj-record-screen.test.ts`：35/35 pass
- `npm run test:node`（全体）：861/861 pass
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで実機確認：狭い画面でのホーム画面案内バナーの「×」がバナー右上に固定され孤立行が出ないこと、CHJ抜粋の「…」が縦読み方向に沿って回転して表示されること、設定ボタンが文字なしの歯車アイコンとして表示され開閉が正常に動作することを確認した。

## 23. ユーザー追加指示：記録画面をPCでもスマホ幅で表示（2026-09-24・Claude Code）

作業5「全体確認・公開」の確認中、ユーザーから追加指示を受けた：「記録画面については、PC版での文字サイズがあまりに小さいため、拡大してスマホと同様のレイアウトと画面幅で表示してもよいと思います。」

### 調査結果

- `v46: record layout readability guard`は、PC(`min-width:860px`)で`.record-shell`を最大900pxまで、`.record-detail-grid`を2カラム(`minmax(420px,1fr) minmax(0,1fr)`)まで広げていた。
- 一方、文字サイズ自体(統計ラベル12px・数値16〜18px等)はPC/スマホ問わず同一値のまま据え置きだった。
- 結果として、PCでは「同じ小さい文字が、より広い箱の中に間延びして表示される」状態になっていた。
- v46は元々「作業1:記録画面のPC表示崩れ修正」の成果物で、当時の不具合は「PCで2カラムにした際、凡例が統計欄に重なる」という構造崩れであり、「幅が狭いこと」自体が問題だったわけではない。したがって、スマホと同じ狭い幅・1カラムに統一しても当時の不具合は再発しない。

### 実装内容

- v46の`@media(min-width:860px){ .record-shell{width:min(100%,900px)} .record-detail-grid{...2カラム...} }`と、対応する`@media(max-width:859px){ .record-detail-grid{grid-template-columns:1fr} }`を削除した。
- 代わりに`.record-detail-grid{grid-template-columns:1fr}`をメディアクエリなしで(=常時)適用するよう変更した。
- `.record-shell`の幅は、v44で設定済みの`width:min(100%,640px)`がそのまま常時有効になる(v46によるPC専用の900px拡大がなくなったため)。
- 文字サイズ自体は変更していない(据え置き)。箱が狭くなることで相対的に大きく見える、という方針どおり。
- コメントを`/* ===== v48: keep the compact single-column record layout at every width, PC included, ===== */`として追加し、変更意図を明記した。

### テスト更新

`tests/unit/conj-record-screen.test.ts`の`conj: record screen keeps summary, legend, and review cards readable across widths`テストのうち、PC専用の900px拡大・2カラム化を検査していた2つのassertionを、「`.record-detail-grid`が常時1カラムであること」「`.record-shell`が900pxに広がる指定が存在しないこと」「640px幅指定が残っていること」を検査する内容に更新した(削除ではなく置き換え)。

### 検証結果

- `node --test tests/unit/conj-record-screen.test.ts`：35/35 pass
- `npm run test:node`（全体）：861/861 pass
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで1280px・1024px・390pxの3幅を実機確認：PC(1280px/1024px)ではスマホ同様の狭い中央寄せカードで表示され、文字が間延びせず読みやすくなったことを確認。390px(スマホ)側は変更前と見た目が変わっていないことを確認した。

作業5「全体確認・公開」のうち、コード側の全体確認はこの追加修正を含めて完了。GitHub Pagesへの公開反映確認は、`main`へのマージ後に行う必要がある。

## 24. PR #40マージ・公開後のユーザー報告対応（2026-09-24・Claude Code）

PR #40は`main`へマージ済み（マージコミット `267f139`）。マージ後、GitHub Pagesの実機（iPhone 16e、ホーム画面追加済みのスタンドアロン表示）でユーザーから2件の不具合報告と2件のUI修正依頼を受け、新規ブランチ `claude/conj-showexample-fix-20260924` で対応した。

### 報告1：「用例」チェックボックスを操作すると採点・答えを見るボタンが反応しなくなる（重大・再現確認済み）

ユーザー報告：用例チェックのON/OFFどちらでも必ず発生。「答えを見る」「採点」両方が押せなくなる。他の品詞を選び直すと直る。

**原因を特定した。** これは今回の一連のPRとは無関係な、既存の潜在バグだった（Chromiumでも100%再現し、WebKit固有の問題ではない）。

- `#showExample`のonchangeハンドラは`current&&render()`という形で、チェック操作のたびに問題全体を再描画する`render()`をまるごと呼んでいた。
- `render()`は「新しい問題を表示するときの初期化」を前提に書かれており、末尾で`answered`変数の実際の値に関わらず、無条件に採点／答えを見るボタンを表示し、次の問題ボタンを隠す処理を含んでいた。
- そのため、ユーザーが「答えを見る」または「採点」を押して`answered=true`になった**後**に用例チェックを操作すると、`render()`が呼ばれてボタン表示だけが「未回答時」の見た目に戻ってしまう（内部の`answered`は`true`のまま）。
- この状態で「採点」または「答えを見る」を押しても、`grade()`関数の先頭にある`if(answered)return;`のガードで即座に無視され、何も起こらない（＝ボタンが反応しないように見える）。
- 品詞を選び直すと`nextQuestion()`が呼ばれ、`answered=false`に正しくリセットされるため、症状が消える。

**修正内容：**

- `render()`内の「用例パネルの表示/非表示・レイアウトのgrid-template-columns切替・高さ再計算」の部分を、新規関数`applyExampleVisibility()`として切り出した。
- `#showExample`のonchangeハンドラを`current&&render()`から`current&&applyExampleVisibility()`に変更した。これにより、チェック操作時は用例パネルの表示切替だけが行われ、採点／答えを見る／次の問題ボタンの表示状態（＝実際の`answered`の値）には一切触れなくなる。
- `render()`自体は`applyExampleVisibility()`を呼び出す形にリファクタリングしたので、新しい問題を表示する際の挙動は変更していない。

Playwrightで、①答えを見る→用例チェック操作→ボタンの表示状態が正しく維持される（採点等が誤って再表示されない）、②答えを見る→用例チェック操作→次の問題ボタンで正常に次へ進める、③未回答の状態で用例チェックを操作しても通常通り動作する、の3パターンを確認した。

ガードテストを1本追加した：`applyExampleVisibility()`がボタン要素に一切触れないこと、onchangeハンドラが`applyExampleVisibility()`を呼ぶこと（`render()`を直接呼ばないこと）、`render()`が内部で`applyExampleVisibility()`を呼ぶことを検査する。

### 報告2：記録画面「要確認」カードが2列でなく1列になった（調査の結果：コード変更なし）

ユーザーの実機（iPhone、論理幅390px）で「要確認」カードが1列になっている件を調査した。`.record-review`のgrid-template-columnsは390px幅において、**今回のPR適用前後で完全に同一**（460px以下では常に1列、460px超では2列という既存仕様のまま）であることを、baseline（PR #40マージ前のmain）と現行コードの両方で直接比較して確認した。JSによる動的な列数制御も存在しない。したがって、今回のセッションの変更が原因ではないと判断した。ユーザーからの追加情報待ち（別のブレークポイントに関する要望であれば別途対応）。

### UI修正依頼1：設定ダイアログの配色ボタンを1行に収める

`.theme-picker`を`flex-wrap:wrap`から`flex-wrap:nowrap`＋`overflow-x:auto`に変更し、`.theme-swatch`のpadding/font-sizeを詰めた。390px幅の設定ダイアログ（実効幅358px程度）で5つのボタンが1行に収まることをPlaywrightで確認した。

### UI修正依頼2：「コーヒー」の表記を「珈琲」に変更

配色ボタンの表示テキストのみ「コーヒー」→「珈琲」に変更した。内部の識別子（`data-theme="coffee"`、`CONJ_THEMES`配列、`localStorage`のキー値`"coffee"`）は変更していない。

### 検証結果

- `node --test tests/unit/conj-record-screen.test.ts`：36/36 pass
- `npm run test:node`（全体）：862/862 pass
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで実機確認：用例チェックボックスの不具合修正、配色ボタン1行収まり、「珈琲」表記を確認

## 25. 記録画面の要確認モーダルにおける活用形表題のずれを修正（2026-09-24・Claude Code）

ユーザー報告：「記録欄の要確認カードを押したときに出るウインドウ」で、活用形の表題（未然形／連用形／終止形／連体形／已然形／命令形）の表示位置がずれている。

### 原因調査

- 送っていただいたスクリーンショット（iPhone実機、Safari）を拡大して確認したところ、各表題の文字が行の中央ではなく、行の下寄りに偏って表示されていることを確認した（回答欄の文字列は正しく中央揃えなのに対し、表題側だけが下にずれる）。
- このセッションの環境（Linuxサンドボックス、Yu Mincho/Hiragino Minchoフォント非搭載）ではChromiumで再現できなかった。これは、**Safariには`writing-mode:vertical-rl`（縦書き）のテキストを含む表セルで`vertical-align:middle`が正しく機能しない既知の癖がある**ため、Chromiumでは問題なく中央揃えになる一方、Safari実機でだけこの表示ずれが起きていたと判断した。
- `.katsuyo th.label`（表題セル）は`.katsuyo td,.katsuyo th{vertical-align:middle}`という共通ルールに依存しており、この`vertical-align`だけで縦書きテキストを中央揃えしていたことが根本原因。

### 実装内容

- 表題セルの生成コードが、活用表の形状（一段・二段・形容詞スタック等）ごとに4箇所、レビューモーダル用に別途4箇所、計8箇所に分散して重複していたことも判明したため、これを機に統一した。
- 単一のヘルパー関数`makeLabelCell(name)`を新設（既存の`reviewLabelCell(name)`を改名・拡張）。`<th class="label">`の中に`<span class="label-text">`を追加し、テキストをこの内側のspanに入れるよう変更した。
- CSSで`.katsuyo th.label .label-text{display:flex;width:100%;height:100%;align-items:center;justify-content:center}`を追加。`vertical-align`に頼らず、flexboxで明示的に中央揃えする方式に変更した。flexboxによる中央揃えは`vertical-align`+縦書きの組み合わせのような癖がなく、ブラウザ間で一貫した挙動になる。
- 活用表本体（`renderTable()`内の4箇所）とレビューモーダル（4箇所）の両方が同じ`makeLabelCell()`を通るようにしたため、今後どちらか一方だけ挙動がずれる心配もなくなった。

### 検証結果

- Playwrightで表題セル(`th.label`)とその内側の`span.label-text`の`getBoundingClientRect()`を比較し、上下の余白（`topGap`/`bottomGap`）が完全に一致すること（0.5px/0.5px）を確認した。これはこのサンドボックスの代替フォントでも検証可能な、フォントに依存しない幾何学的な中央揃えの証拠。
- 主表・レビューモーダル双方のスクリーンショットで構造が壊れていないこと（カ変の命令形のような2値セルを含む）を確認した。
- ガードテストを1本追加：CSSルールの存在、`makeLabelCell()`が期待通りの構造（`label`クラスのth・`label-text`クラスのspan）を生成すること、旧来の重複コードパターンが残っていないこと、8箇所すべてが`makeLabelCell()`を経由していることを検査。
- `node --test`：38/38 pass、`npm run test:node`（全体）：864/864 pass、`npm run test:screen`：388/388 pass。

このバグはSafari実機でのみ顕在化する既知のクロスブラウザ差異であり、この環境で目視による最終確認はできていない。ユーザーによる実機再確認をお願いしたい。

## 26. 記録画面「要確認」カードを2列固定に変更（2026-09-24・Claude Code）

PR #41マージ後、ユーザーから「記録欄はなぜ2段でなくなったのかわかりません。2段に収まるよう調整。」との追加指示を受けた。

### 判明した経緯

`.record-review`（「要確認」カード一覧）のCSSを再調査した結果、**460px以下で1列に強制する`@media(max-width:460px)`ブロックが2箇所存在し、これは今回の一連のPR群（#40, #41）より前から存在する、古い（v43世代とv46世代）意図的な設計だった**ことが分かった。ベース（メディアクエリなし）の既定値は`repeat(2,minmax(0,1fr))`（2列）であり、460px以下でのみ1列＋カード内部を横並び（バッジ56px＋テキスト）に変える、という設計。

ユーザーの実機（iPhone、論理幅390px）はこの460px以下の分岐に該当するため、以前から一貫して1列表示だったと考えられる（前回セッションで確認した「コード上は変化なし」という結論と矛盾しない）。今回、ユーザーから「2列にしてほしい」という明確なご要望を得たため、既存仕様の変更として対応した。

### 実装内容

- `.record-review`を460px以下で1列に強制していた2つの`@media(max-width:460px)`ブロック（`.record-review{grid-template-columns:1fr}`および付随する`.record-review li`/`.review-toggle`の内部レイアウト上書き）を削除した。
- これにより、既定の2列（`repeat(2,minmax(0,1fr))`）が360px以上のすべての幅で有効になる。
- ただし360px未満（iPhone SE初代・一部の旧型Android等、現行主要端末には存在しない極端に狭い画面）では、2列だと活用の種類名やラベルが欠けて読めなくなることをPlaywrightで確認したため、`v49`として`@media(max-width:359px)`のセーフティネットを新設し、その範囲でのみ1列＋内部横並びレイアウトに戻すようにした。
- 320px・350px・359px・360px・375px・390px・428px・500px・700pxの各幅で実際にレンダリングされる`grid-template-columns`の計算値を直接検証し、360px以上で確実に2列になること、359px以下で1列に戻ることを確認した。

### テスト更新

`tests/unit/conj-record-screen.test.ts`の`conj: record screen keeps summary, legend, and review cards readable across widths`テストのうち、「460px以下で1列にする」ことを検査していたassertionを、「460px以下で1列にする指定が存在しないこと」「v49の359pxセーフティネットが存在すること」「既定の2列指定が残っていること」を検査する内容に更新した。

### 検証結果

- `node --test tests/unit/conj-record-screen.test.ts`：36/36 pass
- `npm run test:node`（全体）：862/862 pass
- `npm run test:screen`（vitest）：32ファイル388件 all pass
- Playwrightで320〜700pxの9幅を確認。390px（ユーザー実機相当）で「要確認」カードが2列表示になり、活用種類名が欠けずに表示されることを確認した。

## 27. 出題の偏り是正（2026-09-24・Claude Code）

ユーザー報告：「未出題のままずっとカ行変格活用が出ないなど著しく偏りがある。出題回数の少ないものを優先的に選んで、かつランダムで出題するようにできないか。」

### 原因

`pickWeightedQuestion(list)`は`item.questionWeight`（存在しなければ1）だけを重みとした単純な重み付きランダム抽選で、**出題履歴（過去に何回出題されたか）を一切考慮していなかった**。カ行変格活用は文語で「来（く）」1語しかなく、プール内の他の項目と同じ重み1で扱われるため、理論上も稀に長期間選ばれない「ドロー・ギャップ」が起こりやすい（純粋な独立試行のランダム抽選では、特定の1項目が長く出ない期間が統計的に十分あり得る）。

### 実装内容

- 新規関数`itemAttemptCounts()`を追加。`stats.slots`（`{itemId}:{行}:{番号}`形式のキーを持つ、既存の記録データ）を集計し、項目ID単位の累計出題（正解+不正解）回数を返す。この集計ロジックは`reviewKinds()`内の既存の項許集計パターンと同じ考え方を再利用したもの。
- `pickWeightedQuestion(list)`の重み計算を`baseWeight`から`baseWeight/(累計出題回数+1)`に変更。既存の`questionWeight`（意図的な出題比率調整）は尊重しつつ、出題回数が少ない項目ほど選ばれやすくなる。完全に決定的にはならず、あくまで重み付きランダムのまま。
- 出題回数が増えるにつれて自然にその項目の重みは下がっていくため、特別なリセット処理や上限は設けていない。

### 検証結果

- ガードテストを1本追加：`itemAttemptCounts()`が`stats.slots`から正しく項目単位の合計を出すこと、および未出題項目(出題回数0)が、出題済み項目群だけがある20項目のプールの中で「1/20（5%）」を大きく上回る頻度（4000回試行中15%超）で選ばれること、かつ他の項目も引き続き選ばれ得ること（完全排他にならないこと）を検証。
- `node --test`：37/37 pass、`npm run test:node`（全体）：863/863 pass、`npm run test:screen`：388/388 pass。
- Node上でのシミュレーション（20万回試行）：出題履歴なしの項目が理論値2.5%に対し約27%まで引き上がることを確認。
- Playwrightで実アプリのデータを使い、カ変（「来（く）」）以外の全動詞項目に出題実績20回を人為的に与えた状態で300回連続出題した結果、カ変が51回（約17%）選ばれ、実際に大幅に出やすくなることを確認した（他の全動詞種類も0ではなく選ばれ続けることも確認）。

## 28. ホーム画面追加の案内をvintage-kanaと同じ文言・仕組みにそろえる（2026-09-24・Claude Code）

右上の×だけだったinstall-guideを、vintage-kanaと同じ「文 → 主ボタン → 今は追加しない／今後は表示しない」の構成に変更した。

### 変更内容

- HTML/CSS: `.install-guide`をvintage-kanaの`.installGuide`と同じ枠付きブロック・縦積みレイアウトに変更。色はconjのテーマトークン（`--line`/`--muted`/`--card`/`--accent-soft`/`--accent-strong`/`--on-accent`）のみを使用し、vintage-kana固有の色は持ち込んでいない。
- 文面: `<wbr>`で文節区切りのみを折り返し位置にする方式に統一（iOS向け・追加ボタンあり・メニュー案内の3種）。
- 「今は追加しない」はsessionStorage（`conjInstallNoticeSessionHidden`）、「今後は表示しない」は既存のlocalStorageキー（`conjInstallNoticeDismissed`、既存利用者の記録を維持するため変更していない）で使い分け。
- 不具合修正: 「ホーム画面に追加する」のネイティブ確認をキャンセルした場合に案内が永久に消えていたのを修正。`prompt()`は一度しか呼べないため、呼ぶ前にイベント参照をnullにして追加ボタンを隠し、`userChoice`が`accepted`なら永久非表示、`dismissed`または例外ならセッションのみ非表示にする。

### テスト更新

`tests/unit/conj-record-screen.test.ts`のinstall guide関連テストを更新。×が無いこと・3つのボタンが存在すること・session/localStorageの使い分け・`userChoice`分岐を検証する内容に置き換えた。iOS文言のテストは`<wbr>`を除去してから照合する方式にした。設置場所のテストは変更なしで通っている。

### 検証結果

- `npm run test:node`：864/864 pass（ワークツリー作成直後は`@koten/shared`が未解決で18件失敗したが、`npm install`で解消。install-guide変更とは無関係の環境要因）。
- ブラウザで390px幅の3文面（メニュー案内・追加ボタンあり）を確認、いずれも1行に収まった。「ホーム画面に追加する」→キャンセル相当（`userChoice`が`dismissed`）でセッションのみ非表示になり永久には消えないことを確認。
- Playwright WebKit（`devices["iPhone 13"]`）でiOS向け文言（共有アイコン付き、追加ボタンなし）のスクリーンショットを1枚取得し、リポジトリ外に保存した（コミット対象外）。

## 29. PC・iPad向けレイアウト調整（2026-09-26〜27・Claude Code、PR #50〜#55）

同じ作業で百人一首（`packages/hyakunin`）と vintage-kana も調整した。3アプリ共通の注意点もここにまとめる。

### conj の現状

- **活用表の拡大**（701px以上）：`syncStudyHeights()` が、カード下端が画面内に収まる倍率（最大1.7）を求め、`.card .study-layout` に `transform: scale()` を掛ける。
  - 拡大で増えた高さは `margin-bottom` で確保する。横スクロールは `.card{overflow-x:clip}` で防ぐ。
  - **拡大の基準点は表（`#tablePanel`）の中心**。v52 の配置（`1fr auto 1fr` で表をカード中央、用例は左に添える）を保つため。基準点を用例と表を合わせた範囲の中心にすると、表が左へずれる（PR #55 で修正）。
  - 用例の高さ合わせ（`syncStudyHeightsAtCurrentZoom`）は、`getBoundingClientRect` が拡大後の値を返すため、既知の高さ（100px）を実測した比率で換算している。
- **CSS の `zoom` は使わない**。iPad Safari で表の列幅・行位置が崩れた（PR #51 で `transform` に変更）。
- **活用形の見出し（未然形…）は `writing-mode` を使わない**。幅 `1em` の横書きの箱で1字ずつ折り返して縦に積む（PR #54）。
  - iPad Safari は表のセル内の縦書きの寸法を誤る。セル自体を縦書きにすると列が広がり、内側の要素を縦書きにすると文字が横に並んだ。
  - テスト `conj-record-screen.test.ts` で、`th.label` と `.label-text` に `writing-mode` が無いことを確認している。
- **自動フォーカス**：マウス操作の端末（`(hover: hover) and (pointer: fine)`）では、出題直後に `focusFirstBlank()` で最初の空欄を編集状態にする。ツールバー操作中やダイアログ表示中は除く。
- **記録画面**（800px以上）：640px の組みのまま `.record-shell` を 1.2〜1.5倍に `transform` で拡大する。
  - 内訳カードは「ドーナツ・凡例｜区切り線｜正答数・正答率」を一定の間隔でまとめて中央に置き、左右の余白をそろえる。
- **設定の配色ボタン**：`.theme-picker` に `padding:6px; margin:-6px` を与え、フォーカス枠が横スクロール枠で切れないようにした。

### 3アプリ共通

- ホーム画面追加の案内：スマホは文言を中央、ボタンを2等分にする。PC・タブレットは文言を左、ボタンを右にそろえた1行にする。
  - 百人一首も同じ文言（iOS は共有マークつき）と「今は追加しない／今後は表示しない」にそろえた。
  - 百人一首は文字200%表示で折り返すこと（`check:overflow` の「拡大時の走査」768px で違反が出た）。
- 百人一首：48rem以上かつ高さ50rem以上では `html` の文字サイズを画面の高さに合わせて16〜22pxにする。回答欄への自動フォーカスと、Enter での答え合わせあり。記録画面の歌の暗転表示は `grid-template-areas` で配置している。
- vintage-kana（721px以上）：記録画面の枠を一覧と同じ幅にする（`.quizBox:has(#quizRecord:not([hidden]))`）。行カードは5列×2段の正方形、字形カードは `minmax(150px,1fr)` で、字形一覧と同じ列数になる。

### 検証の注意

- ローカルの Playwright はヘッドレスシェルが無いので `executablePath:'/opt/pw-browsers/chromium'` を使う。
  - `npm run check:overflow` は、ヘッドレスシェルの場所をこの chromium へのシンボリックリンクに向けた `PLAYWRIGHT_BROWSERS_PATH` で実行できる。
- Chromium では Safari 固有の崩れ（zoom・縦書き）を再現できない。iPad の実機での確認が必要。

## 30. 語釈帯・見出しの差分ルビ・助動詞の接続・はなまるの見出し語固定（2026-09-28・Claude Code、未コミット）

設計: [DESIGN_GLOSS_LAYOUT_2026-09-28.md](DESIGN_GLOSS_LAYOUT_2026-09-28.md)（A案、§3・§4.6・§6）。CSS は `v53` ブロック（`index.html` の末尾）。

### 実装したもの

- **見出しの差分ルビ**：現代仮名遣いが違う語（33語・38問）だけ、変わる字に `<ruby>` を付ける（例 `し[づ→ず]かなり`、`[じやう→じょう][じやう→じょう]たり`）。ルビの帯は全品詞で常に確保し（700px以下 `padding-top:12px; margin-top:2px`、701px以上 `17px/4px`・`rt` 15px）、`rt` は答え合わせ（採点・答えを見る）の後に表示。表示後は `#lemma` に `aria-label`（現代仮名遣い）を付ける。
- **語釈帯** `<dl id="gloss">`（`#auxInfo` は廃止）：`.study-layout` のグリッドの中に置き、スマホは表の下の行（幅 `min(100%-32px,300px)` 固定、見出し列 6.2em 右寄せ）、701px以上は表の右の列（`"example table gloss"`）。`render()` で中身を組み `visibility:hidden` で場所を確保し、答えの後に表示するので、表・見出し・ボタン・拡大率（`transform`）は答えの前後で変わらない。用例を隠すと `.study-layout.no-example` になり「この用例では」行は DOM から消える。
- **形容動詞**：「意味」＝`basicGloss`、「この用例では」＝`contextNote`（用例表示中だけ）。語釈は表示中の用例 ID（`exampleId`：公開本文は `sourceExampleId`、CHJ は `id`）で引き、作品が一致しなければ出さない（`ConjAdjvRuntime.glossForExample`）。百人一首 `itadura` は基本義「無駄だ・むなしい」のみ（`itemGlosses`）。
- **助動詞**：`#kind` を `下二段型 | 未然形接続` にし、Lv5–7 は活用型と同じく答えの後にバッジ表示（レベル説明を「…・活用型・接続なし」に変更）。語釈帯に「意味」と、`connection` が `connectionShort` と違う語だけ「接続」（完全形）。この用例での意味（`exampleMeanings` の各要素）は `status:"audited"` かつ意味が2つ以上の語だけマーカー＋太字で強調する。
- **Lv5–7 のバッジ**が出ても表が動かないよう、バッジの高さを出題中の行と同じにした（従来は数px動いていた）。
- **復習ダイアログ**（記録→要確認）：同じ描画関数で、ルビと語釈帯を最初から表示。
- **はなまる**（`placePerfectStamp()`）：見出し語の基字の範囲に固定。大きさ＝見出しの文字サイズ×4.35（96〜156px）、最前面（z-index 20）・`multiply`。48×48 の線のマスクで、ルビ・漢字補助・活用型の行・品詞タグ（重み0.6）との交差が最小の位置を選ぶ。採点直後・`resize`・`fonts.ready` で再計算。表示中は `#kind`・`#lemmaAid` を `--ink` にする。
- **`--muted` のコントラスト**：珈琲 `#7f776d→#7a7269`、抹茶 `#6d7f7a→#667773`、墨 `#757776→#717372`（藍・桜は元から 4.5:1 以上）。5テーマで `--ink/--muted/--tag-ink/--accent-strong` が `--card`・`--bg` に対し 4.5:1 以上であることをテストで確認。
- **高さの低いスマホ**（高さ760px以下）では、語釈帯のある問題だけ活用表の行を低くしてボタンを画面内に残す（`--mobile-form-row-h` 上限 55px）。→ 高さ700px以下では §31 の `fitMobileRows()` に置き換えた。

### データ

- `data/adjectival-noun-glosses.json`：`audit/build_adjv_glosses.py` で v0.6 ワークブック（`runtime候補`・`監査ストック`の作品）から生成。records 120件・lemmaReadings 116件（ルビは仮名遣いの規則単位で位置合わせ。手作業の上書きは 0件）・itemGlosses（itadura）。作品の照合・`displayGloss` の再構成・ルビの再構成に1件でも失敗すると書き出さずに止まる。
  - 再生成: `python conj/audit/build_adjv_glosses.py [v0.6.xlsx のパス]`（既定は `~/Downloads/…v0.6_adjv001-120.xlsx`）
- `data/aux-example-meanings.json`：設計書 §6.5 の候補表 28件。1つの用例に複数の意味を認められるよう `exampleMeanings`（配列）で持つ。**28件すべてユーザーの監査済み（audited、2026-09-28）**。複数に印を付けるのは、べし＝当然・推量、む（百人一首三番「かも寝む」）＝推量・意志の2件。らむ（百人一首二十二番）は現在推量のみ。ほかは設計書 §6.5 の候補どおり。意味が1つの語（ず・まほし・き・らし・断定のたり・たし）は強調しない。各要素は問題の `meaning` の要素と一致し、`target`・`occurrence` は問題データと一致しなければ使わない。
- 既存の `adjectival-noun-lexical-annotations.json` には混ぜていない（用例単位の情報を入れない方針のため）。

### 検証

- `tests/unit/conj-gloss.test.ts`（§8 の 1–6・10・11、v53 の CSS、コントラスト）。
- `audit/gloss-layout-impl_2026-09-28/check-layout.cjs`：375×812・360×740・820×1180・1180×820・1440×900 で、見出し・表・ボタンの位置と拡大率が答えの前後で同じ、はなまるがカード内・最前面、語釈帯の幅が一定などを確認する。第2引数に変更前のアプリ（`git archive` で取り出したもの）の URL を渡すと、表の下がり量とボタンが画面内に収まっているかも比べる。スクリーンショットも同じフォルダ。

### 残っている注意

- 表はルビの帯の分だけ下がる（スマホ・PCとも約9px。360×740 は約11px）。PC 1440×900 のタリ活用（表の上に本活用・補助活用の見出しが出る語）はカード下端が画面を約1px越える（ボタンは画面内）。1180×820 などは従来どおり収まらない（§4.6 参考、`syncStudyHeights()` は縮小しない）。
- ~~375×667（iPhone SE）では、ボタン下端が 画面667px に対し しづかなり 667・ばうばうたり 681・形容詞「悲し」672（変更前 613・628・661）。表の上に見出しが出る語と形容詞で少しはみ出す。行の高さをさらに下げるかは要判断。~~ → §31 で解決（全245問でボタンが画面内）。
- 助動詞では、はなまるの線が「…接続」の一部にかかる（`multiply` で文字は読める。§4.6 のとおり）。
- iPad Safari 固有の崩れ（ルビ・`:has()`・グリッドの右の列）は Chromium で再現できないため、実機で確認すること。`:has()` 非対応の古い Safari では、はなまる表示中の文字色・ボタン上の余白・低いスマホの行高さ調整が効かないだけで、表示は崩れない。
- ~~iPad 縦（820×1180）で、語釈の右の列が広い助動詞（べし・む・らむなど）は、表の拡大率が下がる（べし 1.37→1.11、む・らむ 1.24）。表の下に空白が残る。~~ → §31 で解決（べし 1.42、む・らむ 1.54）。

### 今後の要実装：助動詞の用例の増補（2026-09-28 ユーザー指示・大きめの作業）

- **現状**: 助動詞28語は `index.html` の組み込みデータで、**1語につき用例が1つだけ**（多くが百人一首）。
- **目標**: 集めてある用例（§4 の助動詞第一陣180例〔ず・べし・まじ・まほし・たし〕ほか、Drive の収集データ）から、**少なくとも各助動詞のすべての活用形に当てはまるまで**用例を収録する。
  - 形容動詞と同じく「活用表ドリル＋実例ドリル」の二層にし、実例が確認できないセルは人工例で埋めない（§1 の原則）。
- **実装時に合わせて直すもの**
  - `data/aux-example-meanings.json` のキーは、今は問題 id（1語1用例が前提）。用例ごとの id（例: `aux-beshi-001`）に切り替える。`target`・`occurrence` との照合は今の仕組みを使える。
  - 用例ごとの意味の監査を、形容動詞 v0.6 と同じ流れ（監査ストック → runtime 候補 → JSON）で行う。1つの用例に複数の意味を認める場合は `exampleMeanings` に複数入れる（べし・むの前例あり）。
  - 形容動詞と同じく、用例を1語に複数持つ場合の出題の選び方（どの用例を出すか）を決める。今の形容動詞は公開本文優先で先頭の1例に固定している。
  - 語釈帯（意味・接続）とはなまるの配置は、そのまま使える。
  - 本文の表記方針（原文 target と正規化キーの分離、今昔物語集の表記など）は §4・既存の方針に従う。

## 31. 高さの低いスマホのボタン位置と、iPad 縦の表の拡大率（2026-09-28・Claude Code、未コミット）

§30 の「残っている注意」のうち2点を直した。CSS は `v54` ブロック（v53 の後）。

### 高さの低いスマホ（375×667・360×640・390×664）：答えの後もボタンを画面内に

- **`fitMobileRows()`**（`syncStudyHeights()` から、700px 以下の幅で呼ぶ）：カードの下端が「画面の高さ − 4px」を越える問題だけ、`--mobile-form-row-h` をカードに直接与えて活用表の行を低くする。**下限 44px**。語釈帯は出題時から場所を確保しているので、行の高さは出題時に決まり、答えの前後では何も動かない。越えない問題（動詞の多く・375×812 のほとんど）は従来の行の高さのまま。
  - 入力中（`.card .editor` にフォーカス）に、同じ問題・同じ幅で画面の高さだけが変わったとき（ソフトウェアキーボード）は決め直さない。
- **高さ 700px 以下だけ**（`@media(max-width:700px) and (max-height:700px)`）の CSS：
  - 活用形の見出し（未然形…の縦積み）の行間 1.18→1.02。従来は見出しの3字が 49.5px あり、行を 50.5px より低くできなかった。
  - 余白を詰める：`.wrap` 上 10→6px、`header` 下 8→4px、`.toolbar` 下 9→5px、カード上下 9→7px、注記 `row-note` の最小高 18→10px、語釈帯 上 12→6px・内側 10→6px・行間 6→4px、ボタンの上 16→8px。
  - v53 の「語釈帯のある問題は行 55px まで」の一律の上限は、この高さでは外し、`fitMobileRows()` に任せる（語釈が1行の語は行を高く保てる）。
- 幅 700px 以下すべて：
  - `header{gap:10px}`。幅 360px で題名が 1px 足りずに2行になり、見出しの帯が 14px 高くなっていた（変更前から）。
  - 固定表示の3〜5字の語形（`.display.fit-3/4/5`。まほしから・まじから など）は `min(従来の大きさ, (行の高さ−4px)/字数×1.03)` にする。行が十分高ければ従来どおり。変更前から 375×667・360×740 で「まほしから」がセルから 2〜4px はみ出していた。
- **トレードオフ**：行の高さは問題ごとに変わる（375×667 で 49.8〜58px。v53 でも語釈帯の有無で 50.5/58px と変わっていた）。行が低い問題では、用例の縦書きが `fitExampleText` で小さくなることがある。高さ 700px 以下の余白は設計書 §3.2 の値より詰まる。ルビの帯を品詞タグの行に重ねる案は、タグも見出しも中央寄せでルビとぶつかるため採らなかった。
- 計測（ボタン下端 / 画面の高さ。答えの後。変更前 = bdaa05e）

| 画面 | しづかなり | ばうばうたり | ふさやかなり（2行の語釈） | 悲し（形容詞） | べし・まじ | 来（動詞） | はみ出す問題（全245問） |
|---|---|---|---|---|---|---|---|
| 375×667 | 667→654 | 681→654 | 704→654 | 672→650 | 695→655 | 655→633 | 43→**0** |
| 360×640 | 681→627 | 695→627 | 718→627 | 686→627 | 709/727→628/630 | 669→628 | 240→**0** |
| 390×664 | 667→651 | 681→651 | 704→651 | 672→650 | 695→652 | 655→633 | 62→**0** |
| 375×812 | 777→777 | 791→791 | 814→798 | 736→736 | 804→798 | 709→709 | 1→**0** |

  - 行の高さの最小：375×667 49.8px、360×640 44.0px（まじ）、390×664 49.3px。375×812 は ふさやかなり 65.3px・べし／まじ 67px（カード下端が画面を越えていた3問だけ）、ほかは 68px のまま。
  - 360×740 は題名が1行になった分（14px）上へ詰まり、ふさやかなり・まじ（変更前はボタンが画面外）だけ行が 54／52.5px になった。ほかは変わらない。

### iPad 縦：右の列の語釈が表の拡大を妨げないように

- `syncStudyHeights()` を `measureStudyZoom()`（高さ・横幅それぞれで許される倍率）に分けた。右の列の語釈が横幅の制約になっているとき（語釈を除けばもっと拡大できるとき）だけ、語釈に `max-width`（px）を与えて列を狭める。幅は「高さの許す倍率で、カードの内側の右端に収まる幅」、下限は 8em（語釈の文字サイズ基準）。語釈は従来どおり「・」「／」のまとまりごとに折り返す。
  - 語釈を表の下へ戻さない。カードからはみ出さない（`check-layout.cjs` で、語釈の右端がカードの内側の右端以内であることを確認）。
  - 語釈の中身は出題時から組んであるので、答えの前後で幅も倍率も変わらない。拡大しない画面（1180×820・1024×768・1440×900）では何もしない。
- 計測（表の拡大率。変更前 → 変更後。`check-layout.cjs` の値）

| 問題 | 820×1180 | 768×1024 |
|---|---|---|
| べし | 1.11 → **1.42** | 1.05 → 1.14 |
| まじ | 1.12 → 1.42 | 1.06 → 1.14 |
| む・らむ | 1.24 → 1.54 | 1.15 → 1.24 |
| る | 1.47 → 1.54 | 1.24 → 1.24 |
| じやうじやうたり（117） | 1.35 → 1.51 | 1.21 → 1.21 |
| ふさやかなり（052） | 1.24 → 1.54 | 1.15 → 1.24 |

  - 全245問で比べると、820×1180 は 81問で上がり下がった問題 0、768×1024 は 34問で上がり 0。1180×820・1024×768・1440×900 は全問で変わらない（拡大なし）。768×1024 のべし・まじは高さで決まる上限（1.14）に達している。

### 検証

- `check-layout.cjs`：375×667・360×640・390×664・768×1024・1024×768 を追加し、問題に ふさやかなり・まじ・まほし・来（動詞）・悲し（形容詞）を追加。追加の確認：スマホの行が 44px 以上、固定の語形がセルからはみ出さない（1px 以内）、高さの低いスマホで答えの後のボタンが画面内、iPad・PC の語釈がカードの内側に収まる、820×1180 の べし・まじ・む・らむ・117 の拡大率が 1.3 以上、変更前より拡大率が下がらない。150 の組み合わせですべて合格（`layout-check.log`）。
- `check-stamp-all-adjv.cjs`：375×667・360×640・768×1024 を追加。7画面 × 形容動詞116語で、はなまるの交差 0。
- `tests/unit/conj-gloss.test.ts` に v54 の静的な確認を追加。

### 残っている注意

- 360×640 の まじ は行が下限の 44px でもカード下端が 638px（画面 640px。ボタン下端 630px）。これ以上低い画面や、ブラウザのツールバーで画面が狭い場合は、下限 44px を守るためボタンが画面外に出ることがある。
- PC 1440×900 の べし・まじ・まほし（表の上に見出しが出る助動詞）は、変更前からボタン下端 911px で画面を越える（§4.6 参考、`syncStudyHeights()` は縮小しない）。今回は変えていない。
- 活用形の見出しの行間を詰めたため、行 44px 付近では字形の上下が罫線に 1px ほど近づく。iPhone SE の実機で見え方を確認すること。

## 32. 語釈帯・はなまる・表の拡大の検査を CI へ（2026-09-28・Claude Code）

§30・§31 の保証は手動の `check-layout.cjs`・`check-stamp-all-adjv.cjs` でしか確かめていなかったので、要所を `npm run check:conj-layout`（`tools/conj-layout-check/index.ts`）にして CI（`check:overflow` の次）で毎回実行する。

- **配信**：公開サイトと同じ配置で、`/conj/` ← `conj/`、`/100/` ← `packages/hyakunin/dist/` をポート 4177 で配信する（`ci.yml` のポート表）。conj は Klee One・Zen Maru Gothic を `../100/` から取り込むので、**`npm run build` の後に実行する**（dist が無ければ理由を出して止まる）。Web フォント（@font-face 368 件）を全部読み込んでから測るので、CI（ubuntu）でも Windows でも同じ字形で測る。
  - CI の ubuntu には `npx playwright install --with-deps chromium` が CJK のフォールバック（fonts-ipafont-gothic・fonts-wqy-zenhei）を入れる。`fonts-noto-cjk` の追加は不要と判断した。
  - 判定はフォントで変わる絶対値に頼らず、答えの前後の一致・44px 以上・画面内・交差 0 などの不変条件にした。`--no-web-fonts`（/100/ を配信しない。端末のフォールバックで測る）でも全件合格することを確認した。
- **見るもの**（7画面 375×812・360×740・375×667・360×640・820×1180・768×1024・1440×900 × 12問 = 84件）
  - 答えの前後で、見出しの上端・表の上端・ボタンの上端・カードの高さ・`.study-layout` の `transform` が同じ。
  - 語釈帯は出題中 `hidden`・答えの後 `visible`（大きさ 0 でない）、差分ルビの `rt` も同じ。動詞・形容詞には語釈帯が無い。「この用例では」は注記のある形容動詞で用例を表示しているときだけ（用例を隠すと消える）。
  - スマホ：語釈帯は表の下で、幅は画面ごとに一定。行 44px 以上。高さ 700px 以下では答えの後のボタンが画面内。
  - iPad・PC：語釈は表の右の列で、カードの内側に収まる。820×1180 のべしの拡大率 1.3 以上。
  - はなまる：配置済み・z-index 20・`multiply`・カードの内側。形容動詞は学習用の文字と交差しない（`data-hits` 0）。形容動詞は全問（116問）を 375×667 と 820×1180 で走査する。
  - 助動詞の強調（べし・む・らむ・めり）が `data/aux-example-meanings.json` と一致する。
- 手元で約45秒。落ちることは、`CONJ_LAYOUT_CONJ_DIR` で conj/ の写しを配信して確かめた（語釈帯を `display:none`、答えの後だけ語釈帯を出す、ルビを常に表示、`fitMobileRows()` と語釈の列の狭めを外す、はなまるの `multiply` を外す）。
- スクリーンショット・変更前の版との比較・10画面 × 15問の詳しい計測は、従来どおり `audit/gloss-layout-impl_2026-09-28/check-layout.cjs` を手動で使う。
- Chromium では iPad Safari 固有の崩れは再現できない（§29）。この検査は実機の確認の代わりにはならない。

### Enter での入力順の修正（2026-09-28）

- **不具合**: 二つの列を持つ表（形容動詞の「なり・に」、形容詞の本活用・補助活用、べし など）では、Enter で進むと列の間を行き来し続けて編集が閉じず、Enter で採点へ進めなかった。全245問×Lv4・Lv7 のうち 214件が該当。
- **修正**: `editableOrder()` で順番を一本にした（基本形の列 main を上から下へ → 第二形の列 sub を上から下へ → そのほか。同じ活用形を二つに分けたマスは続けて進む）。
  - 最後の空欄の Enter で編集が閉じ、そのまま採点される（一列の表の従来の動き「入力→Enter→採点→Enter→次の問題」と同じ）。
  - 出題直後の自動フォーカスも、この順番の先頭に置く。
- **検査**: `check:conj-layout` に、PC で全問を Lv4・Lv7 のキーボードだけで解く走査（490件）を追加した。
  - 修正前の conj では不合格 211件で失敗し、修正後は 0件。

## 33. 「活用形を判別」「活用の種類を判別」問題バンク基礎実装（2026-09-29・ChatGPT）

基準: Google Drive `活用表アプリ_conj_活用判別モード_計画書_2026-09-28.md`。この作業ではユーザー指示により **GitHub `yama-books/koten` の現行 `main` を実装上の正本**とし、Drive の代表監査・runtime仕様・master仕様を監査資料として照合した。ローカルは使用していない。

### 現行実装との差分確認

- 現行 `conj` は引き続き `index.html` 中心で、`conj/data/conjugation_master.json` / `conj/app.js` / `conj/PROGRESS.md` は GitHub `main` には存在しない。
- 形容動詞は外部データ層が進んでいる一方、助動詞は `index.html` の `items` に28語が組み込まれ、現在の活用型は各項目の `kind` が保持している。
- Drive の master 仕様書には 2026-09-20 時点で 75 entries / 82 rows / 492 cells / pending 0 の完成記録があるが、その JSON 実体は現行 GitHub には置かれていない。このため今回の **助動詞の活用種類正答は、GitHub 現行 `item.kind` を正本**として解決した。
- 計画書にある一般名 `形容動詞型` より、現行 GitHub は `形容動詞（ナリ活用）型` / `形容動詞（タリ活用）型`、また `ラ変型（伝聞・推定）` のように細分化されている。今後も GitHub 現行値を勝手に丸めない。

### 代表127例の変換・QA

Drive `活用表アプリ_代表サンプル公開前監査_2026-09-19` の `代表監査127` を変換して検査した。

- 127/127 読込。
- 内訳: 動詞59 / 形容詞21 / 形容動詞18 / 助動詞29。
- 分類: `standard` 89 / `attention` 38 / `hold` 0。
- AI監査状態: 127/127 `ai-audited`。
- 人間承認: **127/127 承認済み**。Drive の `人間承認ダッシュボード` / `人間承認バッチ` で A1/A2/A3/V1/V2/V3 がすべて「代表監査承認＋同層一括承認」であることを2026-09-29に再確認。`代表監査127` タブの旧い `監査判定=未確認` 列より、専用の人間承認タブを優先する。
- `publicEnabled`: 127/127 **false のまま**。
- `【】` は監査用強調記号なので公開用引用へ持ち込まないことを確認。
- 助動詞29件は5語のみで、GitHub 現行型へ全件一意に解決:
  - `ず → 特殊型`
  - `たし / べし → 形容詞（ク活用）型`
  - `まじ / まほし → 形容詞（シク活用）型`
- 同形targetの位置:
  - `aux-012 / 013 / 054 / 055 / 124 / 150` は元助動詞監査の **一意な anchor** を根拠にする。
  - `verb-091` は既存の修正済み監査どおり **zero-based `targetOccurrence: 3`（4個目の「き」）**。
  - 現行 `highlight(text,target,occurrence)` も occurrence を0始まりで扱っているため整合する。

### public リポジトリ境界

GitHub API で `yama-books/koten` が **public** であることを確認した。代表127は人間承認済みだが、quotation / final compliance 等の公開ゲート前の CHJ 引用が含まれるため、完全な `quotationExcerpt` / `originalTarget` / `anchor` / `attentionNote` を feature branch へ書き出すと、その時点で外部公開になり得る。

したがって今回は公開ゲートを維持し、GitHub には **回答キーとQAに必要な非引用メタデータのみ**を置いた。完全な問題文は **残る引用公開ゲート・final compliance 等**を通過するまで GitHub へ入れない。

### この branch に追加したもの

branch: `feature/conj-conjugation-quiz-bank-20260929`

- `conj/data/conjugation-quiz-bank-127.meta.json`
  - 127件の品詞・lemma・活用種類・系列・活用形・standard/attention・quiz eligibility・承認/公開ゲート。
  - 引用本文・target・anchor・注意文は意図的に含めない。
  - 位置情報は `positionStrategy` と、公開して問題のない `targetOccurrence` のみ保持。
- `conj/data/conjugation-quiz-config.json`
  - 活用形6択。
  - 形容詞2択 / 形容動詞2択。
  - 動詞は代表127に現れる39活用種類を候補pool化。
  - 助動詞は GitHub 現行28語から得た12種類の `kind` を候補pool化。
- `conj/conjugation-quiz-engine.js`
  - 活用種類の候補集合を純粋関数で生成。
  - 動詞は同じ行の通常活用を最優先、次に同系統、その他の順。
  - 助動詞は型ラベルの系統を使って近接候補を優先。
  - 候補生成と表示時shuffleを分離。
- `tests/unit/conj-conjugation-quiz-bank.test.ts`
  - 127件数・品詞内訳・分類・公開ゲート。
  - held quotation が public repo のmetadataへ混入しないこと。
  - 重複target位置。
  - 助動詞5語の正答型。
  - 全127問で選択肢数・重複なし・正答包含。
  - 「カ行上二段活用」は `カ行四段 / カ行下二段 / カ行上一段` を近接誤答にすること。

### 現在の停止点

**問題データQAの論理検査は通過。UIはまだ変更していない。** 計画書の順序どおり、まず追加テストを CI で通す。その後、引用本文を公開repoへ出さない境界を維持したまま、UI骨格をどこまで先行実装するかを決める。

人間承認は完了済み。完全な127問題を公開出題へ接続する残条件は、引用境界・quotation公開判定・final compliance 等の公開ゲート通過であり、今回のAI QAはそれらを代替しない。

## 34. 助動詞の用例の増補（2026-09-28〜29・Claude Code、ブランチ `claude/conj-aux-examples-expansion`）

§30「今後の要実装」の実装。用例ごとの意味は 2026-09-28 にユーザーが監査済み（下の「意味の監査の反映」）。

### 結果

- 助動詞28語の活用表のセルは計152（本活用・補助活用、1つのセルに2語形あるもの〔まし未然形 ましか・ませ〕は別に数える。下の命令形4セルを○にした後の数）。
- **実例あり 145セル**：1セル1例、計145例。内訳は従来の組み込み28例（そのまま引き継ぎ）＋新規117例（監査で断定たり「と」の1例を取り下げ）。
  - 新規の出所：CHJ の KWIC 書き出し（Drive「活用表アプリ」の kwic-*.csv、計139,049行）から原文の文を切り出したもの。うち52例は収集済みの助動詞290例（katsuyo_v0418 `auxiliary_examples.json`）から選んだもの（`provenance.collectedId`）。今昔物語集の「しめよ」1例だけは、CHJ 原文が「返シ令得ヨ」と漢文式で target が連続しないため、公開本文（やたがらすナビ、CC BY-SA 4.0、巻27第43話）を使った。
- **実例なし 7セル**（活用表ドリルのみ。人工例は作らない）：じ 已然形、けり 未然形「けら」、断定なり 命令形、断定たり 連用形「と」（監査で例文を立てないと決定）・已然形・命令形、たし 補助連体形「たかる」（§5）。
- **補助活用命令形「べかれ・まじかれ・まほしかれ・たかれ」を○に修正**（ユーザー指示「○を答える問題となっているはず」、2026-09-28）。『新しい古典文法』付録 p.1 の助動詞一覧表ではいずれも「○」（§2 の「たかれを置かない」と同じ）。従来は答えがこれらの語形になっていた。空のセルは「○」を正解として受け付け、Lv4 以上で出題される。
- 参考（表にない一次資料の括弧書き）：む 未然形「(ま)」、ごとし 未然形「(ごとく)」、らし 連体形「(らしき)」は現行の表に無い。今回は触れていない。

### データ

- `data/aux-examples.json`（新規）：`cells`（全156セルと状態 example / unattested / not-in-primary-source）と `records`（146例）。
  - 用例 id は `aux-<語>-<連番>`（例 `aux-beshi-004`）。`track`（main/sub）・`formIndex`・`normalizedKey`（表の語形）でセルに結び付ける。
  - `target` は原文表記、`normalizedKey` は表の語形（§4 の分離）。違うのは4例だけ：`ず→す`・`ざり→さり`（和歌集の無濁点本文）、`むずれ→んずれ`、`まじかる→まじかん`（撥音便。note 付き。源氏物語・若紫「違ふまじかなるものを」は撥音無表記の同例）。
  - CHJ の例は `source`＝作品名のみ（用例の下は作品名、出典は一覧に1回）。`provenance` に sampleId・開始位置・巻名を残す。CHJ の「#」（歌と地の文の境など）は全角空白にした。長い文は「、」区切りのまとまりで切り出し、切った側に「…」。
- `data/aux-example-meanings.json`：**キーを問題 id から用例 id に変更**（schemaVersion 2.0）。組み込み28例は監査済みのまま引き継ぎ、新規117例もユーザー監査で audited。意味が1つの語（ず・まほし・き・らし・断定たり・たし）は自動で1つ。
- 生成：`python conj/audit/aux_examples/build.py [--kwic-root DIR] [--aux290 FILE]`
  - `picks.py`＝セルごとの用例の選択、`meanings.py`＝意味の案と根拠、`builtin-items-bdaa05e.json`＝以前 index.html に組み込んでいた28例の固定値（本文だけに使う。表のセルは `extract-aux-tables.cjs` で現行の index.html から読む）。
  - `--review-out FILE` で、監査用に前後の文つきの全文を書き出す（CHJ の文脈を含むのでリポジトリの外に置く）。
  - 原文の照合（target の位置・引用の手がかり・表のセル）に1件でも失敗すると書き出さずに止まる。監査済みの意味は、同じ用例・同じ意味のときだけ引き継ぐ。
  - 監査用の一覧 `audit/aux_examples/audit-stock.md` も同時に出す。

### 画面

- `index.html` の助動詞28項目から `poem/source/target/occurrence/example` を外した（表・意味・接続はそのまま）。
- `loadAuxExamples()`：`ConjAdjvRuntime.loadAuxExamples()`（形の検証）→ 表のセルと照合（`auxExampleCellProblem`）→ 意味を用例 id で結合（`auxExampleMeaningProblem`）。通らない記録は使わない。読み込めなければ助動詞は活用表ドリルのみ。
- 出題：`nextQuestion()` で `assignAuxExample(current)`。そのセッションで見せた回数が少ない用例ほど選ばれやすく、直前と同じ用例は避ける（重み付きランダム）。記録（stats）は従来どおり問題 id 単位。復習ダイアログは、まだ出していない語なら先に1つ選ぶ。
- 出典一覧（`renderSourceCredits`）は助動詞の全用例から作る（CHJ の作品・組み込み例の作品・やたがらすナビ）。
- `adjv-runtime-adapter.js?v=20260928-aux-examples` に更新（キャッシュ対策）。

### 検証

- `npm test`：node 891/891、vitest 389/389。`npm run check:eol`：違反0。
- `tests/unit/conj-aux-examples.test.ts`（新規8本）：全セルの状態、各用例が表のセルにあること、target が本文にあること、表記差4例の固定、組み込み28例が一字一句同じこと、アダプタの拒否、出題時の選び方、出典一覧。
- `audit/gloss-layout-impl_2026-09-28/check-layout.cjs`：助動詞は組み込み例（監査済みの強調の確認用）を出すように変更し、最長の新規例（`aux-tashi-006`、52字）を追加。5画面幅×11問、全55組で通過。
- `audit/test_marker_regression.py` はローカルの `_qa_source`（koten-conj-audit 側）の抽出物で通過（組み込み例は変えていない）。

### 意味の監査の反映（2026-09-28・ユーザー監査）

- ユーザーが監査ページ（別セッション）で新規118例を判定：承認106・修正11・取り下げ1。書き出し `jodoshi-audit-results.json` のうち、判定・方針・校訂表記だけを `audit/aux_examples/audit-2026-09-28.json` に写した（CHJ の前後の文は入れない）。`build.py` はこれを読み、**145例すべて audited**。
- **主と別解**：`aux-example-meanings.json` に `altMeanings`（別解）を追加（schemaVersion 2.0 のまま）。画面では主＝マーカー＋太字（従来どおり）、別解＝点線の下線＋「別解」の文字ラベル（`.gloss-alt`・`.gloss-alt-tag`、v55 ブロック）。別解は主と同じ条件（監査済み・意味が2つ以上）のときだけ出す。別解のある用例：べし002・004・007・008、けむ001、まじ001・002・003・004・006・008。
- **方針**（監査ファイルの `policies`）：校訂表記（濁点・読点）で表示／まほし・たしは「願望」（`index.html` の たし の意味も「願望」に変更）／原因推量は独立の意味／「え〜まじ」の不可能は別解／禁止を主にするのは相手に向けた文／疑問詞が主語の文は人称の原則を保留／「に＋係助詞＋あり」は定型として注記／断定「たり」連用形「と」は例文を立てない。
- **校訂表記8例**（ず001・ず004・まし004・き004・たり完了001・らし002・らし003・たり断定001）：`display` で差し替え。元の CHJ 表記は `provenance.sourceOrthography` に残し、違いが濁点・読点・踊り字の展開だけであることを `build.py` とテストで確かめる。これで表の語形と target が違うのは「んずれ」「まじかん」の2例だけになった。
- **らる002**：ユーザーの差し替え先（十訓抄・大江山「局の前を過ぎられけるを」）は教材サイトの本文だったため、**同じ箇所を CHJ（十訓抄 第三・一）から引用**した（公開本文の方針に合わせるため。巻・話番号「第三・一」も CHJ で確認できた）。
- **断定たり連用形「と」**：例文を立てない（実例なしのセル。理由を note に記載）。用例 id `aux-tari-assert-003` は欠番（`cells[].retiredExampleId`）にし、監査記録と id がずれないようにした。
- **備考（pattern）**：なり断定003「定型「にあり」」、たり断定002「連用形「と」について」。ユーザー指示（解説は過剰にしない・ふきだしでかわいらしく）により、語釈帯の「備考」行には見出しの小さなボタンだけを置き、押すとふきだし（`.note-bubble`、ポップのアニメーション。`prefers-reduced-motion` では動かさない）で短い文（`pattern.short`、50字以内）を出す。全文（`pattern.text`）は監査ファイルに残す。スマホは上向き、701px 以上は下向きに開き、「意味」「接続」を隠さない。表・語釈帯の高さは変えない（スマホ 375×812 で「次の問題」は画面内）。Esc・外側のクリック・次の問題で閉じる。
- 検証：`npm test`（node 895・vitest 389）、`check:eol` 0件、`check-layout.cjs` 65組すべて通過（別解の まじ003・備考の なり断定003 を追加）。

### 未了・要判断

1. 本文の照合：CHJ の底本が新編全集の作品は CHJ で確認できた。べし007＝新編全集＜41＞平治物語 p.418「何者が信頼を失ふべかるらん」（現行の本文どおり。流布本の「べかなる」とは底本が違う）。まじ001＝新編全集＜34＞大鏡 pp.228–229 で文脈を確認（道長「かの左衛門督は、えなられじ」→ 斉信「まかりなるまじくは、由なし。なし賜ぶべきなり」。判定どおり）。らし003「たぎつせ」はユーザーが承認（2026-09-29）。まじ001 はジャパンナレッジSchool（いつもの Chrome、ユーザーのログイン済みセッション）で新編全集＜34＞大鏡 pp.228–229 も確認した：本文は CHJ と同じで、現代語訳は「（あの兄の左衛門督）が栄進しないということであれば、遠慮するのも意味がないことです」（判定の主＝打消推量と合う）。JKS は詳細検索の「全文・部分一致」で本文から探せる。ビューアは画像表示で、連続して画面を取ると応答が遅くなる。これで本文の照合は完了。
2. （済）監査ページのメモ：まじ004・まじ008 は元のメモを【初見の印象】として残し、【裁定 2026-09-28・最新】を明記した（監査ページの db を更新）。監査ファイルにも `firstImpression` として記録。
3. 完了前チェック（`jev_gate`）：2026-09-29 にユーザーの了承を得て実行（結果は PR に記載）。

## 34. 活用判別モード UI設計の停止点・次回引継ぎ（2026-09-29・ChatGPT）

### 現在地

前節 §33 の問題バンク基礎実装は **PR #59 `conj: add conjugation identification quiz data QA foundation` として main へマージ済み**。

- PR: #59
- head: `feature/conj-conjugation-quiz-bank-20260929`
- merged at: 2026-09-29 JST
- 問題バンク基礎:
  - 代表127例
  - standard 89
  - attention 38
  - hold 0
  - 人間承認 127/127 済み
  - `publicEnabled=false` は維持
- 追加済み:
  - `conj/data/conjugation-quiz-bank-127.meta.json`
  - `conj/data/conjugation-quiz-config.json`
  - `conj/conjugation-quiz-engine.js`
  - `tests/unit/conj-conjugation-quiz-bank.test.ts`

### ユーザーの追加方針

用例数は初期127例で固定せず、**将来的に現在の5〜10倍程度まで拡張する方針**。

目安:
- 現在: 127例
- 将来: 約500〜1000例以上

UI設計では、問題数増加時にも出題・絞り込み・復習導線が破綻しないようにする。ただし、将来規模を理由に現行アプリの見た目や操作体系を別物へ作り替えない。

### 今回のUI案について

今回、活用判別モードの画面案を複数の生成画像として試作したが、**ユーザーから「そういうことではなく、現在のGitHub上のアプリのデザインをもとにUI設計してほしい」と明確な修正指示があった**。

したがって、今回生成した以下のような方向性は **採用案ではなく破棄扱い** とする。

- 新しい独立ダッシュボード風のヘッダー／ナビゲーション
- 現行 `conj` に存在しない大規模なカード型ホーム画面
- 現行UIの色・余白・タイポグラフィ・ボタン体系を確認せずに作ったモック
- 「別アプリ」のように見える問題バンク／復習ダッシュボード

**次回は今回の生成画像をデザイン参照にしない。**

### 次回UI設計の最重要原則

**GitHub main 上の現在の `conj/index.html` の実デザインを母体にする。**

新モードは「現行アプリに自然に一画面／一機能が増えたように見えること」を目標とする。

必ず現行実装から確認するもの:

1. CSSテーマトークン
   - `--bg`
   - `--card`
   - `--ink`
   - `--muted`
   - `--accent-soft`
   - `--accent-strong`
   - `--line`
   - 現行5テーマ（藍・桜・珈琲・抹茶・墨）の適用方法

2. 現在の画面骨格
   - `.wrap`
   - header
   - toolbar
   - card
   - study-layout
   - 問題表示
   - ボタン列
   - 記録画面
   - 設定画面
   - モーダル／復習ダイアログ

3. 現行レスポンシブ仕様
   - 360×640
   - 375×667
   - 375×812
   - 390×664
   - 768×1024
   - 820×1180
   - 1440×900
   - `fitMobileRows()`
   - `syncStudyHeights()` / `measureStudyZoom()`
   - PC・iPad・スマホで既に解決済みのレイアウト制約

4. 現在の操作感
   - 既存の「答え合わせ」「答えを見る」「次の問題」等のボタン位置・形状
   - レベル／品詞選択UI
   - 設定画面の部品
   - 記録画面カード
   - キーボード操作
   - 自動フォーカス
   - PWAホーム画面追加案内

### 次回の具体的な再開手順

1. **main の最新 `conj/index.html` を実際に読む。**
   - 巨大ファイル全体を無目的に読むのではなく、CSS定義・主要DOM・画面切替・ボタン・設定・記録画面の必要箇所を検索して抜き出す。

2. **現行デザインの構成を短く棚卸しする。**
   - 色
   - 文字
   - 余白
   - 枠線
   - カード
   - ボタン
   - 画面幅別配置
   - 現在ある画面遷移
   を整理する。

3. **可能なら現行 main の `conj` をそのままレンダリングして実画面スクリーンショットを取得する。**
   - GitHubコードから現行HTMLを取得して表示する。
   - 公開サイトやローカルコピーが使える場合も、正本は GitHub main。
   - スクリーンショット取得が難しい場合は、現行HTML/CSSから忠実に再現した静的プロトタイプを作る。

4. その現行画面をベースに、最小差分で次の入口を追加する設計を作る。
   - 「活用形を判別」
   - 「活用の種類を判別」

5. **最初に設計スクリーンショットを提示し、ユーザー確認を得る。**
   - この段階では本番UIへ大規模変更しない。
   - 現行デザインとの差分が一目で分かる案を優先。
   - スマホ版も現行UIに合わせる。

6. 承認後に実装へ進む。

### UI設計で維持すべき新モード仕様

- 活用形判別: 六択
  - 未然形
  - 連用形
  - 終止形
  - 連体形
  - 已然形
  - 命令形
- 活用種類判別:
  - 形容詞: ク / シク
  - 形容動詞: ナリ / タリ
  - 動詞: 正答＋近接誤答3
  - 助動詞: 正答型＋近接誤答3
- 出題範囲:
  - 動詞
  - 形容詞
  - 形容動詞
  - 助動詞
- `standard` / `attention` の区別を維持。
- attention は通常出題で過剰に出さない。
- 将来500〜1000例以上へ増えても、問題データをDOMへ全展開する前提にしない。
- 学習履歴は将来的に既存記録画面へ統合する方向。
- CHJ本文を public GitHub に追加する公開ゲートは今回のUI設計とは別問題として維持。

### 次回にやらないこと

- 今回の生成画像をそのままHTML化しない。
- 新しいブランドデザイン／新規ナビゲーションへ全面刷新しない。
- 現行テーマ色を青一色へ置換しない。
- 既存の活用表ドリル画面を捨てて別SPA風UIへ作り替えない。
- public quote / final compliance が未解決の本文を公開GitHubへ追加しない。
- 問題数拡張（500〜1000例）そのものをUI設計と同時に実施しない。

### 次回開始用の一文

> GitHub `yama-books/koten` の main を正本として、`conj/HANDOFF.md` §34 から再開。今回生成したダッシュボード風UI案は採用せず、まず最新 `conj/index.html` の実際のCSS・DOM・現行画面を確認する。現行アプリの色・タイポグラフィ・カード・ボタン・レスポンシブ挙動をそのまま母体に、「活用形を判別」「活用の種類を判別」の最小差分UIを設計し、実装前に現行版準拠のスクリーンショット案を提示する。用例は将来5〜10倍（約500〜1000例以上）へ拡張できる設計とする。


## 35. 活用判別モードの実装から公開までの経過（2026-09-29〜10-02・要約）

§34（ChatGPT）の停止点のあと、2026-09-29〜10-01 はローカルの作業記録として HANDOFF の §35〜§47 に書かれていた。この節はその要約で、公開リポジトリ向けに、ローカルの作業場所・非公開資料の所在・内部の検査ツールのやり取りを省いている。§34 の「次回開始用の一文」（UI設計から再開）は、ここまでの公開で達成済み。以後は §36 から再開する。

### 公開の経過（すべて main にマージ済み）

- [PR #61](https://github.com/yama-books/koten/pull/61)：活用判別モード（活用形を判別・活用の種類を判別）の基礎。設定の学習モードから切り替え、既存の6段表 renderer を再利用。6択の縦書き選択肢、候補範囲の4段階（near → part_of_speech → cross_pos → all）、部分表→全表のヒント、動詞の型と行の別採点。新規ファイルは `conj-quiz-engine.mjs` / `conj-quiz-adapter.mjs` / `conj-quiz-ui.js` / `conj-quiz-ui.css`、検査は `tools/conj-quiz-check`。この時点では代表用例127件がすべて `publicEnabled=false` で、画面は「準備中」。
- [PR #62](https://github.com/yama-books/koten/pull/62)：通常画面から判別モードへ入れるように、カード上部に「活用表／活用形を判別／活用の種類を判別」の3ボタンを追加。高さ700px以下のスマホでは帯を出さず、ヘッダーに切替の入口を置く。
- [PR #63](https://github.com/yama-books/koten/pull/63)：127件が保留でも練習できるよう、公開済みの活用表 master から引用なしの問題（ID `master:form:…` / `master:type:…`）を作る。承認済み用例があればそちらを優先する。
- [PR #64](https://github.com/yama-books/koten/pull/64)・[#65](https://github.com/yama-books/koten/pull/65)：例文を出典付きの実例に限定。ローカル試作で作った独自の短文は撤去済みで、公開していない。現行 master の『小倉百人一首』、公開条件を確認済みの形容動詞用例64件、百人一首由来の助動詞14件で、活用種類180件・活用形124件。即時採点（既存の丸画像）、ヒントは「ヒントを見る」→「表全体を見る」の2段、習熟に応じて候補範囲を広げる（閾値は暫定の設計値）。#65 で『土佐日記』「いたづらなれ」1件の欠落を補正し、公開問題304件が原データ本文と文字列一致することを確認。
- [PR #66](https://github.com/yama-books/koten/pull/66)〜[#68](https://github.com/yama-books/koten/pull/68)：例文が解答ボタンの裏に隠れる不具合を修正（表を隠している間は歌を二行書きにする）。選択肢は固定順に変更（用言：四段→上一→上二→下一→下二→カ変→サ変→ナ変→ラ変→ク→シク→ナリ→タリ。助動詞：動詞型→形容詞型→形容動詞型→特殊型→無変化型。活用形：未然→命令）。ヒント後・回答後に操作ボタンが画面外へ出ないよう最小限スクロールする。記録画面に登場アニメーションを追加。
- [PR #69](https://github.com/yama-books/koten/pull/69)：記録画面を習熟度表示に改修。全体の習熟度バー、「活用の種類」の円（品詞で切替）、「活用形」の横棒。判別モードの回答も正答数・ポイント・ドーナツ・正答率に算入する。保存は `stats.quiz.totals`（correct/total/byPos/byForm/byItem/byCell）で、旧形式は一度だけ移行。旧「活用判別の記録」表と `#quizRecordSummary` は廃止。
- [PR #73](https://github.com/yama-books/koten/pull/73)（2026-10-02 マージ、`e70c85d`）：代表用例127件のうち一次資料監査を終えた125件を、判別モードの出題として公開。公開可否（quotation / final compliance / release QA）はユーザーの人間判断で、AI監査はこれを代替しない。
  - `conj/data/conjugation-quiz-bank-127.meta.json`：125件の `publicEnabled` と3ゲートを approved にした。aux-289・aux-290 は一次資料が未確認のため false・pending のまま。一次資料照合の結果は欄 `primarySourceAudit` に記録（集計：一致105／表記差17／表記差・訓読差3／本文差0／未確認2）。
  - 新規 `conj/data/conjugation-quiz-examples.json`：125件の引用（CHJ原表記）・作品名・sampleId・start。照合本文は載せない。Pages に配信するが、ソース許可リストには載せない（aux-examples.json と同じ扱い）。
  - 出典一覧の CHJ 欄に125件の作品名を追加。散文の引用がカードの外へはみ出す不具合を修正（`quiz-example-layout`）。

### 公開しないもの（境界）

- 照合本文や別版表記の詳細、未承認の2件の本文は公開ファイルに入れない。これらはリポジトリ外の非公開データにあり、ユーザーの明示承認なしに GitHub・Pages へ転載しない。
- 2026-09-29〜10-01 のローカル作業メモ（旧 §35〜§47・`PROGRESS_2026-09-29_quiz.md`）は、ローカルパスや非公開資料の所在を含むため公開しない。この節がその公開用の要約。

## 36. 現在の状態と次の作業地点（2026-10-05）

- 正本は GitHub `yama-books/koten` の main。conj の最新の変更は `2935a0f`（125件の公開）。ローカルの checkout も 2026-10-05 に main へ同期済み。
- 公開中の判別モード：承認済み用例（125件）がある品詞ではそれを優先するため、百人一首などの master 由来の問題は判別モードに出にくくなった（PR #63 以来の設計どおり）。master 問題を混ぜるかどうかは未検討。

### 未裁定・未確認

- 実機 iPhone / iPad / Safari での確認は記録がない（Playwright の WebKit 検査のみ）。
- 既存の活用表ドリルで、iPad 横（1180×820）は最大104px、PC（1440×900）は24px、「採点」が画面外へ出る。判別モード追加の前からある問題。PC・タブレット幅に限って表を最小0.8倍まで縮めると解消するが、ドリル全体に効くため保留している。採用するかは要裁定。
- 判別モードの上部（モードタブ・表示設定の行・問い・品詞タグ）が縦に4段重なり、PC・iPad 横で表の拡大余地を圧迫している。設定の行を問いの行へまとめる案がある。
- WebKit では幅800px以上で、拡大した記録画面の scrollWidth が画面幅を超える（overflow-x:hidden のため利用者は横スクロールできない）。
- aux-289・aux-290 の一次資料確認。

### 検査（変更時に通すもの）

`npm test`、`npm run lint`、`npm run typecheck`、`npm run build`、`npm run scan:publish`、`npm run check:eol`、`check:conj-layout`（先に build が必要）、`check:conj-quiz`（Chromium・WebKit）。PR #73 時点で Node 938/938・Vitest 414/414、check:conj-quiz は各ブラウザで公開125件 2000/2000・fixture 320/320・master 80/80。

### 次回開始用の一文

> GitHub `yama-books/koten` の main を正本として、`conj/HANDOFF.md` §35〜§36 を読んでから再開する。判別モードは公開済み（出典付き実例＋代表用例125件）。微調整は既存の6段表 renderer・5テーマ・既存の丸画像・固定順の選択肢・記録画面の習熟度表示を保ち、§36 の未裁定事項は、ユーザーの判断を得てから変更する。非公開の本文や未承認の2件を公開ファイルへ入れない。

## 37. 判別モードの用例に校訂表記を追加（2026-10-05・Claude Code）

- `conj/data/conjugation-quiz-examples.json` の18件に `display`（`excerpt` / `target` / `orthography`）を追加した。画面にはこちらを表示・強調する。CHJ の原表記は `quotationExcerpt` / `originalTarget` にそのまま残す。助動詞の用例（§34 の「校訂表記8例」）と同じ考え方。
- 整える範囲は、濁点の補い・踊り字の展開・標準の歴史的仮名遣いへの統一（うへ→うゑ、をそく→おそく）と、「折る」の漢字表記（いなおらじ→いな折らじ、おられぬ→折られぬ、おらばや→折らばや）。後の2つはユーザーの判断による。
- 対象：adj-005・adj-011・adj-036・adj-083・adj-140・verb-026・verb-035・verb-046・verb-064・verb-091・verb-108・verb-121・verb-124・verb-222・verb-241・verb-267・verb-299・verb-333（主に古今・後撰・拾遺・新古今の無濁点本文）。
- `tests/unit/conj-conjugation-quiz-bank.test.ts` で、表示と原表記の差が、濁点・踊り字と、ID ごとに許可した置き換え（折→お、ゑ→へ、お→を）だけであること、対象語の出現数が変わらないことを確かめる。読込版は 20261005-11。
- 新しく濁点などを整える用例を足すときは、`display` を加え、上のテストの対象一覧と許可する置き換えを更新する。

## 38. 判別モードの選択肢を例文の左へ・助動詞の選択肢名の整理（2026-10-05・Claude Code）

ユーザーの指定による。

- 配置：選択肢｜例文（ヒントで表を出したあとは 選択肢｜例文｜表）。選択肢は文字幅に合わせた細い縦書きブロック。
  - 活用の種類：縦書きの文書と同じ順（右の列の上から下へ、次に左の列）に並べる（2026-10-06 に行優先から変更）。4つまでは2列（形容詞・形容動詞は2×2）、それより多ければ3列（動詞・助動詞は3×3）。3×3 を超えるとき（品詞をまたぐ範囲）は略称で表示する。用言は正式名でも略称でも、右から正格活用・変格活用・形容詞と形容動詞の列に分け、個数の違う列も同じ高さに割り付ける（`quizChoicePlacement`）。
  - 行も答える問題（2026-10-06）：右から 例文｜行｜種類。行の欄は並んだ種類に実在する行（`buildRowChoicesForTypes`）を7つずつの縦の列にし、種類の欄と頭を揃える。行と種類はどちらを先に答えてもよく、両方そろった時点で採点する。種類は常に略称。スマホ幅（700px以下）では表を入れると例文が9pxまで縮むため、ヒントの表はダイアログ（`#quizTableDialog`、6段表の DOM を移す）で見せる。
  - 活用形：1列×6段で、上から未然→命令。ブロックは分けたまま、高さを表の1行に合わせる（スマホは `--mobile-form-row-h`、広い画面は表の行を実測して `--quiz-form-h`）。
- 例文：表を隠している間は、表本体（6行）と選択肢の高い方まで縦に伸ばして一行で書く。一行では 11px 未満になるときだけ二行書き。低い画面では、操作ボタンが画面に残る高さまで縮める。文字は活用表ドリルより大きく（スマホ 15px・広い画面 17.5px、入りきらなければ縮める）。出典は括弧で包み、下に揃える。
- 助動詞の活用型の選択肢は括弧の注記を外して1枚にまとめる：ラ変型（ラ変型・ラ変型（伝聞・推定））、形容詞型（ク活用・シク活用）、形容動詞型（ナリ・タリ）。まとめた型のどれが正答でも正解（`auxTypeFamily`）。正答の表示も同じ名前。
- 検査：`check:conj-quiz` の選択肢の幅の条件を、細いブロックに合わせて「幅24px以上・高さ39.5px以上」に変更した。

### 要裁定（§39 で整理済み）
- 「活用表を出すか」（ヒントで表示／常に表示）と「詳しい設定」を、歯車の設定画面へまとめ、タブで分ける案。既定は「表なし・ヒントのみ」。
- 「行も答える」（行の回答方式）：既定は省略で、詳しい設定で選ばないと出題されない。習熟度に合わせて自動で出すかは要裁定。

## 39. 設定・範囲・難しさの整理（設計の合意、2026-10-06・未実装）

§38 の要裁定2件をユーザーと整理した。実装はまだしていない。以下は合意した設計と実装の順番。

### 基本の構造：3つの軸を分ける

| 軸 | 中身 | 既定 | 共有のしかた |
|---|---|---|---|
| ① 範囲 | 品詞・活用の種類・個々の助動詞 | すべて | 全モード共通（どのモードでも同じ範囲） |
| ② 形式 | 活用表ドリル／活用形を判別／活用の種類を判別 | 活用表 | 画面上のタブで切り替える |
| ③ 難しさ | 自動（段階）か手動か | 自動 | モードごと（ドリルはレベル、判別は選択肢・表のヒント・動詞の行） |

学習の道筋は「範囲を決める → 形式を選ぶ → 難しさは自動で上がる」。アレンジしたい人だけが①と③を開く。

### 画面（毎回見えるもの）

```
[範囲：助動詞 ▾]  [段階 1/4 ?]
[活用表][活用形を判別][活用の種類を判別]
  問い・例文・選択肢・ヒント・次へ
```

- 範囲のチップ：画面の「品詞」の切り替え（`#pos`）を置き換える（ユーザー承認済み）。押すと設定の「範囲」タブが開く。品詞は範囲のプリセットの1つ。先生の範囲を使用中は「範囲：中間テスト」のように名前を出す。
- 段階のバッジ：4段階で「段階 1/4」〜「段階 4/4」と表示する（内部の段階 0〜3 に1を足した数）。横に「？」ボタンを置き、押すとダイアログで「学習段階に応じた難易度で出題されます」と、次の段階に上がる条件を示す。手動にしているときはバッジを「手動」と表示する。
- カード内の「活用表 [ヒントで表示]」と「詳しい設定」の行は設定へ移す。判別モードでは、使えない「用例」チェックを出さない。

### 設定（歯車 `#settingsDialog`）のタブ

1. 範囲：プリセット（すべて／動詞／形容詞・形容動詞／助動詞）、詳しく選ぶ（活用の種類 四段〜タリ、助動詞 る・らる… をチェックで選ぶ）、先生の範囲（コード入力、使用中は名前と「解除」）
2. 難しさ：活用表ドリル［自動（既定）／手動 Lv1〜7］、判別［自動（既定）／手動：選択肢の範囲・表のヒント（ヒントで表示〈既定〉／常に表示）・動詞の行（省略／選択／入力）］、各段階で何が変わるかの一覧
3. 表示：配色
4. 記録：書き出す・読み込む・消去

学習モードの選択（`#quizMode`）は、低いスマホではタブが隠れるため「範囲」または「難しさ」タブの先頭にも残す。

### 判別の段階（自動）

| 段階 | 選択肢の範囲 | 表記 | 動詞の行 |
|---|---|---|---|
| 1/4 | 近い型 | 正式名 | 答えない |
| 2/4 | 同じ品詞 | 正式名 | 答えない |
| 3/4 | 品詞をまたぐ | 略称 | 選んで答える |
| 4/4 | 全候補 | 略称 | 選んで答える（「入力」は手動で選んだ人だけ） |

- 現行の判定（`quizMasteryStage`）：直近8問でヒントなし正解3以上・誤答1以下・5問以上→段階2/4、直近12問で9以上・誤答1以下・10問以上→3/4、直近20問で16以上・誤答2以下・18問以上→4/4。
- 行を問うときは、行の正誤も段階の判定に含める（ユーザー承認）。上下の行き来を防ぐため、上がりやすく下がりにくくする（下げるのは直近の誤答がかなり多いときだけ。閾値は実装時に決めて記録する）。
- 行の選択肢の配置は PR #82 で実装済み（§38 が最新）：右から 例文｜行｜種類。行の欄は並んだ種類に実在する行（`buildRowChoicesForTypes`）を7つずつの縦の列にし、種類の欄と頭を揃える。行と種類はどちらを先に答えてもよい。行を答えるときは種類を略称にし、スマホ幅ではヒントの表をダイアログで見せる。この配置は変えない。
- 「行だけ答える」形式は作らない。必要になったら②の形式に足す。

### 先生の範囲（配信）

- サーバーを使わず、範囲そのものを短いコード（または `…/conj/?range=…` のURL）に詰めて配る。先生側の画面で範囲を選び、コード・URL・QRを作る。生徒側は入力するか、URLを開く。
- 個人情報は扱わない。記録はこれまでどおり端末内。
- 最初は生徒がいつでも解除できる形。解除できない形にするかは後で決める。
- コードには版番号を入れ、未知の版や存在しない種類・助動詞は読み込み時に知らせて無視する。

### 実装の順番（PRを分ける）

1. 設定のタブ化、段階のバッジと「？」のダイアログ、動詞の行の「学習に合わせる」（段階3/4から自動出題）（範囲は「品詞」のまま。行の選択肢の配置は PR #82 で実装済み）
2. 範囲（①）を全モード共通に（チェックで細かく選ぶ形を含む）、画面の「品詞」を範囲のチップに置き換える。ドリルにも自動／手動を付ける
3. 先生の範囲のコードと、それを作る画面

### 次回開始用の一文

> GitHub `yama-books/koten` の main を正本として、`conj/HANDOFF.md` §36〜§39 を読んでから再開する。§39 の「実装の順番」の1から進める。既存の6段表 renderer・5テーマ・既存の丸画像・選択肢の固定順・例文の左に縦書きで並べる配置と行の欄の配置（§38、PR #82）を保ち、`check:conj-quiz`（Chromium・WebKit）と §36 の検査を通して PR にする。


## 40. §39「実装の順番」1 作業途中の停止記録（2026-10-06）

ユーザー指示によりここで一時停止する。正本は引き続き GitHub `yama-books/koten`。今回の作業は未マージで、PR #84 のブランチ `codex/conj-settings-stage-20261006` 上にある。

### 今回ここまでに実装したもの

§39「実装の順番」1 のみを対象にし、次を実装した。

- 設定（歯車）を4タブ化
  - 範囲
  - 難しさ
  - 表示
  - 記録
- 判別モードに段階バッジを追加
  - `段階 1/4`〜`段階 4/4`
  - 手動設定時は `手動`
- 段階バッジ横の `？` から説明ダイアログを開く
  - 現在の段階
  - 次段階へ上がる条件
  - 4段階の内容
- 動詞の行に `学習に合わせる` を追加
  - 段階1/4・2/4：行は答えない
  - 段階3/4・4/4：行を選んで答える
  - `入力` は手動設定時のみ
- `quizMasteryStage` に段階下降のヒステリシスを追加
  - 一度上がった段階は軽い誤答では下がらない
  - 直近8問で誤答4以上なら1段階低下
  - 直近8問で誤答6以上なら最大2段階低下
  - 行の誤答も `correct=false` として段階判定に含む
- カード内の「活用表／詳しい設定」の行は設定タブへ移した
- 判別モードでは使えない「用例」チェックを非表示にした
- 低いスマホのモード切替は、設定の「範囲」タブを開くよう維持
- CI で `check:conj-quiz` を Chromium / WebKit の両方走らせるようにした

### 今回入れていないもの（重要）

§39 の2番目にあたる「範囲」の本実装は一切進めていない。

- `#pos` の品詞セレクトはそのまま
- 品詞を「範囲：〜」チップへ置き換えていない
- 活用種類の細かいチェック選択を入れていない
- 助動詞個別選択を入れていない
- 先生の範囲コードを入れていない
- 活用表ドリルの自動／手動難易度は入れていない

「範囲」タブは器のみで、現状は画面上の既存 `#pos` を使う旨を表示している。PR #2 相当の変更は次回以降。

### PR・ブランチ

- PR: #84 `conj: 設定タブと学習段階の自動調整を追加`
- branch: `codex/conj-settings-stage-20261006`
- base: `main`
- main 基準: `5e2dad7d832c2ec1457c2b821e520e6aa1fd2092`

PR差分は現時点で8ファイルだけ。

- `.github/workflows/ci.yml`
- `conj/conj-quiz-engine.mjs`
- `conj/conj-quiz-ui.css`
- `conj/conj-quiz-ui.js`
- `conj/index.html`
- `tests/unit/conj-quiz-integration.test.ts`
- `tests/unit/conj-record-screen.test.ts`
- `tools/conj-quiz-check/index.ts`

### 作業中に判明して直した点

1. 保存済み `choiceScope=near` を自動設定へ勝手に戻してしまう互換処理を修正し、手動 `near` を保持するようにした。
2. 低いスマホの `#openQuizModes` から設定を開いたとき、タブ化後に `#quizMode` が見えない問題を修正し、「範囲」タブを開くようにした。
3. Chromium の `check:conj-quiz` で 360×640 にて段階バッジ追加分だけ上部が高くなり、活用形判別の例文がボタンに重なる回帰を検出した。
   - 失敗内容:
     - `form 百敷や古き軒端の: sentence under a button`
     - `form 百敷や古き軒端の: sentence outside its box`
   - そのためスマホ幅では段階バッジと `？` だけ小型化し、既存ツールバーの高さ内に収める修正を追加した。
   - 活用表・例文・選択肢の既存レイアウト規則そのものは変更していない。

### 検査の途中経過

§36 の検査一式を GitHub Actions で実行している。

確認済み成功:
- `check:eol`
- `npm ci`
- `typecheck`
- `lint`
- `npm test`
- `data:check`
- `build`
- vintage-kana health check
- Playwright Chromium / WebKit のインストール
- `check:font`
- `check:font-assets`
- `check:font-weight`
- `check:overflow`
  - 1800/1800 合格
- `check:conj-layout`
  - 違反0、全件合格

途中で一度 `npm test` が百人一首側 `history-motion.ts` の `window is not defined` で失敗したが、同一コミットの再実行では通常テスト群が全件通過したため、今回の conj 差分とは無関係な一時的失敗とみている。

`check:conj-quiz` Chromium は一度 360×640 のレイアウト回帰を検出し、その後バッジ小型化修正を入れた。最新CIで再検査中。

### 停止時点の最新コミット

- `7190805d6b798a1e553fb7064df4963a51f0815e`
  - `fix(conj): keep stage badge within compact toolbar height`

このコミットに対する最新CI:
- run: `37344028280`
- 停止時点では `check:overflow` 実行中
- Chromium / WebKit の `check:conj-quiz` はまだ最新コミットでは完了していない

### 再開時に最初にすること

1. PR #84 / branch `codex/conj-settings-stage-20261006` の最新CI `37344028280` を確認する。
2. `check:conj-quiz` Chromium が通っているか確認。
3. 続く WebKit の `check:conj-quiz -- --webkit` が通っているか確認。
4. `scan:publish` まで含め CI 全体が緑なら、差分8ファイルに範囲UI変更が混じっていないことを再確認する。
5. HANDOFF のこの節に最終検査結果・最終コミット・PR状態を追記する。
6. 今回は §39 の1だけなので、PR #84 を完成させたら次回は §39 の2「範囲を全モード共通にし、品詞を範囲チップへ置換」へ進む。

### 再開用の一文

> GitHub `yama-books/koten` の PR #84（branch `codex/conj-settings-stage-20261006`）から再開。まず `conj/HANDOFF.md` §40 を読み、最新CI run `37344028280` の結果を確認する。今回の範囲は §39「実装の順番」1だけで、範囲チップ等の2番目のPRは混ぜない。Chromium / WebKit の `check:conj-quiz` と §36 の検査がすべて緑になってから、HANDOFF に最終結果を追記してPR #84 を完成させる。


### 2026-10-06 再開後の追加記録（ChatGPT）

ユーザー指示の作業単位1から再開し、ここで一度区切る。

#### 作業単位1: 状態確認

- PR #84 は open / mergeable。
- base: `main`
- branch: `codex/conj-settings-stage-20261006`
- 再開時の PR head: `e3c41bdae3b05643d7f332972e162350b21fcede`
  - `docs(conj): record PR 84 pause point`
- `main...PR #84` は再開時点で 15 commits ahead / 0 behind。
- PR差分は9ファイル。
  - `.github/workflows/ci.yml`
  - `conj/HANDOFF.md`
  - `conj/conj-quiz-engine.mjs`
  - `conj/conj-quiz-ui.css`
  - `conj/conj-quiz-ui.js`
  - `conj/index.html`
  - `tests/unit/conj-quiz-integration.test.ts`
  - `tests/unit/conj-record-screen.test.ts`
  - `tools/conj-quiz-check/index.ts`
- §39「実装の順番」2以降の範囲UI変更は、この再開作業では追加していない。

#### 作業単位2: Chromium `check:conj-quiz`

停止記録にあった CI run `37344028280`（commit `7190805d6b798a1e553fb7064df4963a51f0815e`）は、その後完了し Chromium で失敗していた。

失敗は 360×640 の master sentence/action sweep の2件だけ。

- `form 心あてに折らばや: sentence outside its box`
- `type わが袖は潮干にみ: sentence outside its box`

以前の `sentence under a button` は消えており、残っていたのは縦書き文字の実描画領域が `#exampleText` の矩形から出る判定だけだった。

原因を `fitExampleText()` の収まり判定に絞った。従来は `scrollHeight / scrollWidth` だけを見ていたため、縦書きフォントの実際の文字矩形が上下にはみ出しても縮小が止まることがあった。

最小修正として、`Range#getClientRects()` で文字の実描画矩形も確認し、矩形が枠外なら従来と同じ0.5px刻みの縮小を続けるようにした。

- 修正 commit: `18b3b0dc14b321907e6a9f8dbdd8eb5857a8b0ae`
- message: `fix(conj): fit vertical quiz text by rendered bounds`
- 変更ファイル: `conj/index.html` の `fitExampleText()` のみ
- 6段活用表、選択肢配置、行の配置、スマホの表ダイアログは変更していない。

この修正 commit の CI:

- run: `37345799884`
- 記録時点では `check:overflow` 実行中。
- `check:eol` / `npm ci` / `typecheck` / `lint` / `npm test` / `data:check` / `build` / vintage-kana health check / Playwright install / `check:font` / `check:font-assets` / `check:font-weight` は成功済み。
- Chromium `check:conj-quiz` はまだ未実行。
- WebKit `check:conj-quiz -- --webkit` もまだ未実行。

#### 次回の開始点

1. PR #84 の最新headを確認する。
2. code commit `18b3b0dc14b321907e6a9f8dbdd8eb5857a8b0ae` に対する CI run `37345799884` の Chromium `check:conj-quiz` 結果を最初に確認する。
3. Chromium成功なら、コードを変えず作業単位3の WebKit へ進む。
4. Chromium失敗なら、その失敗だけを切り分ける。複数の推測修正をまとめて入れない。
5. §39「実装の順番」2以降には進まない。



### 2026-10-06 現在地確認・停止記録（ChatGPT）

ユーザー指示により、GitHub 上の最新正本を確認し、ここで停止する。コード変更・§39「実装の順番」2以降への着手は行わない。

#### PR #84 の現在地

- PR: #84 `conj: 設定タブと学習段階の自動調整を追加`
- 状態: **open / mergeable / not merged**
- branch: `codex/conj-settings-stage-20261006`
- base: `main`
- 確認時 head: `85f9ad47f75a062e1aa54417ef4e80aab5ef8571`
  - message: `fix(conj): refit quiz text after layout settles`

前回の引継ぎ記録 `2337121f24bcda035ec4b62ede3e52582d602e6d` 以降にも、Chromium 360×640 の縦書き例文 overflow を収束させるための小刻みな修正・revert・診断が行われている。

主な追加コミット:
- `8f839727e967349c361ce810eeb06239104e931c` — `fix(conj): inset vertical quiz text on phones`
- `c50620aab7c433f70e5257a7cb13dde731ebe535` — `revert(conj): keep phone quiz text box unchanged`
- `2f32591f97437cf93a03655e947a3dd4419cd6dc` — `fix(conj): allow final quiz text fit below 9px`
- `9d1a81cc4801bf4efcffe6ff1b4c9af07b3419f9` — `test(conj): report quiz overflow geometry`
- `ea097c874e6085641fb525c9a8649bca1a235f42` — `revert(conj): keep established quiz text floor`
- `85f9ad47f75a062e1aa54417ef4e80aab5ef8571` — `fix(conj): refit quiz text after layout settles`

#### 最新CI

head `85f9ad47f75a062e1aa54417ef4e80aab5ef8571` に対する GitHub Actions:

- run: `37351083529`
- workflow: `CI`
- verify job: **success**
- CI全体: **success**

成功を確認した工程:
- `check:eol`
- `npm ci`
- `typecheck`
- `lint`
- `npm test`
- `data:check`
- `build`
- vintage-kana health check
- Playwright Chromium / WebKit install
- `check:font`
- `check:font-assets`
- `check:font-weight`
- `check:overflow`
- `check:conj-layout`
- Chromium `check:conj-quiz`
- WebKit `check:conj-quiz -- --webkit`
- `check:vintage-kana-record`
- `scan:publish`

したがって、前回未確定だった Chromium / WebKit の `check:conj-quiz` は、最新 head では**両方とも成功**している。

#### 停止位置

- §39「実装の順番」1の実装について、最新CIは全緑。
- ただし PR #84 はまだ **open / not merged**。
- この確認ではPR差分9ファイルの最終スコープ監査や merge は行っていない。
- §39「実装の順番」2「範囲を全モード共通にし、品詞を範囲チップへ置換」には進んでいない。

#### 次回の最小開始点

1. PR #84 の head が本記録以降に動いていないか確認。
2. 最新CIが引き続き success であることを確認。
3. PR #84 の差分9ファイルについて、§39「実装の順番」2以降の変更が混入していないことだけ最終監査する。
4. 問題がなければ PR #84 を完成・mergeする。
5. merge後に main / CI / HANDOFF を記録してから、別PRとして §39「実装の順番」2へ進む。

## 41. PR #84 merge後確認と §39「実装の順番」2 着手前の停止記録（2026-10-06・ChatGPT）

ユーザー指示により、ここで一時停止する。正本は GitHub `yama-books/koten` の `main`。ローカルは参照していない。

### 1. PR #84 の merge 完了を確認

PR #84 `conj: 設定タブと学習段階の自動調整を追加` は merge 済み。

- merge commit: `d600d08d73920521ccb8facff268855482b3fb71`
- 現在の `main` HEAD: `d600d08d73920521ccb8facff268855482b3fb71`
- PR #84 最終 head: `51986b555233be06a7ed985fd0f57c6d9376ddcc`

GitHub 上の最近の commit 一覧でも、`d600d08...` が最新であることを確認した。

### 2. merge後 CI / Pages の確認

引継ぎで指定されていた run を確認した。

#### Deploy Pages

- run: `37355644668`
- build job: **success**
- deploy job: **success**

したがって PR #84 merge 後の Pages 配備は完了している。

#### main CI

- run: `37355644741`
- GitHub connector で確認した時点では verify job はまだ `in_progress` を返した。
- その時点までの成功:
  - `check:eol`
  - `npm ci`
  - `typecheck`
  - `lint`
  - `npm test`
  - `data:check`
  - `build`
  - vintage-kana health check
  - Playwright Chromium / WebKit install
  - `check:font`
  - `check:font-assets`
  - `check:font-weight`
- 取得時点では `check:overflow` が `in_progress`、それ以降は pending だった。

この run は connector 側が途中状態を返しているため、次回開始時に **run 37355644741 の最終結果だけ再確認する**。PR head `85f9ad...` に対する CI run `37351083529` は既に全項目 success 済みで、Chromium / WebKit の `check:conj-quiz` も成功していることは §40 に記録済み。

### 3. §39「実装の順番」2のために読み取った現行依存

コード変更はしていない。`#pos` の参照と、範囲・保存・記録・判別モードへの依存だけを GitHub `main` 上で調査した。

#### `#pos` の直接参照

`conj/index.html`

- `pool()`
  - `#pos` の値で table drill の `items` を `all / verb / adj / adjv / aux` に絞る。
- `usingCommonLevel()`
  - `#pos === "all"` かどうかで共通 Lv を使う。
- `currentNonAuxLevel()`
  - current が無いとき `#pos` を fallback に使う。
- `#pos.onchange`
  - `updateLevelUI()` と `nextQuestion()` を呼ぶ。
- `updateLevelUI()`
  - `#pos` に対応する Lv1〜7 のメーターだけ表示する。

`conj/conj-quiz-ui.js`

- `nextQuizQuestion()`
  - `#pos` を読み、
    - 公開済み判別用例 `quizRecords`
    - master 由来の練習問題 `quizMasterPractice`
    の両方を品詞で絞る。
- 判別モードの習熟段階は、実際に選ばれた問題の `partOfSpeech` を使って算出する。

したがって、`#pos` は現在 **table drill と判別2モードの共通フィルタの実体**になっている。

### 4. 保存・記録との関係

#### 学習記録

学習記録本体の保存キーは `katsuyoProtoV37`。

- table drill:
  - `stats.byPos`
  - `stats.byForm`
  - `stats.slots`
- 判別:
  - `stats.quiz.events`
  - `stats.quiz.totals.byPos`
  - `stats.quiz.totals.byItem`
  - `stats.quiz.totals.byCell`

これらは **出題範囲そのものを保存していない**。範囲を細分化しても、既存の回答履歴・itemId・cell 集計を壊す必要はない。

#### 判別の設定

`conjQuizPreferences` に保存しているのは現在、

- `choiceScope`
- `supportLevel`
- `rowMode`

のみ。

`#pos` は localStorage に保存されていない。

#### 活用表ドリルの Lv1〜7

`allLevel / verbLevel / adjLevel / adjvLevel / auxLevel` は現状 JS の変数で、初期値はすべて Lv4。localStorage には保存していない。

このため、§39 作業2で「ドリル 自動／手動」を追加するときは、既存記録データ `katsuyoProtoV37` の形式を変更せず、**難しさの設定は別の preference として持つ方が安全**。

### 5. URL / 初期化処理

現行 `conj/index.html` には、範囲を `URLSearchParams` や `location.search` から読み込む処理は確認できなかった。

先生の範囲 URL / code は §39「実装の順番」3 の領域なので、作業2では入れない。

### 6. 現行データから確認した範囲候補

`conj/index.html` の `items` は 130件。

- 動詞: 90
- 形容詞: 11
- 形容動詞: 1
- 助動詞: 28

現行 master に存在する主な活用種類:

- 動詞:
  - 四段
  - 上一段
  - 上二段
  - 下一段
  - 下二段
  - カ変
  - サ変
  - ナ変
  - ラ変
  - 実データ上は各行別 canonical type を持つ
- 形容詞:
  - ク活用
  - シク活用
- 形容動詞:
  - ナリ活用
- 助動詞:
  - 28語
  - `る / らる / す / さす / しむ / ず / む / むず / じ / まし / まほし / き / けり / つ / ぬ / たり / り / けむ / らむ / べし / まじ / らし / めり / なり（伝聞・推定） / なり（断定） / たり（断定） / たし / ごとし`

注意: `なり` と `たり` は同一表記でも itemId / 用法が別なので、範囲モデルで単純に lemma 文字列だけをキーにすると衝突する。**個々の助動詞選択は itemId を正本キーにする必要がある。**

### 7. 範囲データモデルについて、ここまでで固まった方針

まだ実装しない。次回、最終設計を確定してから UI に進む。

現時点で安全と判断できる方針:

- `#pos` の DOM 値を正本にし続けず、独立した `rangeSelection` を1つ持つ。
- 全モードが同じ `rangeSelection` を参照する。
- プリセットはデータの省略形として扱い、内部では最終的に同じ選択集合へ展開する。
- 個々の助動詞は lemma ではなく既存の `item.id` で識別する。
- 活用種類は canonical kind を直接保存するより、
  - UI上の「四段」「上二段」等の family 選択
  - 実データ上の row 付き canonical kind
  を分離する必要がある。
  例: 「四段」を選んだら `カ行四段活用 / ハ行四段活用 / ...` をまとめて対象にする。
- 既存の `stats` / `stats.quiz` は変更しない。
- 範囲 preference は学習記録とは別保存にする。
- 未知の id / kind が保存されていても読み込み時に無視せず、警告可能な形にする余地を残す（§39 作業3の versioned code と整合させる）。

### 8. まだ未決の点

次回、実装前にここだけ決める。

1. `rangeSelection` の保存 schema
   - version
   - preset
   - verb families / adjective families
   - auxiliary item IDs
   の最小構成。
2. 「形容詞・形容動詞」プリセットを1つのプリセットとして持つ一方、詳細チェックでは `ク / シク / ナリ / タリ` をどの粒度で見せるか。
3. 助動詞の「たり」が
   - 完了・存続 `tari_comp_aux`
   - 断定 `tari_assert_aux`
   の2つあるため、表示名に識別情報を付けるか。
   `なり` も同様。
4. 活用表ドリルの「自動」の段階判定を、
   - 既存の table drill 履歴から新しく算出するか
   - 既存 Lv を初期手動値として扱い、自動は別ロジックにするか。
5. `#pos` を即削除せず、一時的な互換レイヤーとして hidden select で残すかどうか。

### 9. 触っていないもの

- 範囲 UI
- 範囲 preference の保存
- 出題フィルタ
- 活用表ドリルの自動／手動
- 先生の範囲 code / URL / QR
- `fitExampleText()`
- 6段活用表 renderer
- 5テーマ
- 丸画像
- 判別の選択肢配置
- 行の配置
- 記録画面

### 次回開始用

> GitHub `yama-books/koten` の `main` を正本として、`conj/HANDOFF.md` §39〜§41 を読む。まず main CI run `37355644741` の最終結果だけ再確認する。Pages run `37355644668` は build/deploy とも success 確認済み。PR #84 は merge 済みで main HEAD は `d600d08d73920521ccb8facff268855482b3fb71`。§39「実装の順番」2はまだコード変更していない。§41 の依存調査を再実施せず、未決5点だけ詰めて `rangeSelection` の versioned 保存 schema を先に確定する。その後、保存 → フィルタ → UI の順に小さく実装する。§39 の3（先生用 code / URL / QR）には進まない。



## 42. §39 作業2「範囲」未決5点の確定・実装前停止記録（2026-10-06・ChatGPT）

ユーザー指示により、§41 の未決5点をここで確定し、**コード実装へ入る前に停止する**。正本は GitHub `yama-books/koten` の `main`。ローカルは参照していない。

### 0. main / CI の再確認

§41 で途中確認だった main CI run `37355644741` は最終的に **completed / success**。

- 対象 commit: `d600d08d73920521ccb8facff268855482b3fb71`
- workflow: `CI`
- conclusion: `success`

現在の `main` HEAD は本節追記前 `1337c4fdf0fac077b08199eb57e4fd7a16b66c64` で、§41 以後にコード変更は入っていなかった。

### 1. `rangeSelection` の保存 schema を確定

範囲 preference は学習記録 `katsuyoProtoV37` と分離し、独立した versioned preference とする。

保存キーの予定:
- `conjRangePreferences`

schema v1:

```json
{
  "version": 1,
  "preset": "all",
  "verbFamilies": [],
  "adjectiveFamilies": [],
  "auxiliaryItemIds": []
}
```

`preset`:
- `all`
- `verb`
- `adjective`（形容詞＋形容動詞）
- `aux`
- `custom`

プリセットはUI上の省略形で、読み込み後は必ず次の選択集合へ展開して同じフィルタ関数を通す。

`verbFamilies` の canonical family:
- `yodan`
- `kami_ichidan`
- `kami_nidan`
- `shimo_ichidan`
- `shimo_nidan`
- `ka_hen`
- `sa_hen`
- `na_hen`
- `ra_hen`

行（カ行・ハ行等）は範囲指定には含めない。「四段」を選べば各行の四段活用をまとめて対象にする。

`adjectiveFamilies`:
- `ku`
- `shiku`
- `nari`
- `tari`

`auxiliaryItemIds`:
- 既存 `item.id` を正本キーにする。
- lemma文字列はキーにしない。
- 将来未知IDが混じった場合に検出できる形を維持する。

preset 選択時も内部ではこの3配列へ展開し、出題側は `preset` ではなく展開済み集合だけを見る。custom のときだけユーザーのチェック状態をそのまま3配列へ保存する。

### 2. 「形容詞・形容動詞」の詳細粒度を確定

プリセットは **「形容詞・形容動詞」1つ**のまま。

「詳しく選ぶ」では4チェックに分ける。

- ク活用
- シク活用
- ナリ活用
- タリ活用

形容詞と形容動詞をUI上で別プリセットへ増やさない。詳細選択だけで4系列を個別に絞れるようにする。

現行の埋め込み形容動詞はナリ活用1件だが、起動後に `adjv-runtime-adapter.js` からナリ／タリ両系列の table item が追加されるため、この4系列を範囲モデルの正規形とする。

### 3. 同形の助動詞表示名を確定

個別助動詞の選択UIでは同形衝突を必ず表示上で区別する。

- `nari_hearsay_aux` → **なり（伝聞・推定）**
- `nari_assert_aux` → **なり（断定）**
- `tari_comp_aux` → **たり（完了・存続）**
- `tari_assert_aux` → **たり（断定）**

内部キーは上記の既存 `item.id`。表示名を保存キーには使わない。

### 4. 活用表ドリルの「自動」難易度を確定

**既存の table drill 履歴から新しく算出する方式**を採用する。

- 既存の `allLevel / verbLevel / adjLevel / adjvLevel / auxLevel` を「自動の初期値」として流用しない。
- 自動時は `katsuyoProtoV37.stats.slots` 相当の既存マス別履歴だけを使う。
- 判別モードの `stats.quiz` は、活用表ドリルの自動Lvには混ぜない。
- 現在の `rangeSelection` に含まれる item の slot だけを集計する。
- 学習記録 schema 自体は変更しない。

実装時の算出契約:

1. 選択範囲の各 slot について `c + w > 0` のものを既習slotとする。
2. `accuracy = correct / attempts`。
3. `coverage = min(1, triedDistinctSlots / min(totalSelectableSlots, 24))`。
4. `mastery = accuracy * coverage`。
5. `mastery` を次で Lv1〜7 へ写像する。

- Lv1: 0.18 未満
- Lv2: 0.18 以上 0.32 未満
- Lv3: 0.32 以上 0.48 未満
- Lv4: 0.48 以上 0.64 未満
- Lv5: 0.64 以上 0.78 未満
- Lv6: 0.78 以上 0.90 未満
- Lv7: 0.90 以上

履歴0件は Lv1。

狭い範囲ではその範囲の全slotを学べば coverage=1 まで上がる。広い範囲では24個の異なるslotを一つの「十分な観測量」の上限として扱い、全130項目を一巡しないと難易度が上がらない設計にはしない。

手動時の Lv1〜7 は別 preference とし、学習記録には入れない。保存キーは `conjTablePreferences` を予定し、少なくとも `mode: "auto" | "manual"` と `manualLevel` を持たせる。

### 5. `#pos` の扱いを確定

作業2では **即削除しない**。一時的な互換レイヤーとして hidden で残す。

ただし、実装後の正本は `rangeSelection`。

- table drill の `pool()`
- 判別2モードの eligible filtering
- 難易度表示
- 範囲チップ表示

はすべて `rangeSelection` から判定する。

`#pos` は旧DOM依存・旧テストの移行を安全にするためだけに残し、出題範囲の正本としては使わない。

同期規則:
- `all / verb / adjective / aux` の単純プリセットに一致するときだけ、対応する旧値へ同期する。
- `adjective` は旧selectに単一対応値がないため、互換値は `all` とする。
- `custom` も互換値は `all`。
- 新コードで `#pos` を読んで範囲判定する処理は残さない。

旧 `#pos` は、作業2のテストと次段階の先生用範囲コードまで安定した後に削除候補とする。

### 6. 次セッションの実装順

設計の再検討はしない。次は小さく以下の順で進める。

1. `rangeSelection` の normalize / load / save と family 判定関数を追加。
2. table drill の `pool()` を共通 range filter へ切り替える。
3. 判別2モードも同じ range filter へ切り替える。
4. 設定「範囲」タブへプリセット＋詳細チェックを追加。
5. 画面上の「品詞」selectを範囲チップへ置換し、`#pos` は hidden compatibility にする。
6. 活用表ドリルの自動／手動 preference と上記自動Lv算出を接続。
7. unit / Chromium / WebKit / §36 の回帰検査。
8. HANDOFFへ結果を記録して停止。

§39 作業3（先生用 code / URL / QR）へは進まない。

### 7. 今回触っていないもの

- `conj/index.html` のコード
- `conj/conj-quiz-ui.js`
- テスト
- 範囲UI
- localStorage の新キー
- 出題フィルタ
- 活用表ドリルの自動Lv
- 先生用 code / URL / QR
- Pages

**今回の変更は本HANDOFFへの設計記録だけ。**

### 再開用の一文

> GitHub `yama-books/koten` の `main` を正本とし、`conj/HANDOFF.md` §41〜§42 から再開する。§41の調査をやり直さず、§42で確定した rangeSelection schema、4系列、なり／たり表示名、table drill自動Lv算出、hidden #pos互換方針をそのまま実装する。最初は normalize/load/save と共通 range filter だけを実装・検証し、区切りごとにHANDOFFへ記録する。§39作業3には進まない。


## 43. §42 range core 実装チェックポイント・停止記録（2026-10-06・ChatGPT）

ユーザー指示により、ここで新規実装を停止する。正本は GitHub `yama-books/koten`。ローカルは参照していない。

### 1. 現在の branch / PR

- branch: `codex/conj-range-core-20261006`
- draft PR: **#85 `conj: 共通範囲フィルタの基盤を追加`**
- base: `main`
- 実装停止直前の code/test head:
  - `799c1411dcfe9164a1b226248911b09f61dce541`
  - `test(conj): allow unused canonical range families`
- `main` との差分は4ファイルのみ。
  - `conj/conj-range.js` 新規
  - `conj/index.html`
  - `conj/conj-quiz-ui.js`
  - `tests/unit/conj-range.test.ts`
- UI本体・自動Lv・先生用URL/QR・Pagesには進んでいない。
- PRは **draft / not merged** のまま。

### 2. 今回実装したもの

§42「次セッションの実装順」のうち、基盤1〜3を実装した。

#### 2-1. rangeSelection normalize / load / save

新規 `conj/conj-range.js` に以下を実装。

- 保存キー: `conjRangePreferences`
- schema version: 1
- preset:
  - `all`
  - `verb`
  - `adjective`
  - `aux`
  - `custom`
- verb family:
  - `yodan`
  - `kami_ichidan`
  - `kami_nidan`
  - `shimo_ichidan`
  - `shimo_nidan`
  - `ka_hen`
  - `sa_hen`
  - `na_hen`
  - `ra_hen`
- adjective family:
  - `ku`
  - `shiku`
  - `nari`
  - `tari`
- 助動詞は既存 `item.id` を正本キーにする。
- custom に未知の助動詞IDが入っていても normalize 時に勝手に消さず、diagnostics で検出可能にした。
- `なり／たり` の同形語も item.id 単位で独立してフィルタできる。
- 旧 `#pos` から rangeSelection を作る互換 bridge を追加。
- 新しい出題フィルタの正本は rangeSelection。

#### 2-2. table drill の共通 range filter 化

`conj/index.html` の `pool()` を、旧 `#pos` 値による直接判定から

- `ConjRange.filterItems(rangeSelection, items)`

へ切り替えた。

旧 `#pos` の onchange は暫定互換として残し、変更時に rangeSelection を更新する。したがって、現UIはまだ旧selectだが、**出題範囲判定そのものは #pos を正本にしていない**。

#### 2-3. 判別2モードの共通 range filter 化

`conj/conj-quiz-ui.js` の

- 活用形
- 活用種類

の eligible filtering を、旧 `#pos` / 品詞ラベル比較から同じ rangeSelection 判定へ切り替えた。

公開済み `quizRecords` と master practice の両方が同じ `quizEntryMatchesRange()` を通る。

### 3. テスト

新規 `tests/unit/conj-range.test.ts` を追加。

確認対象:

- preset all の展開
- 動詞 family 判定
- ク／シク／ナリ／タリ判定
- custom range の共通フィルタ
- `なり（伝聞・推定）／なり（断定）`
- `たり（完了・存続）／たり（断定）`
  の item.id 分離
- malformed storage の normalize
- 未知 auxiliary item id の保持・diagnostics
- load/save round trip
- legacy `#pos` bridge
- 現在の埋め込み drill item が preset all で全件分類・通過すること

途中 commit `237500bd0996ea1e03d6a690ac3b3895cdb427aa` では、テスト側が「canonical 9 family 全てが現データに必ず存在する」と過剰に要求し、現埋め込みデータに下一段項目がないため1件失敗した。

これは実装不具合ではない。テストを

- 「現データに存在する全動詞が canonical family のいずれかに分類できる」
- 「preset all で現 item 全件が通る」

という正しい条件へ修正した。最終 head `799c1411...` では `npm test` は success。

### 4. CI 停止時点

最終 head `799c1411dcfe9164a1b226248911b09f61dce541`:

#### push run `37362939961`

停止時点:
- `check:eol` success
- `npm ci` success
- `typecheck` success
- `lint` success
- `npm test` success
- `data:check` success
- `build` success
- vintage-kana health check success
- Playwright Chromium / WebKit install success
- `check:font` success
- `check:font-assets` success
- `check:font-weight` success
- `check:overflow` success
- `check:conj-layout` success
- Chromium `check:conj-quiz` は **実行中**
- WebKit はその後に pending

#### PR run `37362945712`

停止時点:
- `npm test` を含む build 前半は success
- `check:overflow` 実行中

参考として、同じ実装コードを含む一つ前の head `b9ea876571796493bb82682da0a5541ec6255f13` の push run `37362401901` では、

- `check:overflow` success
- `check:conj-layout` success
- Chromium `check:conj-quiz` success
- WebKit `check:conj-quiz -- --webkit` は停止時点で実行中

まで確認済み。

`b9ea8765...` から最終 `799c1411...` までの変更は **`tests/unit/conj-range.test.ts` のテスト追加・修正だけ**で、実装コードは変更していない。

### 5. 進捗率

§42 の「作業2」全体を100%とした現在の実装進捗は、**約45%** と見積もる。

完了:
1. rangeSelection normalize / load / save + family 判定
2. table drill 共通 range filter
3. 判別2モード共通 range filter
8. HANDOFF 停止記録

部分完了:
7. unit / Chromium / WebKit / 回帰検査
   - unit は緑
   - Chromium は一つ前の同一実装コード head で緑
   - 最終headのフルCIは実行途中
   - WebKit 最終確認は未完

未着手:
4. 設定「範囲」タブのプリセット＋詳細チェックUI
5. 画面の品詞select → 範囲チップ、`#pos` hidden compatibility 化
6. 活用表ドリル自動／手動 preference と自動Lv算出

UI・自動Lvが残っており、ここからが利用者に見える実装の後半なので、単純な「3/8=37.5%」よりは基盤実装分を重く評価しつつ、過大評価しない **45%** を採用する。

### 6. 次回の最小開始点

設計の再検討はしない。

1. PR #85 / branch `codex/conj-range-core-20261006` の head を確認。
2. 最終 head `799c1411...` の CI run
   - push `37362939961`
   - PR `37362945712`
   の最終結果を確認。
3. Chromium / WebKit が緑なら、基盤1〜3は固定して触り直さない。
4. CI失敗なら、その失敗だけを切り分ける。
5. 次の新規実装は §42 の4:
   - 設定「範囲」タブへプリセット＋詳細チェック
   から開始する。
6. §39 作業3（先生用 code / URL / QR）には進まない。
7. PR #85 は draft のまま。今回の停止時点では merge / Pages反映をしない。

### 再開用の一文

> GitHub `yama-books/koten` の draft PR #85、branch `codex/conj-range-core-20261006`、`conj/HANDOFF.md` §43 から再開する。設計やrange coreをやり直さず、まず最終headのCIを確認する。緑なら §42実装順4「設定『範囲』タブのプリセット＋詳細チェックUI」へ進む。現在の§42作業2全体進捗は約45%。§39作業3には進まない。


## 44. §42 作業2 完了（範囲UI・範囲チップ・ドリル自動／手動）（2026-10-07・Claude Code）

§42 実装順 4〜6 を PR #85（draft のまま）に実装した。設計は §42 のまま、再設計していない。

### 実装
- 範囲タブ（`conj/index.html`）：プリセット radio（すべて／動詞／形容詞・形容動詞／助動詞）と「詳しく選ぶ」（動詞9系列・ク/シク/ナリ/タリ・助動詞は item.id ごと）。助動詞は静的データなので起動時に一覧を作る。同形4語は §42-3 の表示名。プリセット選択でチェックを展開、チェック編集で custom。保存後に現在のモードで新しい問題を出す。全部外す操作は直前の範囲を保ち「範囲を1つ以上選んでください」と表示。
- 範囲チップ：`#rangeChip`（「範囲：すべて」等）が品詞 select の位置に入り、押すと設定の範囲タブを開く。`.pos-control` と `#pos` は hidden のまま互換ブリッジとして残す（§42-5 の同期規則どおり）。用例チェックは据え置き。
- 難しさタブ：活用表ドリル「自動（既定）／手動」と手動 Lv1〜7。有効Lvは `levelForPos()` 一箇所から取り出す。自動は `ConjRange.autoTableLevel(slotStats, keys)`（§42-4 の式そのまま・純関数）。ツールバーのスライダーは廃止し、`Lv3（自動）`／`Lv3（手動）` を読み取り専用で表示（判別モードでは `#levelMeters` ごと非表示）。
- `conj/conj-range.js` に autoTableLevel / 表示設定の load・save / presetLabel / auxLabel を追加。
- 保存キー：`conjRangePreferences`（既存）、`conjTablePreferences` = `{version:1, mode, manualLevel}`（新規）。`katsuyoProtoV37` は変更なし。
- テスト：`tests/unit/conj-range.test.ts` に自動Lvの単体を追加。`conj-record-screen.test.ts` の2か所（hidden の品詞 label／rangeChip／refreshAfterRecordChange の正規表現）を最小更新。`tools/conj-quiz-check/index.ts` は `selectOption('#pos',…)` を hidden ブリッジの change を起こす `setPos()` に置換。

### ローカル確認
- `npm test` 36 files / 431 tests pass、`npm run lint`・`typecheck`・`build`・`check:eol`（違反0）・`scan:publish`（違反0）すべて exit 0。
- `npm run check:conj-quiz -- --smoke`（Chromium）exit 0。
- 一時スクリプトで 360px・珈琲／墨テーマを確認：横スクロールなし（scrollWidth 360）、チップ表示・プリセット→custom・空選択メッセージ・手動Lv保存を確認。スクリプトは削除済み。

### CI に任せるもの
- フル `check:conj-quiz`（Chromium／WebKit）、`check:conj-layout`。ローカルでは実行していない。

### 未着手
- §39 作業3（先生用 code／URL／QR）。`#pos` の削除は先生用範囲コードが安定した後。

## 45. 設定の整理（2026-10-07・Claude Code）

- 範囲の「詳しく選ぶ」に「すべて選ぶ／すべて外す」を追加。全部外した状態は保存せず、1つ以上選んだ時点で反映する。
- 「学習に合わせる」を「習熟度に合わせる」に変更。
- 難しさタブを「活用表ドリルの難しさ」「判別（活用形・活用の種類）＝活用表のヒント」「活用の種類の判別＝選択肢・動詞の行・段階の一覧」に分け、各項目が何を変えるかの説明を付けた。モードを切り替えなくても全項目を設定できる。
- 動詞の行の「入力」を廃止。以前に保存した「入力」は「選んで答える」として扱う（`rowModeForMasteryStage`・設定の読み込み）。
- 自動のときに手動レベルの欄が見えていた不具合を修正。
- 確認：`npm test`、`check:conj-quiz -- --smoke`（Chromium）。全画面サイズと WebKit は CI。

## 46. ステージ表記と色分けバッジ（2026-10-07・Claude Code）

- 「段階」を「ステージ1〜4」に改称。出題画面のバッジは「ステージ 1/4」。「？」の説明と設定の一覧は、番号や「1/4」をやめ、冒頭に色分けしたバッジ「ステージ1」〜「ステージ4」を置く。
- 色は4色（`--stage-c1`〜`--stage-c4`、`conj-quiz-ui.css`）。活用表ドリルのレベルバッジ（`#tableLevelBadge`、`data-level`）も同じ並びで、Lv1・3・5・7 がステージ1〜4の色、Lv2・4・6 はその中間色（`color-mix`）。手動のときの出題画面のバッジは無彩色のまま。

## 47. 終止形を答える・ひらがな解答・「漢字不可」バッジ（2026-10-15・ChatGPT）

### 作業正本
- GitHub `yama-books/koten` / `main` を読み取り正本とし、実装は branch `codex/conj-lemma-input-20261015` で進める。
- draft PR: https://github.com/yama-books/koten/pull/105
- **未マージ・公開未反映**。既存公開URLにはこの変更は出ていない。

### 実装済み
- 既存の「活用表／活用形判別／活用種類判別」に加え、4番目「終止形を答える」を追加。解答は自由入力＋「採点」ボタンまたは日本語変換確定後の Enter。
- ひらがな歴史的仮名遣いと完全な漢字交じり終止形の両方を認める（例 `恋ふ／こふ`、`思ふ／おもふ`）。普通の語の漢字語幹だけは不正解。
- **漢字不可条件**：終止形見出しの漢字部分に目に見える活用語尾がなく、歴史的仮名の読みだけが終止形を特定できる語。現行130語では `来（く）` と `寝（ぬ）` の2語。いずれも「来」「寝」は不可、「く」「ぬ」は正解。出題時、入力欄の見出し横に **「漢字不可」バッジ** と「ひらがなで入力してください（歴史的仮名遣い）」を表示。採点条件と表示条件は同じ `lemmaKanjiOnly()`。
- 現行 `HISTORICAL_KANA_HEADINGS` の読みを利用。現行130語の漢字見出しに読み漏れがないことは、コードを読んで確認済み。語釈や引用・公開権限のゲートは変更しない。
- 質問選択に既存の公開許可済み `type` 用例と教材の用例を利用。別モードの記録と混ぜず、`quizMode:'lemma'` で記録・ポイント・直近成績・4ステージ昇格を接続。ステージ1〜2では品詞・種類をヒントとして段階的に減らし、ステージ3〜4は出題時ヒントなし。
- ヒント表示中に終止形／連体形の行（2・3行目）が採点前に直接見えないようマスク。採点後は全行表示。
- JS/CSSとモジュールのキャッシュ用URLを更新し、旧モジュールが残る問題を防止。
- `tests/unit/conj-lemma-mode.test.ts` を追加。`tools/conj-quiz-check/index.ts` に4モード、入力、バッジ、スマホ、ひらがなEnter、ヒント非漏洩のブラウザ確認を追加。

### 確認済みと未確認
- GitHubから取得した**実エンジンコード**をJSとして評価し、11ケースの採点を照合：全件期待どおり。
- 同様に実アダプターと組み込み130語を実行して、公開用例プール（外部追加前）の `form:46 / type:102 / lemma:102`、`nu_verb` `ku` `kohu` があること、`lemma` 履歴の合計・独立正解の加算を確認。
- **未実行**：Nodeの全テスト、Chromium/WebKit 実ブラウザの統合テスト、CSS寸法確認、GitHub Actions 成否確認。テストコードは追加済みだが、実行成功を主張しない。
- PR #105 は draft のまま。未確認テストが緑になるまで main にマージしない。

### 再開位置
1. PR #105 の最新 head と CI を確認。
2. `npm run test:node`、`npm run check:conj-quiz -- --smoke`、フル Chromium / WebKit、`check:conj-layout` を実行し、失敗を修正。
3. スマホ（375px）・PC（幅1180px）、五テーマでバッジの位置・入力・ヒント遮蔽を目視。特に `来` と `寝` の不正解／かな正解と、他モードの復帰を確認。
4. 既存の公開条件を維持し、確認ができてからマージ・公開反映を判断。無確認の公開はしない。


## 48. iPhone SE2 終止形モードの表示・採点修正（2026-10-15、検証中）

- 起点: 公開済み PR #105。利用者の iPhone SE2 スクリーンショット（終止形モード、活用表開示時）で異常を確認。
- 作業ブランチ: `codex/conj-lemma-mobile-se2-20261015`。変更は GitHub 上で保存済み。ローカル Windows リポジトリには未変更。
- 原因: `.quiz-example-layout` の共通3列グリッド（解答・例文・活用表）が、スマホの終止形自由入力モードの採点後にも適用され、活用表が右に飛ぶ。最初の2行レイアウト指定も、表が出ると暗黙の列を生成する。
- 修正: `quiz-lemma-layout` クラスを追加し、700px以下は `例文 → 解答入力 → 活用表` の単列・中央配置を確保。CSSの既存 `:has()` ルールより高い優先度を与えた。採点後の自動スクロールを終止形モードでは抑止（結果を見失わない）。
- 採点結果: 自由入力欄に、既存資産 `result-ok.png`/`result-ng.png` の正誤アイコンと、正解/不正解の短い状態文を添える。既存 `#feedback` は従来どおり維持。
- 読み: 公開用例の `死ぬ` は従来の `HISTORICAL_KANA_HEADINGS` に存在せず「しぬ」が不正解になっていた。明示的読みを追加。`蹴る`、`得（う）`、`居る（ゐる）`、`率る（ゐる）` も明示した。その他の追加承認語の読みは個別監査課題として残る（未確定の読みを機械的に許可しない）。
- モード表示: `活用表` / `活用形` / `活用の種類` / `終止形` に統一。説明的な名称はボタンの aria-label に残した。
- テスト: `tools/conj-quiz-check/index.ts` で、375px初期・ヒント・採点後・320px採点後の縦積み/各要素中央揃え/横はみ出しを検査。正誤アイコン、漢字不可、ひらがな判定を回帰確認。公開マージは CI で成功確認後に実施する。
- 非対象: 活用表ドリル・活用形判別・種類判別の共通レイアウトは維持する。



## 49. PR #106 公開完了（2026-10-15 06:50 JST・Codex）

- 検証済みPR HEAD: `cd2307bef85603ea1293e940b2f79096bde7edac`。branch: `codex/conj-lemma-mobile-se2-20261015`。
- 最新HEADの全CI成功: PR run [#38639914636](https://github.com/yama-books/koten/actions/runs/38639914636)、push run [#38639907955](https://github.com/yama-books/koten/actions/runs/38639907955)。check:conj-layout、check:conj-quiz（Chromium / WebKit）、後続check:vintage-kana-record・scan:publishも成功。
- 375×667 / 320×568: 終止形モードの例文→入力→活用表の単列中央配置、横はみ出しなし、4モード表示、ヒントの終止形遮蔽、採点の正解／不正解画像を確認。寝→ぬ・恋ふ→こふの操作、死ぬ→しぬの実エンジン判定を確認。アプリ本体への追加変更なし。
- 全CI成功後にReadyへ変更し、上記HEADをexpected_head_shaに指定してsquash merge。
- マージSHA: `08dc2cbbc63c637f3a71e3ef219d392392d39f7c`。
- マージSHAの[Deploy Pages #38643175457](https://github.com/yama-books/koten/actions/runs/38643175457): build / deployともsuccess。
- 2026-10-15 06:50:46 JST、[公開URL](https://yama-books.github.io/koten/conj/)を直接HTTP取得して200確認。4モード名「活用表／活用形／活用の種類／終止形」、終止形入力・正誤アイコン用HTMLを確認。
- `conj-quiz-ui.js?v=20261015-lemma-02` / `conj-quiz-ui.css?v=20261015-lemma-02` がともにHTTP 200で配信され、検証済みHEADのファイルとバイト一致。JS SHA256: `7df2c8f250e6c0206781243268e9820a1175c4eb6ec54c89842092ba6bb19913`、CSS SHA256: `e4121fdd309abf9a62f8a0e2514e2834fb2826c292861fe9b0125f40fd37d139`。
- GitHubを正本とし、ローカル `D:\dev\koten\conj` と既存未コミット／未追跡変更は未変更。独立checkoutで検証した。
- 44pxの活用表行高下限と4モード表示を維持。用例の読みの全件監査は別の未完了課題として維持する。


## 50. PR #109 公開完了・終止形の全件かな採点と正解表示（2026-10-15 JST・Codex）

- 検証済みHEAD: `b6eca5d9e72e3024dd4e6a51a9ada961dab71fa3`。PR: https://github.com/yama-books/koten/pull/109 。
- 最新HEADの全CI成功: PR [#38646128001](https://github.com/yama-books/koten/actions/runs/38646128001) / push [#38646122650](https://github.com/yama-books/koten/actions/runs/38646122650)。Chromium / WebKitそれぞれ2000/2000公開用例画面、320/320 fixture、80/80 master cases。活用表レイアウト全件合格、scan:publish違反0。
- 組み込み問題と公開125用例から、重複を除いた全246語の読みを洗い出した。読み不足53語を補い、形容動詞の語幹のみ9語に「なり／たり」を補った。全246語のかな採点を実エンジンで検査し、「御覧ず→ごらんず」は実入力の回帰検査を追加した。§48・49で残していた今回の出題語の読み全件洗い出しを実施済み。
- 正解後は用例の右に表を配置し、入力欄をその下に置く。終止形の行を黄色で強調。例文は基本18px・縮小下限16pxで折り返し表示する。4モード常時表示と44pxの表行高下限を維持。
- Jev監査は今回ユーザーの明示指定で省略し、公開承認を受けた。今後のJev監査についても、このチャットでユーザー承認あり。今回のJev監査が実行・合格したとは扱わない。
- 検証済みHEADを指定してsquash merge。マージSHA: `c89ba64c3f55d4073066ecfef542ff7850efb082`。
- マージSHA対応の [Deploy Pages #38649740250](https://github.com/yama-books/koten/actions/runs/38649740250): build / deployともsuccess。
- 2026-10-15 07:46 JSTに https://yama-books.github.io/koten/conj/ を直接検証。4モード名、`20261015-lemma-03` のJS/CSSをHTTP 200で取得し、マージSHAのGitHub上のファイルとバイト一致。
- 公開実画面の375×667 / 320×568で「御覧ず→ごらんず」の正解、用例18px、表が用例の右側、終止形行の強調、4モード表示、横はみ出しなしを確認。
- JS SHA256: `c8f4ce3895b36b5392bbf525816efa9a5314f057e481acb3dd490247d0e7791b`。CSS SHA256: `09883c6d6e008ac4ec65abb8dc9161ef9eb276c995045ceaeb6a21dd6a8a9804`。
- GitHubを正本として作業し、`D:\dev\koten\conj` と既存ローカル変更は未変更。


## 51. PR #111 公開完了・出典の分離と終止形の黄色統一（2026-10-15 09:42 JST・Codex）

- 検証済みHEAD: `f383e27cd5d0f4dddaec8c78aff7fb5803616cca`。PR: https://github.com/yama-books/koten/pull/111 。起点はPR #110を含むGitHub main `3f57c8809e22f6a9d93eb3debd30dcce59ca0af4`。
- 最新HEADの全CI成功: PR [#38658909459](https://github.com/yama-books/koten/actions/runs/38658909459) / push [#38658905087](https://github.com/yama-books/koten/actions/runs/38658905087)。check:conj-layout違反0、Chromium / WebKit各2000/2000公開用例画面・320/320 fixture・80/80 master、scan:publish 767件違反0。旧HEADの結果を合格根拠にしていない。
- 終止形モードの出典を本文から独立した横書きの下段に移動。別モードは従来の位置へ戻す。正解・不正解とも表を用例の右側へ配置し、解答欄はその下に置く。
- 表の終止形を黄色で強調し、例文の活用形を緑に強調する共通処理は終止形モードでは適用しない。正解した解答欄も同じCSS変数の黄色に統一。不正解欄は従来の赤系を維持。
- 解答欄の上の「終止形」を非表示にし、入力のaria-labelは「終止形の解答」を保持。必要な「漢字不可」の表示は維持。案内は「歴史的仮名遣いの平仮名でもOK」のZen Maru Gothic丸型バッジ。
- 独立checkoutのChromium / WebKit、375×667・320×568で初期・正解・不正解と他モード復帰の確認がexit 0。出典が本文と非重複、採点後の表が右側、終止形行だけの黄色強調、正解欄と表セルの背景色一致、見出し非表示、横はみ出しなし。
- ユーザーの継続承認に基づくTypeSafe Jev verify: verified 4、contradicted 0、unsupported 0。表の右配置の1項目のみconfidence 0.79のreview。ホストで全寸法記録と画面を確認して受け入れ、同じ判定の再実行なし。
- Ready化後、上記検証済みSHAを指定してsquash merge。マージSHA: `9379013410e852882d70f5036b0e399f38ee7c94`。
- [Deploy Pages #38661365803](https://github.com/yama-books/koten/actions/runs/38661365803): build / deployともsuccess。
- 2026-10-15 09:41:59 JSTに https://yama-books.github.io/koten/conj/ を直接取得。4モード名とJS/CSS `20261015-lemma-04` をHTTP 200確認し、マージSHAのファイルとバイト一致。JS SHA256 `e3f733bbb09cbaa3bcd5ac7a0e171a0cc2a94d96bb181b9832d061500cb4f19a`、CSS SHA256 `a09c7351eb740285e9605a2f88ef077eb502356fed69e7de6d6594513c6a7680`。
- 公開画面Chromiumの375×667・320×568でも初期・正解・不正解・モード復帰をPASS確認。公開WebKitは実行環境の証明書エラー（SSL peer certificate or SSH remote key was not OK）で確認できず、証明書検証を無効化せず終了。WebKitのローカル確認と最新HEADのGitHub CIは成功済み。
- 4モード常時表示・44px表行高下限を維持。GitHubを正本とし、既存ローカル変更をstashに保護。`D:\dev\koten\conj` は未変更。用例の読み全件監査は引き続き別の未完了課題。


## 52. PR #114 公開完了・網掛け見本付きの簡略な質問（2026-10-15 10:15 JST・Codex）

- 検証済みHEAD: `4e4baed70999b69a55bb2ad6abd49bd7d06db841`。PR: https://github.com/yama-books/koten/pull/114 。GitHub main `48aa53ad160effea5f19764b4ed0036379d9a19f`から変更。
- 活用形・活用の種類・終止形の質問を「例文の［文字のない網掛け見本］部分の○○を答えなさい。」に統一。見本と例文の対象語に同じ背景・斜線・枠線を適用し、見本には読み上げ用の「網掛け」を付けた。活用表モード・採点・4モード常時表示・44pxの行高下限を維持。
- 最新HEADの全CI成功: PR [#38661940298](https://github.com/yama-books/koten/actions/runs/38661940298) / push [#38661934397](https://github.com/yama-books/koten/actions/runs/38661934397)。434テスト、check:conj-layout違反0、Chromium / WebKit各2000/2000公開用例画面・320/320 fixture・80/80 master、scan:publish 767件違反0。
- ローカルChromium / WebKitの375×667・320×568で3モードの指示文、文字のない見本、見本と対象部分の背景・斜線・枠線一致、4モード表示と横はみ出しなしをexit 0で確認。簡易クイズ検査もexit 0（250/250公開用例画面・40/40 fixture・10/10 master）。
- TypeSafe Jev: 初回の図形・寸法2項目はverified。スラッシュ列記で曖昧だった文言の1主張はcontradictedとなったため撤回し、各モードの実測textContentを正確な別々の3主張に修正。修正後は3項目verified / contradicted 0 / unsupported 0。活用形の1項目だけreview（confidence 0.48）をホストが実測文字列・空spanの位置・画面から確認して受け入れ。信頼度を上げるための同一呼出しは行っていない。
- 検証済みHEADを指定してReady→squash merge。マージSHA: `543402254d733e2ed2eb9b08e7ba8fa0f507737e`。
- [Deploy Pages #38664400888](https://github.com/yama-books/koten/actions/runs/38664400888): build / deployともsuccess。
- 2026-10-15 10:14:18 JSTに https://yama-books.github.io/koten/conj/ を直接HTTP確認。4モードとJS/CSS `20261015-prompt-01` はHTTP200で、マージSHAとバイト一致。JS SHA256 `7a9207ee45aa0eaa6ecda645086d01e6b85351255d7523fd1d3b3a71655c6d5a`、CSS SHA256 `4f8d3bb307498f411bf39a0da103e75725eec027727f5f9df9636b8f58a76b2a`。
- 公開Chromiumの375×667・320×568で3モードの指示文・見本と例文の一致・4モード表示・横はみ出しなしをPASS（exit 0）。WebKitの公開実画面は前回判明した環境の証明書制約から再実行せず、ローカルと最新HEADのCI成功を記録。
- 既存ローカル4ファイルをstash `preserve-local-pr111-before-prompt-change` に保護。GitHubを正本とし、`D:\dev\koten\conj` は未変更。用例の読み全件監査は別の未完了課題として維持。


## 53. PR #115 公開完了（2026-10-15 14:17 JST）

- PR: https://github.com/yama-books/koten/pull/115
- 検証済みHEAD: `13211f3e36fec0927bbbab2943c899c755b41a07`。
- 出典を本文の左の独立した縦書き欄に戻し、6pxの間隔を確保。終止形の正誤表示は解答欄の直下だけに統一。
- 終止形の例文は折り返さない一列の縦書きとし、長文はページを縦にスクロール。網掛け語の途中分割を防止。
- 最新HEADの全CI成功: PR [#38665307161](https://github.com/yama-books/koten/actions/runs/38665307161) / push [#38665298746](https://github.com/yama-books/koten/actions/runs/38665298746)。434テスト、レイアウト違反0、Chromium / WebKit各2000/2000公開用例画面・320/320 fixture・80/80 master、scan:publish 767件違反0。
- 375×667・320×568の両ブラウザ確認成功。出典と本文の分離、例文の切れなし、単一の正解表示、黄色の一致、表の右配置と横はみ出しなしを確認。
- TypeSafe Jev verify: verified 4 / contradicted 0 / unsupported 0。黄色と右配置の1項目はreviewとなり、実測値と画面を確認して受け入れ。
- 上記HEADを指定してsquash merge。マージSHA: `43f1b97325d180f23c2d02fe81e7c5f96dc6b934`。
- [Deploy Pages #38685774202](https://github.com/yama-books/koten/actions/runs/38685774202): build / deployともsuccess。
- 2026-10-15 14:16:38 JST、https://yama-books.github.io/koten/conj/ を直接確認。4モードとJS/CSS `20261015-vertical-01` はHTTP200で、マージSHAとバイト一致。
- 公開Chromiumの375×667・320×568でも初期・正解・不正解とモード復帰をPASS確認。公開WebKitは実行環境の証明書制約から未確認（両ブラウザのCIは成功）。
- 4モード常時表示・44px行高下限を維持。用例の読み全件監査は別の未完了課題として維持。


## 54. PR #116 公開完了・長い終止形例文の高さ制限（2026-10-15 15:10 JST）

- PR: https://github.com/yama-books/koten/pull/116 。検証済みHEAD: `faf992a13e9fc3c2f10a22c90ee304b751c1993e`。
- 前回の一列表示で長文が過度に伸びる問題を修正。短文は自然高の一列を維持し、長文はスマホ310px・PC350px以内の縦書き複数列にする。網掛け語は途中分割せず、出典の縦書き・単一の正誤表示・黄色の解答・右の表を維持。
- 画像と同じ「悔ゆ」の長い公開用例に対し、310px以内・網掛け1矩形・ページ横はみ出しなしの回帰検査を追加。
- 旧HEADのpush CIでは、今昔物語集の片仮名を平仮名に変換する既存表示仕様とテスト期待値の差（ず/ズ）を検出。該当出典だけ表示仕様に合わせるテスト修正を追加し、最新HEADで全CIを再実行した。
- 最新HEADの全CI成功: PR [#38688166448](https://github.com/yama-books/koten/actions/runs/38688166448) / push [#38688161421](https://github.com/yama-books/koten/actions/runs/38688161421)。434テスト成功、check:conj-layout違反0、Chromium / WebKit各2000/2000公開用例画面・320/320 fixture・80/80 master、scan:publish 767件違反0。旧HEADの成功を根拠にしていない。
- Chromium / WebKitの375×667・320×568で短文の初期/正解、長文の初期/不正解とモード復帰を確認、すべてexit 0。長文310px、短文241px、網掛け1矩形、縦の切れなし、ページ横はみ出しなし。簡易クイズ検査もexit 0（250/250・40/40・10/10）。
- Jev verify: 表示の3項目すべてverified（reviewについて実測・画面を確認して受け入れ）。今昔のテスト期待値修正もverified1、contradicted0、unsupported0。
- 検証済みHEADを指定してReady→squash merge。マージSHA: `83b8841a2e63e9f19813cc77d6e254703dc5e746`。
- [Deploy Pages #38690649737](https://github.com/yama-books/koten/actions/runs/38690649737): build / deployともsuccess。
- 2026-10-15 15:09:51 JST、https://yama-books.github.io/koten/conj/ を直接確認。4モードとJS/CSS `20261015-long-01` はHTTP200でマージSHAとバイト一致。公開Chromiumの両スマホサイズでも長文310px・短文一列・網掛け非分割・出典と本文の分離・単一正誤表示・モード復帰をPASS確認（exit 0）。公開WebKitは既知の環境の証明書制約により再実行せず、CIとブラウザ確認の成功を記録。
- 4モード常時表示・44px行高下限を維持。用例の読み全件監査は別の未完了課題として維持。


## 55. 終止形モード・例文の活用形に吹き出し（2026-10-15・ChatGPT、検証待ち）

- 正本：GitHub `yama-books/koten` main `304af9f8226671321d2bc5ad6a316211f90bceba`。作業 branch `codex/conj-lemma-example-bubble-20261015`。
- 終止形の黄色強調は従来どおり終止形の行だけ。例文の実際の活用形（`quizState.example.form`）を別判定し、見出しセルの外に「例文はこれ」白系統の小さな縦長吹き出しを表示。例文が終止形の場合は同じ行に両方を表示。
- 初回は控えめな pop-scale、続いて微細な breathing。reduced motion は静止。表の幅・行高・6行・五テーマを維持し、Safari の縦書きセル寸法問題を避けて1文字幅の横書き折返しで縦積みにする。320pxでは吹き出しを細くする。
- 採点前・他モード・次問では吹き出し無し。DOMを再描画しない限り呼吸アニメーションは再起動しない。
- `tools/conj-quiz-check/index.ts` に採点前非表示、採点後の表示行と文言、終止形と例文活用形の独立、320px横はみ出し回帰を追加。
- **現時点で未実行**：Nodeテスト、Chromium / WebKit、各テーマ実機。CI成功・マージ・公開反映までは完了扱いにしない。PRをdraftで用意して継続検証する。

- PR #117 最初のCIは `check:conj-quiz` の `graded wrong shows exactly one example-form bubble` で失敗。原因は既存の `buildMasterPractice` が教材由来 `lemma` 用例の `form` を、活用形が一意に確定していても意図的に `null` に捨てていたこと。描画不具合ではない。
- 修正: `conj-quiz-adapter.mjs` の `lemma` 問題に、一意に判定できている `formIndex/tableValue` を `form` として継承。曖昧で未確定の例文は推定せず吹き出しを出さない。型判別モードの挙動は変更しない。既存の活用形出題の正答判定および公開データの承認条件は不変更。テストには未確定例の吹き出し非表示も追加。
- 最新CIの再実行結果は、変更のコミット後に確認すること。成功未確認ならdraft維持・未公開。
- 公開キャッシュ注意: adapter 変更がブラウザキャッシュで旧 `form:null` に戻らないよう、`conj-quiz-ui.js` のアダプター import query を `20261015-example-bubble-01` に更新。

## 56. 終止形ヒントの活用表を例文の横に維持（2026-10-15・ChatGPT、未公開）

- 利用者スクリーンショット（iPhone、終止形「起く」問題）では「別のヒントを見る」後、例文→入力欄→表と縦に積み重なり、表が遠く下に出ていた。
- 原因は `conj-quiz-ui.css` において通常のヒント（`data-support=partial/full`）のグリッドを縦三段へ固定し、`quiz-lemma-graded` のときだけ例文・表を横並びにする仕様だったこと。
- 修正は表が可視（`#tablePanel:not([data-support="hidden"])`）ならヒントと採点後の双方で `"example table" "quiz quiz"` にする。未表示の最初の状態は従来どおり中央に例文と入力のみ。黄色は採点後の終止形行に限り、吹き出しも採点後のみ。表の行や文法データは不変更。
- `check:conj-quiz` の既存の「ヒントは入力下に縦並び」という期待を更新し、1回目・2回目のヒントで例文の右に表、入力は下、黄色・吹き出しは非表示、320px横はみ出し無しを確認。CSSのキャッシュキーを変更。
- GitHub main `1f68bab2a8252980c63f5060865978cb65b0aa51` から `codex/conj-lemma-hint-inline-table-20261015` で変更。PR・CIの確認待ち。ローカル作業なし、main未変更。

## 57. 先生の範囲コード（2026-11-27・実装候補）
- §39 作業3。全モード共通の既存 ConjRange を利用。V1 は固定41 IDのビット集合・4ビット版・CRC10、Base32 11文字（区切りを除く）。難易度・学習モード・記録は含めない。
- 範囲タブの既存選択をタップカード化、項目数・グループ一括切替・選択バー・控えめな動きと reduced motion。範囲コード入力、URL、QR、解除を追加。配布側は既存範囲を選ぶ。指定中は範囲選択のみ固定、解除可能。
- 別キー conjTeacherRangeCode にコードを保存し、自由学習範囲を上書きしない。URL range は保存成功時だけ除去。未知版・不正コード・未知助動詞は適用しない。活用表候補0件は旧問を非表示にする。
- QR描画は既存の qrcode バンドルを利用するが、同期グループとは無関係。記録形式・教材データ・採点の正答条件は変更なし。
- 独立 branch で実装、単体テスト追加。CI・実機・公開は確認結果が得られるまで未完了。

- ブラウザ検査を追加：320px/820px・コード生成・QRの復号・別コンテキストURL・4モード・不正入力・再読み込み・解除・記録と自由範囲の保持・reduced motion・横幅。結果は未取得。

## 58. 用例の訳の吹き出し（2026-12-22・Claude Code、公開前）

- 助動詞の用例 444 件に、短い現代語訳を付けた（`conj/data/aux-example-translations.json`）。用例の本文から書き下ろした自作で、注釈書・全集の訳は転載していない。34 字まで。「なりけり」は、断定と詠嘆に分けて読めるよう「であるなあ」と訳す（過去を述べる地の文は除く）。
- 活用表の出題で答え合わせをした後、用例を出しているときだけ、縦書きの吹き出しで出す。用例の左に置き、スマホで左に入らないときは表の右に置く。文字は、スマホで 15px から 12px までの、入る最大の大きさ。iPad・PC では用例の拡大に合わせて 1.35 倍まで大きくする。列の長さがそろうように高さを詰める。カードの上に重ねるので、表・語釈帯・ボタンは動かない。
- 活用形・活用の種類・終止形の出題と、復習のダイアログには出さない。
- `check:conj-layout` が、全用例を 6 つの画面で置いて、はみ出し・切れ・重なりを確かめる。
- 「え〜まじ」の意味をそろえた（2026-12-22 ユーザー判断）。不可能は副詞「え」が担うので、「まじ」は打消推量を主、不可能を別解にする（え＋打消推量＝できないだろう）。maji-008 は打消意志から直し、増補の maji-009・011・017・021・022・023 も同じ形にした（増補分は監査前の扱いのまま）。「え」のない用例の不可能は変えていない。
- 訳は 2026-12-22 にユーザーが確認した。maji-008 の訳は、思い捨てる相手を清少納言に直した。**マージはユーザーの指示を待つ。**

## 59. 動詞の用例の訳の吹き出し（2026-12-23・Claude Code、公開前）

- 動詞の用例 582 件（組み込みの百人一首 90 件、散文 492 件）にも、§58 と同じ吹き出しで現代語訳を出す（`conj/data/word-example-translations.json`）。用例の本文から書き下ろした自作で、注釈書・全集の訳は転載していない。40 字まで。形容詞にはまだ付けていない。
- 組み込みの用例の訳は `builtin:` ＋問題の id で引く。`word-examples.json` が読めないときも、組み込みの用例には訳が出る。用例と訳は同時に読み、起動を延ばさない。
- スマホでは、用例の左と表の右のうち、文字が大きくなる側（同じなら左）に置く。助動詞の吹き出しにも同じ規則を使う。
- `check:conj-layout` は、動詞の全用例も 6 つの画面で置いて確かめる。起動が終わるまで待ってから検査を始める。
- `word-tatsu-005`（枕草子「などて立つまじき」）は、車をとめる意の下二段で、四段「立つ」の用例ではないため外した（2026-12-24 ユーザー判断）。id は欠番にし、`conj/audit/word_examples/build.py` の `EXCLUDED` で作り直しても戻らないようにした。

## 60. 画面の手直し（2026-12-24・Claude Code、公開前）

設計は `docs/superpowers/specs/2026-12-24-conj-ui-10q-session-design.md`、進め方は `docs/superpowers/plans/2026-12-24-conj-ui-10q-session.md`。5つに分けた PR の1つ目。

- マルとチェックの画像を差し替えた。前の画像の線を均等に太らせたもので、形は変えていない。2枚で約1.6MBあったものを約12KBにした。印は `conj/conj-controls.css` でマスの中央に置き、答えの文字の後ろに敷く。狭い枠では枠に収まる大きさに縮む。判別の誤答も「×」からチェックの画像に変えた。
- 学習画面の押すものの文字は14px以上、主なボタンは16px、補足は11px以上（広い画面で前から大きい文字は縮めない）。記録の画面と設定の中は、それぞれを作り直す PR で直す。見た目が低いボタンは `::after` で縦44pxまで押せる範囲を広げる。表の答え・ルビ・一行書きの用例は、枠に合わせて縮む文字なので対象にしない。
- 高さ700px以下のスマホでは、文字を大きくした分を表のまわりの余白から返す。行の下限44pxと、答えの後のボタンが画面内にあること（§31）は変わらない。
- iPad・PC では、答えるボタンの行を画面の下に固定した（1280×800 で採点が見える）。固定した行の裏に、答えの後の文・正解の選択肢・書いているマスが入らないように、判別は `revealQuizActions()`、活用表は `openEditor()` で送る。検査は `check:conj-ui` の組 `bar`。
- `conj/conj-motion.js`：押したときの揺れと、記録の出入り。値は百人一首と同じ。動きを減らす設定では動かない。
- 活用表で何も書かずに採点すると確かめる（`requestGrade()`）。空欄がすべて〇のマスなら、空のままが正答なので確かめない。
- 見出しのボタンは「記録」、設定のタブ「データ」も「記録」にした。判別のときに使えない用例の欄は隠れる。記録を開いているあいだの Enter が裏の問題を採点していたのを直した。活用表でも、ボタンに焦点があるときの Enter はそのボタンだけを押す（前は採点もしていた）。
- 検査 `npm run check:conj-ui` を足した。`check:conj-layout` には 1280×800 と「印がマスの中にある」を足した。
- 確かめていないこと：WebKit（手元に入れていない。CI で走る）、iPhone・iPad の実機。

## 61. レベルの表示と決まり（2026-12-24・Claude Code、公開前）

5つに分けた PR の2つ目（§60 の設計と計画）。

- 決まりは `conj/conj-level.js`（画面に触らない）、画面へのつなぎは `conj/conj-session-ui.js`。レベルは「モード × 用言・助動詞」ごとに持つ。段の数は、活用表7・活用形3・活用の種類4・終止形3。活用形と終止形は、4段目の中身が3段目と同じだったので3段にした。
- 一度上がったレベルは下がらない。`quizMasteryStage()` の降格をやめ、到達レベルを `localStorage` の `conjLevels` に置く。記録の形式（`katsuyoProtoV37`）は変えていない。別の端末では、同期した記録から計算し直す。
- 活用表のレベルは、選んだ範囲に関係なく、用言・助動詞それぞれの全項目で数える。`conjLevels` を初めて作るときだけ、前の版の「選んだ範囲での値」と高いほうを取る。範囲が「すべて」だった人は、助動詞も前に見えていたレベルから始まる。
- 解いている問題のレベルは `questionLevel` に固定する。途中で記録の取り込み・消去・同期があっても、隠した活用の種類を採点のあとに見せる動きが変わらない。
- 空欄の割合を、用言・助動詞とも `.16 .33 .50 .66 .66 .83 1` にした。6マスの表で 1,2,3,4,4,5,6 になり、どのレベルでも前のレベルと中身が違う（レベル5は活用の種類が隠れる）。数は〇を含む表のマス全体から決める（〇を除いて数えると、む・き など12語で前のレベルと同じ数になる）。
- 初めて到達レベルを作るときは、いまの範囲と、先生の範囲の後ろにある自分の範囲（`freeRangeSelection`）の高いほうから始める。
- 「ステージ n/4」と「？」、「Lv n（自動）」と使っていなかった5本のつまみをなくし、`#levelBadge` 1つにした。押すと、段の数だけの階段の図に「いまここ」、次までの目安、レベルが上がると変わることの一言が出る（段ごとの説明は並べない。依頼者の指示）。目安は、実際の判定に正解を1件ずつ足して数える。
- 助動詞の「活用の種類」は、型の名前が9つしかなく、レベル3（9つ）と4（全部）が同じ出題だった。レベル3を8つにした（4→6→8→全部）。
- `check:conj-layout` の「Enter だけで解く走査」は、レベル4・7を頼んでも1で走っていた。`tablePrefs` で決め、`levelForPos()` を確かめてから解くようにした。
- レベルが上がったときの案内は、10問の区切りの PR で入れる。

## 62. 出題設定を1枚にまとめる（2026-12-24・Claude Code、公開前）

5つに分けた PR の3つ目（§60 の設計と計画）。

- 学習カードの上のボタンを「出題：動詞 ▾」にした。押すと `#studyDialog` が開き、モード・範囲・難しさ・見せ方を1枚で決める。画面の動きは `conj/conj-study-ui.js`、範囲の部品は今までどおり `index.html`。歯車の「設定」は「表示」と「記録」だけになった。
- 選んだ内容はその場で保存し、出し直しは閉じるときに1回だけ行う。開いたときと閉じたときの設定（`studySignature()`）を比べるので、元に戻したときと、見せ方だけを変えたときは、解いている問題がそのまま残る。モードは閉じるまで切り替えない（`studyMode` に持つ）。閉じ方（「この設定で始める」「とじる」、Esc、外側）で結果は変わらない。
- 記録の保存中は `nextQuestion()` が何もしないので、`whenRecordSaved()` で終わるのを待ってから出し直す。上のタブも同じ。
- 難しさは「おまかせ」か「自分で決める」。自分で決めると、いまのレベルから動かせる。活用表は今までの `conjTablePreferences`、判別は `conjQuizPreferences.levels`（`null` はおまかせ）に保存する。「選択肢」と「動詞の行」は「細かく決める」に残し、前の版の保存もそのまま効く。
- 空欄の数は `blankCount()` で決め、出題と「自分で決める」の見本で同じものを使う。
- 「用例」の欄は、カードの上から「見せ方」へ移した。「活用表をいつも出す」は、解いている問題にもすぐ効く（一度見た表は、ヒントを使ったものとして残る）。
- レベルの説明から「難しさを変える」で、難しさの見出しへ直接行ける。
- `#quizMode` は、いまのモードを持つだけの見えない部品になった。変えるときは `applyQuizMode(mode)` と `restartQuestions()` を呼ぶ。
- 1つずつ選んだ結果が「動詞」などと同じ中身なら、その名前に戻す（`ConjRange.matchPreset()`）。外して戻しただけでは出し直さない。
- 外側を押すと閉じるのは、押し始めも外側のときだけ。始めたあとはボタンからフォーカスを外し、PC では最初の空欄を開く。範囲を全部外したときの知らせは、いつも見える下の帯に出す。
- 検査は `check:conj-ui` の組 `settings`。

## 63. 10問の区切りと結果（2026-12-24・Claude Code、公開前）

5つに分けた PR の4つ目（§60 の設計と計画）。

- 1回は10問。状態と集計は `conj/conj-session.js`（画面に触らない純関数）、画面は `conj/conj-session-ui.js`。`startSession()` が新しい10問を始め、`nextQuestion()` は次へ進むだけ（10問が終わっていれば `showResult()`）。モード・範囲・難しさを変えたら `restartQuestions()` が新しい10問を始める。見せ方と配色では始めない。再読み込みでも新しい10問になる。
- 採点と記録の保存のあとに `noteResult()` を1回呼ぶ。「答えを見る」は1問進むが成績に入れない。保存できなかったときは知らせて、10問は進める。
- 進み具合は、カードの上端の線と、品詞の札の行の左端の「4 / 10」。右端は、はなまるが来るので使わない。
- 出題のレベルは、10問のあいだ変えない。自分の解答で上がった分だけを `noteLevels(true)` が覚え、結果画面か、途中でやめたときは次の10問の1問目で、1度だけ知らせる。初めて開いたとき、取り込みと同期で上がったとき、「自分で決める」のあいだは知らせない。答えの直後に閉じた人には、次に開いたときに知らせる。
- 途中で記録が届いたら `absorbRecords()`。まだ1問も解いていなければすぐレベルに使い、途中なら次の10問から使う。記録を消したら10問も最初から数えるが、出ている問題は変えない。
- 「まちがえた問題をもう一度」は、同じ空欄・同じ例文を同じ順に出し、ふつうの解答として記録する。
- 半分に届かないときの「レベル2に下げて次の10問」は、「自分で決める」にして始める。用言と助動詞でレベルが違うときは、低いほうの1つ下にする。
- カード通知は、初めは小さい通知にした。右上に出し、答え・解説・「次の問題」に重ねない。大きい通知を選んでいた人（保存が `false`）はそのまま。設定の「表示」と図鑑のどちらでも変えられる。もらった札は `koten:conj-card` で届き、結果に枚数を出す。抽選と保存は変えていない。
- 活用表の結果には、1マスを1つの□にした並びを出す（`#resultGrid`、縦1列が1問）。緑が正解、斜線がまちがい、点線が答えを見た問題。色だけに頼らない。マスごとの結果は `noteResult()` の `marks`。判別には出さない。
- 活用表のレベルアップの案内は、上がった先で変わることだけを書く（`ConjLevel.describeUp()`）。5に上がるときだけ「次からは、活用の種類も表示されなくなります。」、ほかは「レベルが上がるほど、空欄が増えます。」。設定の説明（`describe()`）は両方を書く。
- 「次の問題」「結果を見る」を押すと、同じ場所に別のボタン（「答えを見る」「レベルを下げる」など）が出る。二度押しの2回目は受け取らない（`noteScreenSwap()`、0.5秒・24px）。キーボードには効かせない。
- 途中で届いたレベルは、そのあと正答率が下がっても使う（`seenLevels`）。知らせるかどうかは、保存した値でなく、この画面で使っていたレベルと比べる（別のタブが先に保存していることがある）。
- 正規表現の後読み（`(?<=…)`）は iOS 16.3 以前の Safari で構文エラーになるので、画面のコードでは使わない。
- 検査は `check:conj-ui` の組 `session` と `tests/unit/conj-session.test.ts`。`check:conj-layout` の Enter の走査は、1問ごとに `startSession()` を呼ぶ。

## 64. 記録から練習へ（2026-12-24・Claude Code、公開前）

5つに分けた PR の5つ目（§60 の設計と計画）。

- 「活用の種類」の下に「苦手なナ変を10問練習」を置いた。4つの品詞の、3回以上解いた種類のうち、正答率がいちばん低いもの。まちがいがなければ出さない。円の枠（習熟度）は、語の多い種類ほど低く出て、全問正解でも付くので使わない。円を押した例題の窓にも「四段を10問練習」がある。
- 練習は `startSession({kind:"weak",itemIds,label})`。保存してある範囲（`conjRangePreferences`）は変えない。学習カードの上のボタンは「苦手：ナ変 ▾」になり、結果には「もう10問」と「いつもの出題に戻る」を出す。やり直しと「レベルを下げる」でも練習を続ける。途中でモードを変えるか、出題設定で「この設定で始める」を押すと、いつもの出題に戻る。
- 判別の例文には、活用表の問題にない語（着る・蹴る など）もある。`practiceIds()` で同じ種類のものを加える。
- 種類をしぼると答えがいつも同じになるモード（「活用の種類」、語が1つのときの「終止形」）と、例文が5つ未満のモードでは、活用表で出して、そう知らせる（`modeFitsPractice()`）。上のボタンに種類の名前が出るので、そのまま出すと答えが見えたまま満点になり、レベルも上がってしまう。「いつもの出題に戻る」で元のモードへ戻す（`returnTo`）。
- 先生の範囲を使っているあいだは、その範囲に入る語だけを出し、1つもない種類にはボタンを出さない。
- 「いまのレベル」の表は、出題に使っているレベル（`activeLevels`）。「自分で決める」のモードは、おまかせに戻したときの値だと添える。
- 「書き出し・読み込み・同期」から、設定の「記録」へ直接行ける。
- 検査は `check:conj-ui` の組 `record`。

## 65. 活用表用の用例を判別でも出す（2026-12-25・Claude Code、公開前）

依頼者の質問「例文があまりに少ないものはなぜ少ないままなのか」への対応。

- 少なかった理由は2つ。(1) 収集した助動詞290件のうち185件が「ず・べし・まじ・まほし・たし」に集まっている（監査で落ちたのは6件だけ）。(2) 活用形ごとに集めた活用表用の用例（`aux-examples.json` 444件・`word-examples.json` 583件）を、判別では百人一首の分しか使っていなかった。判別を作った2026-10-01には、CHJ の本文の掲載が未承認だったため。
- `conj/data/drill-quiz-eligibility.json` に、出してよい問いを用例 id ごとに持つ（本文なし）。`form` は活用形、`type` は活用の種類と終止形。一覧に無い用例は出さない。作るのは `conj/audit/quiz_bank/drill.py`（`--check` で一致を確かめる）。判定の規則は `rules.py` に切り出し、`expand.py` と共用する。
- 出さないもの：語形が別の活用形とも読め、直後の語でも決まらない／疑問語・係助詞のある文末／四段と下二段・上二段の両方の活用形として読める語形／四段の動詞に付く伝聞の「なり」（断定とも読める）／判別にすでにある文の同じ語／副詞の「絶えて」「わきて」、一語の形容詞「あらまほし」など、見出しの語と言えないもの。全1027件を点検役の AI が読み（人の目では未確認）、規則で決められないものは `decisions.py` に id と理由を書いた。
- 一語の形容詞「あらまほし」（望ましい・理想的だ）は、助動詞「まほし」の問題に出さない（2026-12-25 利用者の決定）。問題バンクから7件を取り下げた（`decisions.py` の `BANK_WITHDRAWN`、一覧は meta の `publicationBoundary.withdrawn`）。「あり＋まほし」と読む aux-153「ここにぞいとあらまほしきを」、aux-mahoshi-016「先達はあらまほしき事なり」、aux-mahoshi-019「かくこそあらまほしけれ」は残す。
- 「ましかば」の「ましか」は未然形と決まるので、活用形の問いに出す。`expand.py` 側の3件（まし）は前の判断のまま。
- 画面では `resolveDrillRecords()` が問題バンクと同じ形にして `quizRecords` に加える。例文の id は `drill:` で始まる。訳と意味は判別では出さないので、引き継がない。
- 用例は問題バンクと同じ箇所から採ったものが約70件ある（切り取り方だけが違う）。問う語の前後で比べて、二重に出さない。
- 一覧の `digest` は用例の本文と判定から作った照合値。どちらかだけを手で直すと試験が落ちる。
- `aux-examples.json`・`word-examples.json` に用例を足したら `drill.py` を回す。回さないと `conj-drill-quiz.test.ts` が「一覧と用例が対応しない」で落ちる。
- 検査は `tests/unit/conj-drill-quiz.test.ts` と `check:conj-quiz`（全件を画面に出す）。

## 66. 用例の少ない活用形を補う（2026-12-25・Claude Code、公開前）

- 活用判別の問題バンクに142件を足した（助動詞134・「蹴る」7・タリ活用の形容動詞1）。活用形の問いは136件、活用の種類の問いは142件、終止形の問いは136件。活用表ドリルには足していない。§65 の分と合わせて、活用形は1654→1790件（§67〜§69 の訂正後も1790件）、活用の種類は1719→1861件、終止形は1719→1857件。
- 元は `conj/audit/quiz_bank/supplement-2026-12.json`。`expand.py` が問題バンクと本文に書き出し、`--check` で一致を確かめる。batch は `2026-12-supplement`、`reviewStatus` は `ai-judged`。活用形の判定は AI が本文を読んだもので、辞書・注釈書・人の目では未確認。
- `rules.py` で活用形が決まらないものは、読んで決めた理由を `formDecided` に書く。書かないと `expand.py` が止まる。係り結びの「らし」はすべてこれ。
- 説明が分かれるものは、ユーザーの裁定（2026-12-25）で次のように分けた。
  - 語や品詞に異説があるものは入れない。「ごとくなり」2件、「しづくとなるなれば」（断定か伝聞・推定か）、「待ちきこえさするに」（「聞こえさす」で一語か）。
  - 助動詞は確定していて、活用形だけに異説があるものは載せるが、「活用形」と「終止形」の問いには出さない。「妻こひすらし時鳥」「なにかあらまし」「いかに深く染めまし」「ながらふらむ」「うるしぬりけむ」と、下に付く「なり」の種類で活用形が変わる「侍らじなれども」の6件（§69 で「なにかあらまし」「うるしぬりけむ」は連体形に決め、4件）。元データの `formHeld` に理由を書くと、問題バンクで `formDisputed` になる。答え合わせの見せ方は §67。
- 「忙然たり」（`decisions.py` の `HARD`、まれな漢語）は入れていない。
- 途中で切れていた本文は、最後の句読点までにした。続きは補っていない。
- 「らし」も5問を超えたので、苦手の練習は判別のまま出る。問題が5つに届かない助動詞はもう無く、`check:conj-ui` の組 `record` は、検査の中で「らし」を1問に減らして、活用表へ移ることを確かめる。
- 検査は `tests/unit/conj-conjugation-quiz-bank.test.ts` と `check:conj-quiz`。

## 67. 活用形が1つに決まらない用例の見せ方（2026-12-25・Claude Code、公開前）

- 「活用形」の問いから外した用例も、「活用の種類」「終止形」の答え合わせでは、文中の活用形を1つに決めて示していた（「例文はこれ」の吹き出しと行の強調）。保留の用例100件を全部読み、次のように分けた。判断は AI が読んだもので、辞書・注釈書・人の目では未確認。
  - 読めば決まるもの（70件ほど）: これまでどおり示す。規則（`rules.py`）では決められないだけで、「花のみぞ咲く」などは誤りではない。
  - 1つに決まらないもの（§69 の見直し後は19件と、§66 の `formDisputed` 4件）: `formCandidates` に、当てはまりうる活用形を2つ持つ。一覧は `decisions.py` の `FORM_OPEN` と、`supplement-2026-12.json` の `formCandidates`。
  - 原資料の活用形が誤りのもの（3件）: 係助詞「や」の結びなのに終止形だった `aux-246`・`aux-266`・`aux-270` を連体形に直し、活用形の問いに出す（`FORM_CORRECTED`）。`aux-246` は、直す前から終止形を正解として出ていた。
- `formCandidates` のある用例は、読み込むときに活用形を空にする。終止形モードでは2つの行に吹き出しを付け、どちらのモードでも「終止形か連体形か、この例文では活用形を特定できない「む」です」と添える（今の見せ方は §69）。学習記録にも活用形を残さない。
- 検査は `check:conj-quiz`（`formCandidates` のある用例を全部、2つのモードで答え合わせする）。

## 68. 「決まらない」とした用例を語法から見直す（2026-12-26・Claude Code、公開前）

依頼者の指摘「ずは は未然形＋は で仮定を表すのではないか。語法から決まるものが混入していないか」への対応。

- （§69 で改めた。今は二説を並べる）「ずは」「べくは」などの仮定は未然形とした。学研全訳古語辞典は「連用形＋係助詞は」を先に挙げ、「未然形＋接続助詞は」も説として載せ、未然形の「ず」「べく」はこの説に立つときだけ認められるとする。このアプリの活用表は未然形に「ず」「く」「べく」「まほしく」「たく」「まじく」を置いているので、未然形で統一する。対象は `aux-001`・`aux-002`・`aux-003`・`aux-118`・`adj-083`・`aux-mahoshi-001`・`aux-beshi-001`・`aux-tashi-001`。
- 二説があるので、これらは「活用形」の問いには出さない。`aux-002`「空しからずは」と `adj-083`「おなじくは」は、連用形を正解として出ていたので外した。
- ほかに語法で決まるとしたもの：「人のやすらふ」は主語の「の」を受けるので連体形。文末の「を」（「知らじを」「見ましを」）は連体形。「通ふらし…同じ眺めは」は倒置で終止形。「用ゐるなる」は伝聞の「なり」に続く終止形。あとの2件は文脈の読みで、注釈書では未確認。
- 理由は `decisions.py` の `FORM_READ` に書く。答え合わせでは活用形を1つ示し、活用形の問いには出さない。
- 「特定できない」に残したのは、係助詞のない疑問語の結び（いかに・いかなる・いかばかり・何として）と「さぞ」の結び、「言ふにたらず願ふにたらず」、§66 の6件。`aux-248`「いかに天道御覧じけむ」は同じ型なのに終止形を正解として出ていたので、ここへ移した。
- カードの文例（まほし・べし・たし）は未然形の表示のままにした（§69 で「難」の解説を添えた）。
- 終止形モードの注記の枠は、文字を左揃えにした。

## 69. 「難」の印と解説（2026-12-26・Claude Code、公開前）

依頼者の裁定：二説ある用例は活用形を問わず、終止形モードの吹き出しに説を書き、丸に「難」の印を付けて細かい解説だと分かるようにする。特定できないものはすべて同じ扱いにする。

- 解説は `decisions.py` の `HARD_NOTES`。`expand.py`・`drill.py` が問題バンクと `drill-quiz-eligibility.json` に `hardNote`（`text`・`labels`・`card`）として書き出す。`FORM_OPEN`・`FORM_READ`・`formHeld` の用例には必ず要る（ないと生成が止まる）。今は34件。
- 見せ方：答え合わせのあと、終止形モードでは吹き出しに「難」と短い説明（未然形「＋は 接続助詞」、連用形「＋は 係助詞」など、縦4字まで）を出す。どの問い方でも `#quizHardNote` に見出しと解説を出す。広い画面では活用表の右、狭い画面では採点結果の下。カード裏面の文例にも「難」と短い版（`card`）を出す。
- 仮定の「ずは」「くは」の8件は、§68 で未然形に決めたのを改め、未然形と連用形の二説を並べる（`FORM_OPEN`）。活用形は問わない。学研全訳古語辞典（Weblio）では、「ずは」は「もし…でないならば」、「べくは」は「…はずならば。…できるつもりならば」で、二説のどちらでも仮定の意味は同じ。「ずは」には上代に「…ないで」の用法もあるが、8件は仮定。
- 係助詞のない疑問語（いかに・いかなる・いかばかり・いづこ・何として）は、平安時代の散文では連体形で結ぶのが基本で、和歌などには終止形の例もあると書いた。根拠は小田勝「疑問詞の結び」（『岐阜聖徳学園大学紀要 教育学部編』49、2010）と野村剛史の論文（『国語と国文学』82-11、2005）の、ブログでの要約。原論文は未読で、「いかに」を名指しした記述は未確認。
- 語法で決まるもの：`aux-424`「いかなる人の…けむ」は主語の「の」、`aux-421`「なにか…まし」は係助詞「か」の結びなので、どちらも連体形に直した。`aux-260`「通ふらし」は終止形で、活用形の問いにも出す（依頼者の決定、`FORM_READ_ASKED`）。
- 紛れやすい `aux-072`・`aux-251`・`aux-190`・`aux-194` にも解説を付けた。活用形の問いに出すかどうかは変えていない。
- 件数：活用形1790・活用の種類1861・終止形1857。
- 注釈書との照合、WebKit と実機での表示は未確認。

## 70. 活用形の問いの理由と、難しい用例を出す時期（2026-12-26・Claude Code、公開前）

依頼者の指示：「難」の用例は最初の頃に出すと混乱させるので、レベルが上がってから少しずつ出す。活用形の問いには、答え合わせで「〜に続くので連体形」のような理由を全体に付ける。

- 理由は `conj/audit/quiz_bank/reasons.py` が作り、`expand.py`・`drill.py` が用例ごとに書き出す。`formReason` は採点結果の下に出す文、`formReasonTag` は正解の行の横の吹き出しに出す短い語（「ず に続く」。空白の前が続く相手の語）、`formTier` は難しさ（2か3のときだけ書く）。
- 直後の語だけで決まるものは規則で作る。係り結び（`MUSUBI`）、離れた用言に係るもの（`DISTANT`）、助詞をはさむもの（`ACROSS`）、歌の切れ目など（`READ`）は、本文を読んで確かめた一覧から引く。どれにも当たらない用例があると、生成が止まる。
- 直後の語だけでは取り違えるもの：「いづれをか花とはわかむ」は「故郷」に続くのではなく「か」の結び。歌の後ろに次の歌の本文が続く用例（`verb-226` など）は「ぞ」の結び。「折らばや」は終助詞「ばや」ではなく「ば」＋「や」。
- 難しさは3段階。1は直後の語や言い切りで決まるもの、2は助詞の上の連体形・係り結び・ラ変型の連体形など、3は連体止め、「らし」の結び、句切れなど、ふつうの規則からは見つけにくいもの。活用形の問いは、レベル1で1だけ、レベル2で2まで、レベル3で全部を出す。活用の種類と終止形の問いでは、「難」の解説が付く用例をいちばん上のレベルだけに出す。
- 選んだ範囲の用例が10問に足りないときは、次の難しさまで広げる（`conj-quiz-engine.mjs` の `stageExamples`）。間違えた問題のやり直しは、難しさで絞らない。
- 「難」の解説がある用例では、理由の文の代わりに解説を出す。`aux-122`「あるまじげに」は、「まじ」が語幹の役をしているので活用形の問いから外し、解説を付けた。
- 件数：活用形1789（難しさ1が1473、2が295、3が21）・活用の種類1861・終止形1857。
- 理由は AI が規則と本文から決めたもので、文法書・注釈書・人の目では未確認。WebKit と実機での表示も未確認。

## 71. どの問い方も6段階にそろえる（2026-12-26・Claude Code、公開前）

依頼者の指示：段の数を問い方どうしでそろえる。易しいものから始めて、出る用例の種類と判断の材料をだんだん増やす。レベルの図の今の段に、記録画面の猫を小さく載せる。§61・§70 の段の数と `formTier` は、この節で置き換えた。

- 活用形の問いの段は、`conj/audit/quiz_bank/reasons.py` の `level_of` が用例ごとに `formLevel`（1〜6）として書き出す。

| レベル | 新しく出る用例 | 用言 | 助動詞 |
|---|---|---|---|
| 1 | 「ず」「ど・ども」に続くもの、係り結びのない「。」の言い切り。未然・終止・已然の3つから選ぶ | 113 | 179 |
| 2 | 語形が活用表の1か所だけに当たるもの。ここから6つの活用形から選ぶ | 419 | 182 |
| 3 | 体言・用言・「て」などに続くもの、引用の「と」の前の言い切り、命令、活用表の形でも確かめられる係り結び | 199 | 146 |
| 4 | 助動詞の接続で決まるもの、係助詞を手がかりにしないと決まらない係り結び | 162 | 69 |
| 5 | 「ば」、助詞の上の連体形、ラ変型の連体形、断定と伝聞の「なり」 | 147 | 111 |
| 6 | 離れた用言にかかるもの、「らし」の結び、句切れ、文の切れ目や命令と見分けにくいものなど | 25 | 37 |

- 係り結びはレベル3から出す（依頼者の指示）。
- 説が分かれる用例は、今までどおり活用形の問いに出さない。
- レベル1で選べない3つの活用形は、表の行と位置をそろえるため、消さずに薄く表示する（`buildFormChoices` の `outside`）。
- 活用の種類と終止形は `questionLevel`（`conj-quiz-engine.mjs`）で決める。用言は、四段・上二段・下二段と形容詞・ナリ活用 → 上一段・下一段 → 変格活用・タリ活用 →（活用の種類の問いだけ、行も答える）→ ア行・ヤ行・ワ行の動詞 → 「難」の用例。助動詞は、四段型・下二段型・ラ変型 → 形容詞型 → 特殊型 → ナ変型・形容動詞型 → サ変型・無変化型 → 「なり」「ぬ」など同じ形が別の助動詞にもあるもの。
- 活用の種類の選択肢は、そのレベルまでに出る種類だけを並べる。範囲を狭めて先の種類が出たときは、その種類が出るレベルまで選択肢を広げる。
- 高さ770px以下のスマホでは、選択肢が5つ以上のとき略称で並べる。正式名のままだと、ヒントのボタンが画面の下へ出る。
- ヒントは2段ごとに減る。終止形のヒントの文は、レベル5から出ない。
- 前のレベルまでの用例も出る。今のレベルの用例が埋もれないよう、重みを付けて半分ほどにする（`levelWeight`。少ないときは4倍まで）。
- 選んだ範囲の用例が10問に足りないときは、足りるまで先のレベルへ広げる。
- 上がる条件は、レベル4までは前と同じ。5は直近30問、6は直近40問で見る。全問正解なら、5・10・18・28・38問で上がる。
- 活用表は7段階から6段階にした。空欄は6マスの表で 1〜6 と1つずつ増え、レベル5から活用の種類を隠す。空欄が4つで種類だけを隠す段（前の5）をなくした。得点の倍率は、同じ難しさなら前と同じ。
- 公開中の版で自分で決めたレベル（`conjTablePreferences`）は、5と6を新しい5に、7を新しい6に読み替える。`conjLevels` は公開前の形式なので、版を2に上げて記録から計算し直す。
- 用例の段の分け方は AI が規則で決めたもので、授業の順との突き合わせは依頼者の確認待ち。WebKit と実機での表示も未確認。

### 公開前の検査で見つかった画面の不具合（2026-12-26）

- `check:conj-quiz -- --smoke` は 360×640 だけを見る。ほかの大きさの不具合は、GitHub の自動検査で初めて分かった。手元では `--viewports=820x1180,768x1024` のように分けて、全部の大きさを流す。
- 「難」の解説は、表の右の空きを測ってから表が拡大されるため、iPad 縦で画面の外へ出ていた。拡大後に測り直し、入らなければ下へ移す（`settleHardNote`）。
- 701px 以上の判別の問題では、下に固定したボタンの行が用例の終わりを隠すことがあった。80% までの縮小で全部見えるときだけ縮める（`QUIZ_ZOOM_MIN`）。それより低い画面と、答え合わせのあとで入りきらないときは、スクロールで読む。
- 百人一首の用例の検査は、記録の保存が済んでから次の問題へ進むようにした。前は、答えたあとの画面や結果の画面を測ることがあった。
- `check:conj-ui` は WebKit でも合格した。WebKit はマウスで押したボタンにフォーカスを移さないので、戻り先はキーボードで開いて確かめる。

## 72. ホーム画面追加の案内に、画像つきの手順を入れる（2026-12-26・Claude Code）

- 案内の文の下に「やり方を見る」を足した。手順の文と画像は百人一首（PR 175）・変体仮名（PR 176）とそろえる。画像は `conj/install-steps/` の5枚で、3つのアプリで同じファイル。
- iPhone の Chrome、iPhone・iPad のほかのブラウザ、Android で手順が変わる。パソコンと、ブラウザが追加のボタンを出せるときは出さない（`installPlatform`・`renderInstallSteps`）。
- conj では答えたあとの Enter を「次の問題」に使うので、案内と拡大した画像の中の Enter は問題に使わないようにした。
- 検査は `check:conj-ui` の組 `install`（Chromium・WebKit）。拡大した画像は、開くときの動きが終わってから測る。実機では未確認。

## 73. ネコの起動画面と、採点の印の動き（2026-12-29・Claude Code）

- `index.html` の本文の先頭に起動画面 `#conjBoot` を置いた。外部の CSS 4本は `media="print"` で読み、そろってから `bootConj()` を呼ぶ（`window.ConjBoot`）。CSS を足すときは `data-boot-style` を付ける。
- 45秒たっても開かないときと、CSS を読めないときは、再読み込みのボタンを出す。
- 採点の○と✓は百人一首と同じ動きで描く（画像は元のまま）。活用表のマスの中では、はみ出さないように大きさを変えない。
- フォントは `/100/` の HTML の stylesheet から借りている（`adjv-runtime-adapter.js`）。百人一首の HTML から link が消えると、書体が代わりのものになる。
- 実機では未確認。

## 74. iPhone で見つかった2件の修正（2026-12-28・Claude Code）

- **終止形の問題で、出典が本文に重なる**：Safari（WebKit）だけで起きる。例文の高さをあとから決めても、縦書きの枠の幅が1列に足りないまま残り、本文が枠の外へ出ていた。1列の例文でも、1問目から重なる。直す前は、幅402pxで1857用例を続けて出すと1847用例が重なり、直したあとは0。`syncStudyHeightsAtCurrentZoom` で、いまの列の数に合う幅を `min-width` で渡す。
- 幅390px未満で表を出すと、その幅が枠に入りきらないことがあり、例文が表の下へ隠れる。そのときだけ文字を1pxずつ小さくして組み直す（測った範囲では15pxまで）。390px以上では変わらない。
- **活用表で、合っている答えが誤答になるという報告**：日本語の変換を確定した Enter を答えの決定と取り違えないよう、`compositionend` から 100ms 以内の Enter も確定とみなす（`isImeKey`）。活用表・終止形・行の入力・範囲コードで同じ判定を使う。
- 報告された「たゆ」の命令形「えよ」は、手元では正答になる。全245語の答えのデータにも誤りはなかった。iPhone の実機で何が送られているかは確かめておらず、原因は推定。
- 終止形の採点の○と✓は、回答欄の左側に出す。右側は入力する手で隠れるため（2026-12-30 利用者指示）。
- 組 `marks` は、印の動きが終わってから測る。動き出す前の✓は透明なので、CI で一度「印の画像が出ていない」と落ちた（原因は推定。同じ失敗は手元で再現していない）。
- 検査は `check:conj-ui` の組 `answer`（Chromium・WebKit）。変換の確定は Safari の順番をまねたもので、実機の代わりにはならない。

## 75. 用例札と、図鑑の表紙（2027-01-01・Claude Code）

利用者の指示：上位カードはまず用例カードから入れる。リストには持っている最上位のカードを出す。用例カードは、集めるほどもらいやすく、少なくても低い確率で出る。最初の1枚は早めに出す。複数のモードで練習することを条件にする。練習中でない助動詞のカードも、学習の入り口として一定の確率で出す。

- 図鑑のリストは、SR → R → N の順で最上位の札を出す（`topCard`）。同じ段の中では、用例札 → 基本 → 絵違い → 完成札 → 活用形の順。表紙にはいつも助動詞を書く。
- 用例札は28の助動詞に1枚ずつで SR。データは `series-catalog.mjs` の `USE_CARDS`（表に出す文句と背景だけ）。本文・意味・訳は `data/` の用例から引く。意味が audited の用例だけを使う。文句が用例の一部で助動詞を含むことは単体試験で見る。
- 前に R の候補だった `POEMS`（百人一首14首、未配布）は `USE_CARDS` に置き換えた。同じ用例の札の ID は変えていない。
- 配り方（`reward-policy.mjs`）：
  - その助動詞で、活用表・活用形・活用の種類・終止形のうち2つ以上のモードで正解すると、抽選に加わる（`exampleModes`）。正解したモードは `release.modes` に残す。
  - カードを配るときに、5% + 95% ×（基本札を除く札を集めた割合）の2乗で用例札になる。全部そろっていれば必ず出る。
  - 用例札を1枚も持っていない間は、条件を満たした助動詞で正解するたびに、別に15%で抽選する（`exampleFirst`）。
  - ほかの助動詞の札が出る割合（`discovery`）は 20% → 35%。用例札はここからは出ない。先生の範囲コードを使っているときは、今までどおり範囲の中の助動詞だけ。
- QR の同期と書き出しには、カードの途中経過もすべて引き継ぐ（利用者指示）。同期の記録に新しい種類は増やしていない。古い版は、知らない種類の記録が来ると同期を止めるため。
  - 正解したモードは、同期済みの解答の記録から計算する（`absorbAnswers`）。前に解いた分も数える。
  - 次のカードまでのたまり具合は、別の端末の解答のうちまだ数えていないものを足す。使った分を引けるよう、カードに届いたときの解答の ID を添える（`by`、ファイルでは `cardSources`）。2027-01-01 より前の解答は、使った分が分からないので、モードだけに数える。
  - 同じ用例を続けて解いた回数（`repeat`）は、その場だけの値なので引き継がない。
- 文句の文字の大きさには余裕を持たせる。CI の Linux が使う WenQuanYi Zen Hei は、縦書きのかなを約1.2倍の長さで組むので、かなだけの文句（ぬ）が見出しに届いた。
- 模擬（正答率85%・10問ごとにモードを替える・60人）での中央値：最初の用例札は、範囲が1種で17問、6種で約24問、28種で約60問。300問での用例札は、6種で3枚、28種で1〜2枚。
- 検査は `check:conj-ui` の組 `cards`（Chromium・WebKit）。Windows の WebKit は裏返しの面を裏から描くので、表の見た目は Chromium の画像で見た。実機では未確認。
- `check:conj-ui` は、製品と関係のない理由で落ちることがあった（2027-01-01 に3か所を直した）。
  - 「答えを見る」だけで10問を0.5秒足らずで進めると、次の押下が二度押し防止（`SAME_PRESS_MS`）で捨てられる。`solve` で、その後も `later` を呼ぶ。
  - Linux の WebKit は、タイマーは動いたまま rAF だけが1〜3秒途切れることがある。読み込みの終わりはタイマーで見張り、答えの位置へ送られるのは5秒まで待つ（前は1秒）。読み込みが60秒で終わらなかった1件は再現できておらず、これが原因かは分かっていない。
  - 組は同時に4つまで走らせる。

## 76. 利用数の集計（2027-01-02・Claude Code）

利用者の依頼で、変体仮名メーカーと同じ数え方を入れた。見る場所は、百人一首の運営者用の管理画面の「活用ノート」のタブ。

- `visits.js` が対戦サーバーの `/v1/visit` へ、開いたこと、その端末では今日はじめてか、答えた問題の数（5問ごとと、画面を離れたとき）だけを送る。端末を見分ける番号は作らない。数は日ごとに足し、90日で消える。
- 送るのは公開ページだけ。手元の確認と自動検査（`navigator.webdriver`）は数えない。
- 数えるのは、活用表の採点と活用判別の解答。「答えを見る」は数えない。
- 設定の「記録」に説明を1文置いた。数える内容を変えたら、この文も直す。
- サーバーは別に更新が要る。受け口は `services/karuta-battle`（`VISIT_APPS`）。
