import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type ReadingMode = 'none' | 'historical' | 'modern';
type Finding = { cardNo: number; reading: ReadingMode; width: number; key: string; observed: unknown };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const port = Number(process.env.OVERFLOW_CHECK_PORT ?? 4173);
// vite preview は localhost に束縛される。Windows では ::1 のみのため 127.0.0.1 では応答しない。
const baseUrl = process.env.OVERFLOW_CHECK_URL ?? `http://localhost:${port}/100/`;
const widths = [320, 375, 414, 768, 1024, 1440];
const readings: ReadingMode[] = ['none', 'historical', 'modern'];
const findings: Finding[] = [];
// ホームの操作面を、文字 100% と 200% の両方で測る（WCAG 1.4.4）。
type ReflowFinding = { width: number; zoom: number; key: string; observed: unknown };
const zoomLevels = [1, 2];
const reflowFindings: ReflowFinding[] = [];
const expectedReflowCases = widths.length * zoomLevels.length;
let reflowCases = 0;
// 発注068: お知らせを兼ねた3日目のアンケート（2026-12-30 までは初回設定）はホーム本体と別の優先表示であり、開いた状態を名指しで測る。
type OnboardingReflowFinding = { width: number; zoom: number; key: string; observed: unknown };
const onboardingReflowFindings: OnboardingReflowFinding[] = [];
const expectedOnboardingReflowCases = widths.length * zoomLevels.length;
let onboardingReflowCases = 0;
type ExamReflowFinding = { width: number; zoom: number; key: string; observed: unknown };
const examReflowFindings: ExamReflowFinding[] = [];
const expectedExamReflowCases = widths.length * zoomLevels.length;
let examReflowCases = 0;
// 発注063: 本番の範囲選択に追加した作者問題設定は、範囲・解答方法と同じ画面で測る。
type RangePickerReflowFinding = { width: number; zoom: number; key: string; observed: unknown };
const rangePickerReflowFindings: RangePickerReflowFinding[] = [];
const expectedRangePickerReflowCases = widths.length * zoomLevels.length;
let rangePickerReflowCases = 0;
// 発注057 で増えた表示——開示後に残る入力欄と、△ の仮名遣い補足——を同じ幅・拡大率で測る。
type NewDisplayFinding = { width: number; zoom: number; key: string; observed: unknown };
const newDisplayFindings: NewDisplayFinding[] = [];
const expectedNewDisplayCases = widths.length * zoomLevels.length * 2;
let newDisplayCases = 0;
// 発注059: 出題中のヘッダと操作面を、幅4通り・文字2通りで測る。
type SessionReflowFinding = { width: number; zoom: number; key: string; observed: unknown };
const sessionReflowFindings: SessionReflowFinding[] = [];
const expectedSessionReflowCases = widths.length * zoomLevels.length;
let sessionReflowCases = 0;
// 発注062: 穴埋め専用だった出題画面に、作者の固定順選択肢を追加した。
// 別DOMなので、同じ幅・文字倍率で実際に作者入口へ遷移して測る。
// 発注074 工程10・15: **本番の出題画面は練習の出題画面と別の DOM である。**
// 073 工程1 が置いた「縦書きの器を中央に置く」主張を、本番の穴埋めと本番の作者問題にも当てる。
type ExamSessionFinding = { width: number; zoom: number; key: string; observed: unknown };
const examSessionFindings: ExamSessionFinding[] = [];
const expectedExamSessionCases = widths.length * zoomLevels.length * 2;
let examSessionCases = 0;
// 発注081: 選択式の上限に達した首には、候補の無い自由入力の作者問題が出る。
// **選択式の作者問題とは別の DOM を通る**（選択肢の代わりに入力欄と操作面が出る）。
// 記録を仕込まないとこの画面へ到達できないので、この群だけ IndexedDB へ先に書く。
type AuthorFreeFinding = { width: number; zoom: number; key: string; observed: unknown };
const authorFreeFindings: AuthorFreeFinding[] = [];
const expectedAuthorFreeCases = widths.length * zoomLevels.length;
let authorFreeCases = 0;
type AuthorReflowFinding = { width: number; zoom: number; key: string; observed: unknown };
const authorReflowFindings: AuthorReflowFinding[] = [];
const expectedAuthorReflowCases = widths.length * zoomLevels.length;
let authorReflowCases = 0;
// 中断の案内（hy-resume-v03）。実際に回を中断して出し、幅と文字倍率を変えて測る。
type RestoreReflowFinding = { width: number; zoom: number; rangeEnd: number; key: string; observed: unknown };
const restoreReflowFindings: RestoreReflowFinding[] = [];
const expectedRestoreReflowCases = widths.length * zoomLevels.length;
let restoreReflowCases = 0;
// 発注078 U2: 「わからない！」で開いた行は、回答欄が無い**別の DOM** である。
// 本文と作者の両方へ実際に遷移して、印と「回答なし」が交差しないことを実測する。
type UnansweredFinding = { width: number; zoom: number; skill: string; key: string; observed: unknown };
const unansweredFindings: UnansweredFinding[] = [];
const expectedUnansweredCases = widths.length * zoomLevels.length * 2;
let unansweredCases = 0;
// 発注079: 作者の開示は**選択肢が残る**。選んだものと正解が別々の選択肢に付くので、
// 正答と誤答の両方を通らないと、片方の配色も印も 1 度も見ずに緑になる。
type AuthorRevealFinding = { width: number; zoom: number; pick: string; key: string; observed: unknown };
const authorRevealFindings: AuthorRevealFinding[] = [];
const expectedAuthorRevealCases = widths.length * zoomLevels.length * 2;
let authorRevealCases = 0;
let authorRevealCorrectSeen = 0;
let authorRevealIncorrectSeen = 0;
let aborted = false;
// 100 首 × 3 表示 × 6 幅は設計上固定で、過不足とも検査不全である。
const expectedCases = 1800;
let scannedCases = 0;

let playwright: any;
try {
  // @ts-expect-error Playwright is an optional inspection dependency until installed.
  playwright = await import('playwright');
}
catch {
  console.error('check:overflow: Playwright を読み込めません。playwright の導入後に実行してください。');
  process.exit(1);
}

try {
  await assertPortFree(port);
} catch (error) {
  console.error(`check:overflow: 環境異常: ${error instanceof Error ? error.message : 'ポートを確認できません'}`);
  process.exit(1);
}

// Windows では .cmd を直接 spawn すると EINVAL になるため、vite の JS 入口を Node で直接起動する。
const viteBin = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
const server = spawn(process.execPath, [
  viteBin, 'preview', '--port', String(port), '--strictPort',
], {
  cwd: fileURLToPath(new URL('../../packages/hyakunin', import.meta.url)),
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});
let serverLog = '';
server.stdout.on('data', (chunk) => { serverLog += chunk; });
server.stderr.on('data', (chunk) => { serverLog += chunk; });

try {
  await waitForServer(`${baseUrl}?from=1&to=1`);
  const browser = await playwright.chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(120_000);
    // 止まったときに、最後に何が押され、何が出ていたかを残す（時々だけ起きる停止の調査用）。
    await page.addInitScript(() => {
      const clicks: string[] = [];
      Object.assign(window, { overflowCheckClicks: clicks });
      addEventListener('click', (event) => {
        const target = event.target as Element;
        clicks.push(`${Math.round(performance.now())}ms ${(target.closest('button')?.textContent ?? target.tagName).trim().slice(0, 20)}`);
      }, true);
    });
    /**
     * 発注074 工程1 以降、**縦横書きの設定は保存領域に残り、次の読み込みで復元される。**
     * 走査が横書きへ切り替えたまま次の回へ入ると、縦書きのつもりで横書きを測ることになる
     * （実際に `authorVerticalWriting` が横書きを返していた）。**測る前に器の向きを揃える。**
     */
    // 同じ範囲で前の回が残っていると、開始の前に「新しく始める／続きから始める」を尋ねられる。測るのは新しい回。
    const startRange = async () => {
      await page.getByRole('button', { name: 'この範囲で始める' }).click();
      const fresh = page.getByRole('button', { name: '新しく始める' });
      await page.waitForTimeout(150);
      if (await fresh.count()) await fresh.first().click();
    };
    // 歌の向きは前回の向きを覚えていて、どちらのボタンを押しても反転する。目標の向きになるまで押して確かめる。
    const setWriting = async (target: 'vertical' | 'horizontal') => {
      const toggle = page.locator('.writing-toggle');
      for (let attempt = 0; attempt < 3 && await toggle.getAttribute('data-value') !== target; attempt += 1) {
        await page.getByRole('button', { name: target === 'vertical' ? '縦書き' : '横書き', exact: true }).click();
        await page.waitForTimeout(50);
      }
      const selector = target === 'vertical' ? '.question-text--vertical' : '.question-text--horizontal';
      await page.waitForSelector(selector, { timeout: 2000 }).catch(() => undefined);
      if (await page.locator(selector).count() === 0) throw new Error(`出題画面を${target === 'vertical' ? '縦' : '横'}書きへ揃えられません`);
      // 向きを変えると器が動いて収まる。動いている途中の位置を測らないよう、終わるまで待つ（繰り返す飾りは除く）。
      await page.evaluate(async () => {
        const started = performance.now();
        while (performance.now() - started < 2000 && document.getAnimations().some(animation =>
          animation.effect?.getComputedTiming().iterations !== Infinity && (animation.playState === 'running' || animation.pending))) {
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        }
      });
    };
    const ensureVertical = () => setWriting('vertical');
    for (let cardNo = 1; cardNo <= 100; cardNo += 1) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=${cardNo}&to=${cardNo}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('button.primary');
        await page.evaluate(() => window.localStorage.setItem('hyakunin:orientation', 'vertical'));
        // 閲覧画面（`.poem-sheet`）へ入るのは `choose('view')` だけである。
        // 「とりあえず始める」は出題が 1 問でもあれば開始前の確認画面へ行くので、
        // 台帳を承認した 2026-09-04 以降このボタンでは閲覧画面に到達しない。
        await page.getByRole('button', { name: '歌を確認', exact: true }).click();
        await page.waitForSelector('.poem-sheet--vertical');
        for (const reading of readings) {
          // 表記の切り替えは今の状態を data-state に持つ（no-ruby → historical → modern の順に回る）。
          const targetState = reading === 'none' ? 'no-ruby' : reading;
          for (let attempt = 0; attempt < 3 && await page.locator('button.reading-toggle').getAttribute('data-state') !== targetState; attempt += 1) await page.locator('button.reading-toggle').click();
          if (await page.locator('button.reading-toggle').getAttribute('data-state') !== targetState) throw new Error(`読み表示を ${reading} に切り替えられません`);
          const measured = await page.evaluate(() => {
            const spans = [...document.querySelectorAll<HTMLElement>('.poem__half span')];
            const poem = document.querySelector<HTMLElement>('.poem');
            const author = document.querySelector<HTMLElement>('.author');
            const poemRect = poem?.getBoundingClientRect();
            const authorRect = author?.getBoundingClientRect();
            const sheetRect = document.querySelector<HTMLElement>('.poem-sheet--vertical')?.getBoundingClientRect();
            const overlap = poemRect && authorRect
              ? poemRect.left < authorRect.right && poemRect.right > authorRect.left
                && poemRect.top < authorRect.bottom && poemRect.bottom > authorRect.top : false;
            return {
              writingModes: spans.map((span) => getComputedStyle(span).writingMode),
              lefts: spans.map((span) => span.getBoundingClientRect().left),
              taller: spans.map((span) => ({ text: span.textContent ?? '', width: span.getBoundingClientRect().width, height: span.getBoundingClientRect().height })),
              rectCounts: spans.map((span) => span.getClientRects().length),
              clipped: [poem, author, ...spans].filter(Boolean).map((element) => ({
                scrollWidth: element!.scrollWidth, clientWidth: element!.clientWidth,
                scrollHeight: element!.scrollHeight, clientHeight: element!.clientHeight,
              })),
              pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              authorOverlap: overlap,
              sheetCenterOffset: sheetRect ? Math.abs((sheetRect.left + sheetRect.width / 2) - window.innerWidth / 2) : null,
            };
          });
          const add = (key: string, observed: unknown) => findings.push({ cardNo, reading, width, key, observed });
          scannedCases += 1;
          if (measured.writingModes.some((mode) => mode !== 'vertical-rl')) add('verticalWritingMode', measured.writingModes);
          if (measured.lefts.length !== 5) add('columnCount', measured.lefts.length);
          if (measured.lefts.some((left, i, values) => i > 0 && left >= values[i - 1])) add('columnOrder', measured.lefts);
          if (measured.taller.some((item) => [...item.text].length >= 2 && item.height <= item.width)) add('tallerThanWide', measured.taller);
          if (measured.rectCounts.some((count) => count !== 1)) add('noIntraLineWrap', measured.rectCounts);
          if (measured.clipped.some((item) => item.scrollWidth > item.clientWidth + 1 || item.scrollHeight > item.clientHeight + 1)) add('noClipping', measured.clipped);
          if (measured.pageOverflow > 1) add('noPageOverflow', measured.pageOverflow);
          if (measured.authorOverlap) add('noAuthorOverlap', measured.authorOverlap);
          if (width >= 1024 && (measured.sheetCenterOffset === null || measured.sheetCenterOffset > 1)) add('verticalSheetCentered', measured.sheetCenterOffset);
        }
      }
    }
    // WCAG 1.4.4 / APP_SPEC §15 項目 11: 文字を 200% にしても器を超えない。
    // 上の 1800 件は閲覧画面の歌だけを見ており、ホームの操作面は 1 度も測っていなかった。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        // 同期の案内は2日目から出る。案内も含めて測るため、前に1日使ったことにする。
        await page.evaluate(() => localStorage.setItem('hyakunin:visit-days', JSON.stringify(['2000-01-01'])));
        await page.goto(`${baseUrl}?from=1&to=100`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('main button.primary');
        await page.waitForSelector('.sync-intro');
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          // 範囲選択の閉じた「？」の説明と、浮かぶ首数の吹き出しは測らない（本番の範囲選択と同じ扱い）。
          const clipped = [...document.querySelectorAll<HTMLElement>('main *')]
            .filter((element) => element.checkVisibility() && !element.closest('.hy-range-v02-count'))
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          document.documentElement.style.fontSize = '';
          return { clipped, overflow };
        }, `${16 * zoom}px`);
        reflowCases += 1;
        if (measured.overflow > 1) reflowFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) reflowFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
      }
    }
    // 発注068: ダイアログが実際に出ている状態（3日目、番号の付かない URL）を別コンテキストで測る。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        const onboardingContext = await browser.newContext();
        await onboardingContext.addInitScript(() => window.localStorage.setItem('hyakunin:visit-days', JSON.stringify(['2000-01-01', '2000-01-02'])));
        const onboardingPage = await onboardingContext.newPage();
        try {
          await onboardingPage.setViewportSize({ width, height: 800 });
          await onboardingPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await onboardingPage.waitForSelector('.onboarding__dialog .stats-notice');
          // いちばん丈が伸びる状態（第二段の学年まで開いて選んだところ）で測る。
          await onboardingPage.getByRole('button', { name: 'その他', exact: true }).click();
          await onboardingPage.getByRole('button', { name: '高一', exact: true }).click();
          // 押したボタンは弾む動きで一瞬だけ枠より大きくなる。動きが終わった形を測る（許容幅は変えない）。
          await onboardingPage.evaluate(() => Promise.all((document.querySelector('.onboarding__dialog')?.getAnimations({ subtree: true }) ?? [])
            .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
            .map((animation) => animation.finished.catch(() => undefined))).then(() => undefined));
          const measured = await onboardingPage.evaluate((rootFontSize) => {
            document.documentElement.style.fontSize = rootFontSize;
            document.documentElement.getBoundingClientRect();
            const dialog = document.querySelector<HTMLElement>('.onboarding__dialog');
            const scope = dialog ? [dialog, ...dialog.querySelectorAll<HTMLElement>('*')] : [];
            const clipped = scope.filter((element) => !element.classList.contains('sr-only') && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1))
              .map((element) => element.className || element.tagName);
            const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
            const confirm = dialog?.querySelector<HTMLButtonElement>('.stats-notice__confirm');
            document.documentElement.style.fontSize = '';
            return { dialog: Boolean(dialog), clipped, overflow, confirmDisabled: confirm?.disabled ?? null };
          }, `${16 * zoom}px`);
          onboardingReflowCases += 1;
          if (!measured.dialog) onboardingReflowFindings.push({ width, zoom, key: 'dialogPresent', observed: false });
          // 学年を選んだので「答える」が押せる。
          if (measured.confirmDisabled !== false) onboardingReflowFindings.push({ width, zoom, key: 'confirmEnabled', observed: measured.confirmDisabled });
          if (measured.overflow > 1) onboardingReflowFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
          if (measured.clipped.length) onboardingReflowFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
        } finally {
          await onboardingContext.close();
        }
      }
    }
    // 中断の案内は、実際に回を始めて「中断して後で続ける」を選んだときに出る（2026-12 の再開 v03）。
    // 中断状態は読み込み直しても残るので、別コンテキストで 1 度だけ作り、幅と文字倍率を変えて測る。
    {
      const rangeEnd = 20;
      const restoreContext = await browser.newContext();
      const restorePage = await restoreContext.newPage();
      try {
        await restorePage.goto(`${baseUrl}?from=1&to=${rangeEnd}`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(restorePage);
        await restorePage.getByRole('button', { name: /^歌本文/ }).click();
        await restorePage.waitForSelector('.range-picker');
        await restorePage.getByRole('button', { name: 'この範囲で始める' }).click();
        await restorePage.waitForSelector('.session-controls');
        await restorePage.getByRole('button', { name: '中断', exact: true }).click();
        await restorePage.getByRole('button', { name: '中断して後で続ける' }).click();
        await restorePage.waitForSelector('.hy-resume-v03', { timeout: 10_000 });
        for (const width of widths) {
          for (const zoom of zoomLevels) {
            await restorePage.setViewportSize({ width, height: 800 });
            await restorePage.goto(`${baseUrl}?from=1&to=${rangeEnd}`, { waitUntil: 'domcontentloaded' });
            await restorePage.waitForSelector('.hy-resume-v03', { timeout: 10_000 });
            const measured = await restorePage.evaluate((rootFontSize) => {
              document.documentElement.style.fontSize = rootFontSize;
              document.documentElement.getBoundingClientRect();
              const offer = document.querySelector<HTMLElement>('.hy-resume-v03');
              const scope = offer ? [...offer.querySelectorAll<HTMLElement>('*')] : [];
              const clipped = scope.filter((element) => !element.classList.contains('sr-only') && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1))
                .map((element) => element.className || element.tagName);
              const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
              const resume = offer?.querySelector<HTMLButtonElement>('button');
              document.documentElement.style.fontSize = '';
              return { offer: Boolean(offer), clipped, overflow, resume: resume?.textContent ?? null };
            }, `${16 * zoom}px`);
            restoreReflowCases += 1;
            if (!measured.offer) restoreReflowFindings.push({ width, zoom, rangeEnd, key: 'restoreOfferPresent', observed: false });
            if (measured.resume !== '続きから再開') restoreReflowFindings.push({ width, zoom, rangeEnd, key: 'restoreButton', observed: measured.resume });
            if (measured.overflow > 1) restoreReflowFindings.push({ width, zoom, rangeEnd, key: 'noPageOverflow', observed: measured.overflow });
            if (measured.clipped.length) restoreReflowFindings.push({ width, zoom, rangeEnd, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
          }
        }
      } finally {
        await restoreContext.close();
      }
    }
    // 本番の設定面はホームとも出題面とも別DOMである。範囲の入力欄は常に出ている（2026-12 の範囲選択 v02 から折りたたまない）。
    // Sample horizontal overflow on every animation frame, then check the
    // complete layout. The intentional vertical clipping while a fold opens
    // must not be confused with a clipped, settled control.
    const measureRangeMotion = async () => page.evaluate(async () => {
      const screen = document.querySelector<HTMLElement>('.range-picker')!;
      let overflow = 0;
      const started = performance.now();
      let quiet = 0;
      while (quiet < 2) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        overflow = Math.max(overflow, document.documentElement.scrollWidth - document.documentElement.clientWidth,
          screen.scrollWidth - screen.clientWidth);
        // 首数の吹き出しの揺れのような、繰り返し続ける飾りの動きは待たない。
        const running = screen.getAnimations({ subtree: true }).some(animation =>
          animation.effect?.getComputedTiming().iterations !== Infinity && (animation.playState === 'running' || animation.pending));
        quiet = running ? 0 : quiet + 1;
        if (performance.now() - started > 2500) throw new Error('range-picker animation did not settle');
      }
      return overflow;
    });
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=1&to=10`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: /^本番/ }).click();
        await page.waitForSelector('.range-picker');
        await page.evaluate(size => { document.documentElement.style.fontSize = size; }, `${16 * zoom}px`);
        const routeOverflow = await measureRangeMotion();
        if (routeOverflow > 1) rangePickerReflowFindings.push({ width, zoom, key: 'routeMotionOverflow', observed: routeOverflow });
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          // 閉じた「？」の説明は描かれていないので測らない。首数の吹き出しは入力欄の上に浮かぶ飾りで、
          // 揺れと影のぶん器より広く測れるが、文字は切れていない。
          const scope = [...document.querySelectorAll<HTMLElement>('.range-picker, .range-picker *')]
            .filter((element) => !element.classList.contains('sr-only') && element.checkVisibility()
              && !element.closest('.hy-range-v02-count'));
          // 1 行の入力欄は字の上下の余白で 2〜3px 縦に溢れて測れるが、字は欠けない。縦は入力欄以外で 2px まで丸め差として許す。
          const clipped = scope
            .filter((element) => element.scrollWidth > element.clientWidth + 1
              || (element.tagName !== 'INPUT' && element.scrollHeight > element.clientHeight + 2))
            .map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const authorButtons = [...document.querySelectorAll<HTMLButtonElement>('.range-picker .answer-mode button')];
          const authorYes = authorButtons.find((button) => button.textContent === 'あり');
          const visibleRangeInputs = document.querySelectorAll<HTMLInputElement>('.range-picker input[type="number"]').length;
          return { clipped, overflow, authorSettingPresent: Boolean(authorYes), authorSettingChecked: authorYes?.getAttribute('aria-pressed') === 'true', visibleRangeInputs };
        }, `${16 * zoom}px`);
        rangePickerReflowCases += 1;
        if (!measured.authorSettingPresent) rangePickerReflowFindings.push({ width, zoom, key: 'authorSettingPresent', observed: false });
        if (!measured.authorSettingChecked) rangePickerReflowFindings.push({ width, zoom, key: 'authorSettingDefault', observed: false });
        if (measured.visibleRangeInputs !== 2) rangePickerReflowFindings.push({ width, zoom, key: 'rangeInputsVisible', observed: measured.visibleRangeInputs });
        if (measured.overflow > 1) rangePickerReflowFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) rangePickerReflowFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
        console.log(`check:overflow: 本番の範囲選択 ${width}px 文字${zoom * 100}% 違反 ${rangePickerReflowFindings.filter((finding) => finding.width === width && finding.zoom === zoom).length}件`);
      }
    }
    // 発注059 F-2: session はホームや採点画面と別の DOM なので、必ず出題まで遷移して測る。
    // .sr-only は視覚的に隠すため1pxへ縮める要素であり、器の切れではない。
    // .question-text--vertical は縦書きの列を横にたどるための横スクロール領域で、下の名指し対象には含めない。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=1&to=1`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: /^歌本文/ }).click();
        await page.waitForSelector('.range-picker');
        await startRange();
        await page.waitForSelector('.session-controls');
        await ensureVertical();
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          const targets = [
            ['header', document.querySelector<HTMLElement>('.session .hy-nav-v03')],
            ['back', document.querySelector<HTMLElement>('.session .hy-nav-v03-left button')],
            ['title', document.querySelector<HTMLElement>('.session .hy-nav-v03 h1')],
            ['suspend', document.querySelector<HTMLElement>('.session .hy-nav-v03-right button')],
            ['session-controls', document.querySelector<HTMLElement>('.session-controls')],
          ] as const;
          // 文字拡大時の Chromium は flex 境界で最大2pxの整数丸め差を返す。
          // 2px超は内容が隠れるため違反にする。ここは session の名指し対象だけの許容である。
          const clipped = targets.filter(([, element]) => !element || element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2)
            .map(([name, element]) => ({ name, width: element?.clientWidth ?? null, scrollWidth: element?.scrollWidth ?? null, height: element?.clientHeight ?? null, scrollHeight: element?.scrollHeight ?? null }));
          const verticalQuestion = document.querySelector<HTMLElement>('.question-text--vertical');
          const questionRect = verticalQuestion?.getBoundingClientRect();
          const verticalScrollIsAvailable = Boolean(verticalQuestion && getComputedStyle(verticalQuestion).overflowX !== 'visible');
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          document.documentElement.style.fontSize = '';
          return { clipped, overflow, verticalQuestionPresent: Boolean(verticalQuestion), verticalScrollIsAvailable, verticalQuestionCenterOffset: questionRect ? Math.abs((questionRect.left + questionRect.width / 2) - window.innerWidth / 2) : null };
        }, `${16 * zoom}px`);
        await setWriting('horizontal');
        const numberDisplay = await page.evaluate(() => ({
          // 歌番号は歌の流れの中に 1 つだけ置く（2026-12 の出題画面、進捗の文字盤とは別）。
          count: document.querySelectorAll('.session .question-number').length,
        }));
        // 発注074 工程4・工程8: 横書きの出題画面に引かれている**区切り線の本数**を数える。
        // 距離では区別できない——基準線の引き方へ戻しても、最も近い2本の間隔は 42.6px のままで、
        // 増えるのは本数だけだった（実測）。**押せる部品と空欄の枠は区切り線ではないので数えない。**
        const structuralRules = await page.evaluate(() => {
          const names: string[] = [];
          for (const element of document.querySelectorAll<HTMLElement>('.session, .session *')) {
            const style = getComputedStyle(element);
            if (style.display === 'none' || element.classList.contains('sr-only')) continue;
            if (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY', 'SPAN'].includes(element.tagName)) continue;
            const rect = element.getBoundingClientRect();
            if (rect.width === 0) continue;
            const visible = (side: 'Top' | 'Bottom') =>
              parseFloat(style[`border${side}Width`]) > 0
              && style[`border${side}Style`] !== 'none'
              && !style[`border${side}Color`].startsWith('rgba(0, 0, 0, 0)');
            const name = element.className || element.tagName;
            if (visible('Top')) names.push(`${name}:top`);
            if (visible('Bottom')) names.push(`${name}:bottom`);
          }
          return names;
        });
        sessionReflowCases += 1;
        if (!measured.verticalQuestionPresent) sessionReflowFindings.push({ width, zoom, key: 'verticalQuestionPresent', observed: false });
        if (!measured.verticalScrollIsAvailable) sessionReflowFindings.push({ width, zoom, key: 'verticalQuestionScrollAvailable', observed: false });
        if (width >= 1024 && (measured.verticalQuestionCenterOffset === null || measured.verticalQuestionCenterOffset > 1)) sessionReflowFindings.push({ width, zoom, key: 'verticalQuestionCentered', observed: measured.verticalQuestionCenterOffset });
        if (numberDisplay.count !== 1) sessionReflowFindings.push({ width, zoom, key: 'songNumberAppearsOnce', observed: numberDisplay });
        // 2026-12 の出題画面は、見出しと進捗の下に線を引かず、歌の器の下の手描きの線 1 本だけになった。
        // 器の上にもう 1 本引くと近接して二重に見える（㉘）。0 本でも落ちるので、実在の確認を兼ねる。
        if (structuralRules.length !== 1) sessionReflowFindings.push({ width, zoom, key: 'horizontalRuleCount', observed: structuralRules });
        if (measured.overflow > 1) sessionReflowFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) sessionReflowFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped });
        console.log(`check:overflow: 出題画面 ${width}px 文字${zoom * 100}% 違反 ${sessionReflowFindings.filter((finding) => finding.width === width && finding.zoom === zoom).length}件`);
      }
    }
    // 発注074 工程10・15: 本番の出題画面（縦書き・横書き）と、本番の作者問題を測る。
    // 練習側だけを測っていたため、本番の PC 幅の崩れは 073 の走査群をすり抜けていた。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=1&to=10`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: /^本番/ }).click();
        await page.waitForSelector('.range-picker');
        await startRange();
        await page.waitForSelector('input[placeholder], .answer-choices button', { timeout: 15000 });
        await ensureVertical();
        const measureAxis = async (rootFontSize: string) => page.evaluate((fontSize) => {
          document.documentElement.style.fontSize = fontSize;
          document.documentElement.getBoundingClientRect();
          const centerOf = (element: HTMLElement | null) => {
            if (!element) return null;
            const rect = element.getBoundingClientRect();
            return rect.width === 0 ? null : rect.left + rect.width / 2;
          };
          const sheet = document.querySelector<HTMLElement>('.question-text');
          const choices = document.querySelector<HTMLElement>('.answer-choices');
          const unknown = [...document.querySelectorAll<HTMLButtonElement>('.answer-controls button')]
            .find((button) => button.textContent === 'わからない！') ?? null;
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const clipped = [...document.querySelectorAll<HTMLElement>('.question-text, .answer-controls, .answer-controls *')]
            .filter((element) => !element.classList.contains('sr-only') && !element.classList.contains('question-text--vertical') && !element.classList.contains('answer-choices') && element.scrollWidth > element.clientWidth + 1)
            .map((element) => element.className || element.tagName);
          /**
           * **器が中央にあることは、中身が中央にあることを意味しない。**
           * 候補は direction: rtl で並ぶので、詰め先を指定しないと器いっぱいの幅を持ったまま
           * 中身だけが右端へ寄る。器の中心を測っていた間、この状態は緑だった（2026-09-07 実測）。
           * ここは **候補ボタンの左右の端**から中心を採る。
           */
          const contentCenterOf = (element: HTMLElement | null) => {
            const items = element ? [...element.querySelectorAll<HTMLElement>("button")] : [];
            if (items.length === 0) return null;
            const rects = items.map((item) => item.getBoundingClientRect());
            const left = Math.min(...rects.map((rect) => rect.left));
            const right = Math.max(...rects.map((rect) => rect.right));
            return right - left === 0 ? null : left + (right - left) / 2;
          };
          const viewportCenter = window.innerWidth / 2;
          document.documentElement.style.fontSize = '';
          return {
            isAuthor: Boolean(document.querySelector('.question-poem--author')),
            vertical: Boolean(document.querySelector('.question-text--vertical')),
            sheetOffset: centerOf(sheet) === null ? null : Math.abs(centerOf(sheet)! - viewportCenter),
            choicesOffset: centerOf(choices) === null || centerOf(sheet) === null ? null : Math.abs(centerOf(choices)! - centerOf(sheet)!),
            choicesContentOffset: contentCenterOf(choices) === null || centerOf(sheet) === null ? null : Math.abs(contentCenterOf(choices)! - centerOf(sheet)!),
            unknownOffset: centerOf(unknown) === null || centerOf(sheet) === null ? null : Math.abs(centerOf(unknown)! - centerOf(sheet)!),
            overflow, clipped,
          };
        }, rootFontSize);
        const blank = await measureAxis(`${16 * zoom}px`);
        examSessionCases += 1;
        if (blank.isAuthor) examSessionFindings.push({ width, zoom, key: 'examFirstQuestionIsBlank', observed: blank.isAuthor });
        if (!blank.vertical) examSessionFindings.push({ width, zoom, key: 'examVerticalSheetPresent', observed: false });
        if (width >= 1024 && (blank.sheetOffset === null || blank.sheetOffset > 1)) examSessionFindings.push({ width, zoom, key: 'examSheetCentered', observed: blank.sheetOffset });
        if (blank.overflow > 1) examSessionFindings.push({ width, zoom, key: 'examNoPageOverflow', observed: blank.overflow });
        if (blank.clipped.length) examSessionFindings.push({ width, zoom, key: 'examNoClipping', observed: blank.clipped.slice(0, 4) });
        // 本番は穴埋めと作者を交互に出す（発注062）。**次の問が作者問題である。**
        await page.locator('input[placeholder]').fill('あ');
        await page.getByRole('button', { name: '記録して次へ' }).click();
        await page.waitForSelector('.answer-choices button', { timeout: 15000 });
        const author = await measureAxis(`${16 * zoom}px`);
        examSessionCases += 1;
        // 作者問題が出ていなければ、以下の軸は 1 度も測っていない。
        if (!author.isAuthor) examSessionFindings.push({ width, zoom, key: 'examAuthorQuestionReached', observed: author.isAuthor });
        if (width >= 1024 && (author.sheetOffset === null || author.sheetOffset > 1)) examSessionFindings.push({ width, zoom, key: 'examAuthorSheetCentered', observed: author.sheetOffset });
        if (author.choicesOffset === null || author.choicesOffset > 1) examSessionFindings.push({ width, zoom, key: 'examAuthorChoicesShareAxis', observed: author.choicesOffset });
        if (author.choicesContentOffset === null || author.choicesContentOffset > 1) examSessionFindings.push({ width, zoom, key: 'examAuthorChoicesContentCentered', observed: author.choicesContentOffset });
        if (author.unknownOffset === null || author.unknownOffset > 1) examSessionFindings.push({ width, zoom, key: 'examAuthorUnknownSharesAxis', observed: author.unknownOffset });
        if (author.overflow > 1) examSessionFindings.push({ width, zoom, key: 'examAuthorNoPageOverflow', observed: author.overflow });
        if (author.clipped.length) examSessionFindings.push({ width, zoom, key: 'examAuthorNoClipping', observed: author.clipped.slice(0, 4) });
        console.log(`check:overflow: 本番の出題画面 ${width}px 文字${zoom * 100}% 違反 ${examSessionFindings.filter((finding) => finding.width === width && finding.zoom === zoom).length}件`);
      }
    }
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=1&to=10`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: /^本番/ }).click();
        await page.waitForSelector('.range-picker');
        await startRange();
        // 発注062以降、本番は穴埋めと作者が混ざる。**作者問題に入力欄は無い**ので、
        // 出ている方へ答える。どちらも出ていなければ黙って進めず、下の行数の門で落とす。
        for (let question = 0; question < 10; question += 1) {
          // 問が切り替わる一瞬、どちらの操作部も居ない。**出るまで待ってから**どちらかを選ぶ。
          // 待たずに数えると、その一瞬に「どちらも無い」と判断して途中で降りてしまう。
          await page.waitForSelector('input[placeholder], .answer-choices button', { timeout: 15000 });
          if (await page.locator('input[placeholder]').count() > 0) {
            await page.locator('input[placeholder]').fill('あ');
            await page.getByRole('button', { name: '記録して次へ' }).click();
          } else {
            await page.locator('.answer-choices button').first().click();
          }
        }
        await page.waitForSelector('.grade-list > li');
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          const elements = [...document.querySelectorAll<HTMLElement>('main *')];
          const clipped = elements.filter((element) => element.scrollWidth > element.clientWidth + 1
            || (element.matches('.grade-list') && element.style.minWidth !== ''))
            .map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const rows = document.querySelectorAll('.grade-list > li').length;
          document.documentElement.style.fontSize = '';
          return { clipped, overflow, rows, measuredElements: elements.length, heading: document.querySelector('.session > h1')?.textContent };
        }, `${16 * zoom}px`);
        if (measured.heading !== '採点する') examReflowFindings.push({ width, zoom, key: 'gradeScreenReached', observed: measured.heading });
        if (measured.rows !== 10) examReflowFindings.push({ width, zoom, key: 'gradeRowCount', observed: measured.rows });
        if (measured.measuredElements === 0) examReflowFindings.push({ width, zoom, key: 'measuredElements', observed: measured.measuredElements });
        if (measured.overflow > 1) examReflowFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) examReflowFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
        examReflowCases += 1;
        console.log(`check:overflow: 本番採点一覧 ${width}px 文字${zoom * 100}% 予定10行 実測${measured.rows}行 要素${measured.measuredElements}件 違反 ${examReflowFindings.filter((finding) => finding.width === width && finding.zoom === zoom).length}件`);
      }
    }
    // 発注057 R3: 練習の開示後は原入力が readOnly で残る。要素が出ていなければ測れていない。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        // 1番だけに絞る。掛詞の一言を持つのは 1 番の句 2 で、この範囲なら 5 句すべてが出る。
        // 種によってどの句が先に来るかは変わるので、一言が出るまで進める。出なければ下で違反にする。
        await page.goto(`${baseUrl}?from=1&to=1`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: /^歌本文/ }).click();
        await page.waitForSelector('.range-picker');
        await startRange();
        for (let attempt = 0; attempt < 5; attempt += 1) {
          await page.locator('input[placeholder]').fill('あいうえおかきくけこ');
          await page.getByRole('button', { name: '答え合わせ' }).click();
          await page.waitForSelector('.answer-retained input');
          if (await page.locator('.question-note').count() > 0) break;
          if (attempt < 4) await page.getByRole('button', { name: '次へ' }).click();
        }
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          const retained = document.querySelector<HTMLInputElement>('.answer-retained input');
          // 057 が足した表示だけを見る。session 画面の既存要素（nav-edge・縦書きの器・sr-only）は本発注の変更外で、
          // ここで拾うと 057 の緑と無関係な既存条件が混ざる。
          const scope = [...document.querySelectorAll<HTMLElement>('.answer-retained, .answer-feedback, .kana-supplement, .question-note')];
          // input は値が幅を超えると自分の中を横スクロールする。R3 は「readonly の通常 input を使う」と定めており、
          // これは器の切れではない。器そのものの幅は下の retainedWidthRatio で別に測る。
          const elements = scope.flatMap((element) => [element, ...element.querySelectorAll<HTMLElement>('*')])
            .filter((element) => !element.classList.contains('sr-only') && element.tagName !== 'INPUT');
          const clipped = elements.filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          document.documentElement.style.fontSize = '';
          const label = retained?.closest<HTMLElement>('.answer-retained');
          const retainedWidthRatio = retained && label && label.clientWidth > 0 ? retained.clientWidth / label.clientWidth : 0;
          // 3画像すべてを同じ部品のCSSで読む。開示中に表示される正解/要確認に加え、結果専用の花丸も
          // DOMへ一時的に置くことで、未表示の状態を「測った」と誤認しない。
          const blendProbe = document.createElement('div');
          blendProbe.innerHTML = '<span class="feedback-mark feedback-mark--correct"><img></span><span class="feedback-mark feedback-mark--incorrect"><img></span><span class="perfect-mark"><img></span>';
          document.body.append(blendProbe);
          const marks = [...blendProbe.querySelectorAll<HTMLElement>('img')];
          const blendModes = marks.map((mark) => getComputedStyle(mark).mixBlendMode);
          blendProbe.remove();
          // 発注074 工程17。**守りたいのは「白い箱が出ないこと」であって「乗算であること」ではない。**
          // 実画面の画像を、実際に効いている合成方法で背景の上へ描き、**四隅の画素**を読む。
          // 仕組みの名前ではなく狙いを直接見る。画像が出ていなければ `cornerSamples` が空になる。
          const markImage = document.querySelector<HTMLImageElement>('.answer-retained .feedback-mark img');
          let markBackground = 'rgba(0, 0, 0, 0)';
          for (let node = markImage?.parentElement ?? null; node; node = node.parentElement) {
            const value = getComputedStyle(node).backgroundColor;
            if (value && value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') { markBackground = value; break; }
          }
          const toRgb = (color: string): number[] => {
            const probe = document.createElement('canvas');
            probe.width = 1; probe.height = 1;
            const context = probe.getContext('2d')!;
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
          };
          let cornerSamples: number[][] = [];
          let markBackgroundRgb: number[] = [];
          if (markImage && markImage.naturalWidth > 0 && markImage.complete) {
            const canvas = document.createElement('canvas');
            canvas.width = markImage.naturalWidth;
            canvas.height = markImage.naturalHeight;
            const context = canvas.getContext('2d')!;
            context.fillStyle = markBackground;
            context.fillRect(0, 0, canvas.width, canvas.height);
            const markStyle = getComputedStyle(markImage);
            const blend = markStyle.mixBlendMode;
            // 合成方法だけでなく `filter` も画面と同じにする。片方だけでは、画面で見えている
            // 色と違うものを測ることになる（発注074 工程17）。
            if (markStyle.filter && markStyle.filter !== 'none') context.filter = markStyle.filter;
            context.globalCompositeOperation = (blend === 'normal' ? 'source-over' : blend) as GlobalCompositeOperation;
            context.drawImage(markImage, 0, 0);
            context.filter = 'none';
            cornerSamples = [[0, 0], [canvas.width - 1, 0], [0, canvas.height - 1], [canvas.width - 1, canvas.height - 1]]
              .map(([x, y]) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3));
            markBackgroundRgb = toRgb(markBackground);
          }
          const retainedMark = document.querySelector<HTMLElement>('.answer-retained .feedback-mark');
          const retainedRect = retained?.getBoundingClientRect();
          const markRect = retainedMark?.getBoundingClientRect();
          return { clipped, overflow, measuredElements: elements.length, retainedWidthRatio, retainedValue: retained?.value ?? null, retainedReadOnly: retained?.readOnly ?? null, feedback: Boolean(document.querySelector('.answer-feedback')), note: document.querySelector('.question-note')?.textContent ?? null, blendModes, retainedMarkPresent: Boolean(retainedMark), retainedMarkOverlaps: Boolean(retainedRect && markRect && markRect.right > retainedRect.left && markRect.left < retainedRect.right && markRect.bottom > retainedRect.top && markRect.top < retainedRect.bottom), retainedMarkPointerEvents: retainedMark ? getComputedStyle(retainedMark).pointerEvents : null, cornerSamples, markBackgroundRgb };
        }, `${16 * zoom}px`);
        newDisplayCases += 1;
        if (measured.retainedValue !== 'あいうえおかきくけこ') newDisplayFindings.push({ width, zoom, key: 'retainedInputPresent', observed: measured.retainedValue });
        if (measured.retainedReadOnly !== true) newDisplayFindings.push({ width, zoom, key: 'retainedInputReadOnly', observed: measured.retainedReadOnly });
        if (!measured.feedback) newDisplayFindings.push({ width, zoom, key: 'feedbackPresent', observed: false });
        if (measured.blendModes.length === 0 || measured.blendModes.some((mode) => mode === 'normal')) newDisplayFindings.push({ width, zoom, key: 'feedbackImagesBlendWithBackground', observed: measured.blendModes });
        if (!measured.retainedMarkPresent || measured.retainedMarkOverlaps) newDisplayFindings.push({ width, zoom, key: 'retainedMarkDoesNotCoverAnswer', observed: { present: measured.retainedMarkPresent, overlaps: measured.retainedMarkOverlaps } });
        if (measured.retainedMarkPointerEvents !== 'none') newDisplayFindings.push({ width, zoom, key: 'retainedMarkPointerEvents', observed: measured.retainedMarkPointerEvents });
        // 隅を1つも採れていなければ、合致は何も示していない。**走査対象の実在を先に見る。**
        if (measured.cornerSamples.length !== 4 || measured.markBackgroundRgb.length !== 3) {
          newDisplayFindings.push({ width, zoom, key: 'feedbackMarkCornerSampled', observed: { corners: measured.cornerSamples.length, background: measured.markBackgroundRgb } });
        } else if (measured.cornerSamples.some((corner) => corner.some((channel, index) => channel !== measured.markBackgroundRgb[index]))) {
          newDisplayFindings.push({ width, zoom, key: 'feedbackMarkCornerMatchesBackground', observed: { corners: measured.cornerSamples, background: measured.markBackgroundRgb } });
        }
        // 一言が出ていなければ、その行を 1 度も測っていない。緑は証拠にならない。
        if (!measured.note?.includes('掛詞')) newDisplayFindings.push({ width, zoom, key: 'questionNoteMeasured', observed: measured.note });
        if (measured.measuredElements === 0) newDisplayFindings.push({ width, zoom, key: 'measuredElements', observed: 0 });
        // 器いっぱいに置かれていること。狭い器へ縮むと、残した入力の見える範囲が減る。
        if (measured.retainedWidthRatio < 0.7) newDisplayFindings.push({ width, zoom, key: 'retainedInputFillsRow', observed: measured.retainedWidthRatio });
        if (measured.overflow > 1) newDisplayFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) newDisplayFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
      }
    }
    // 発注057 R4: 紙の採点で △ を選んだ行の補足を測る。選ばなければ補足は DOM に無く、緑は証拠にならない。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=1&to=10`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: /^本番/ }).click();
        await page.waitForSelector('.range-picker');
        await page.getByRole('button', { name: '紙に書く' }).click();
        await startRange();
        for (let question = 0; question < 10; question += 1) await page.getByRole('button', { name: '次へ' }).click();
        await page.waitForSelector('.grade-list > li');
        // 発注065 工程4以降、**歴史的仮名遣いと現代仮名遣いが同じ語の行には△が無い。**
        // 1行目を無条件に押すと、その行が該当したときに止まる。**△のある行を探して押す。**
        // 1行も無ければ測る対象が存在しないので、下で違反として扱う（黙って緑にしない）。
        const triangle = page.locator('.grade-list > li button', { hasText: /^△$/ }).first();
        const hasTriangle = await triangle.count() > 0;
        if (hasTriangle) await triangle.click();
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          const selected = document.querySelector<HTMLElement>('.grade-list > li:has(button[aria-pressed="true"])');
          const elements = [...document.querySelectorAll<HTMLElement>('.grade-list, .grade-list *, .kana-supplement')].filter((element) => !element.classList.contains('sr-only'));
          const clipped = elements.filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const supplements = selected?.querySelectorAll('.kana-supplement').length ?? 0;
          const noteCount = [...document.querySelectorAll<HTMLElement>('main p')].filter((element) => element.textContent === '△は現代仮名遣いで書けた場合です。').length;
          document.documentElement.style.fontSize = '';
          return { clipped, overflow, measuredElements: elements.length, supplements, noteCount, correct: selected?.textContent?.includes('正解：') ?? false };
        }, `${16 * zoom}px`);
        newDisplayCases += 1;
        if (measured.noteCount !== 1) newDisplayFindings.push({ width, zoom, key: 'paperPartialNoteOnce', observed: measured.noteCount });
        // 2026-09-06: 表示を「正解：漢字（歴史的仮名遣い）」＋「△現代（現代仮名遣い）」へ改めた。
        // 旧文言 `歴史的仮名遣い：` を探していたため、補足は出ているのに違反として出ていた。
        // **補足の実在（supplements）と正解行の両方**を見る。片方だけだと、空の行でも通る。
        // △のある行が1つも無ければ、この群は何も測っていない。走査対象の実在を先に見る。
        if (!hasTriangle) newDisplayFindings.push({ width, zoom, key: 'paperTriangleRowExists', observed: false });
        if (!measured.correct) newDisplayFindings.push({ width, zoom, key: 'paperCorrectLine', observed: measured.correct });
        if (measured.supplements < 1) newDisplayFindings.push({ width, zoom, key: 'paperSupplementPresent', observed: measured.supplements });
        if (measured.measuredElements === 0) newDisplayFindings.push({ width, zoom, key: 'measuredElements', observed: 0 });
        if (measured.overflow > 1) newDisplayFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) newDisplayFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
      }
    }
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${baseUrl}?from=1&to=1`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: '作者', exact: true }).click();
        await page.waitForSelector('.range-picker');
        await startRange();
        await page.waitForSelector('.answer-choices');
        await ensureVertical();
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          const choices = [...document.querySelectorAll<HTMLElement>('.answer-choices button')];
          const scope = [...document.querySelectorAll<HTMLElement>('.question-text--author, .answer-choices, .answer-choices *')]
            .filter((element) => !element.classList.contains('sr-only'));
          const clipped = scope.filter((element) => !element.classList.contains('answer-choices') && !element.classList.contains('question-text--vertical') && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1))
            .map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          document.documentElement.style.fontSize = '';
          const authorLines = [...document.querySelectorAll<HTMLElement>('.question-poem--author .question-line')];
          const choiceLefts = choices.map((choice) => choice.getBoundingClientRect().left);
          const questionRect = document.querySelector<HTMLElement>('.question-text--vertical')?.getBoundingClientRect();
          const controlsRect = document.querySelector<HTMLElement>('.question-text--vertical + .answer-controls')?.getBoundingClientRect();
          return { choices: choices.length, clipped, overflow, authorPrompt: Boolean(document.querySelector('.question-poem--author')), authorLines: authorLines.length, authorWriting: authorLines.map((line) => getComputedStyle(line).writingMode), choiceWriting: choices.map((choice) => getComputedStyle(choice).writingMode), choiceLefts, questionCenterOffset: questionRect ? Math.abs((questionRect.left + questionRect.width / 2) - window.innerWidth / 2) : null, controlsCenterOffset: controlsRect ? Math.abs((controlsRect.left + controlsRect.width / 2) - window.innerWidth / 2) : null };
        }, `${16 * zoom}px`);
        await setWriting('horizontal');
        const horizontalAuthorWriting = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.question-poem--author .question-line')].map((line) => getComputedStyle(line).writingMode));
        await ensureVertical();
        authorReflowCases += 1;
        if (measured.choices < 4 || measured.choices > 5) authorReflowFindings.push({ width, zoom, key: 'choiceCount', observed: measured.choices });
        if (!measured.authorPrompt) authorReflowFindings.push({ width, zoom, key: 'authorPromptPresent', observed: false });
        if (measured.authorLines !== 5) authorReflowFindings.push({ width, zoom, key: 'authorFiveLines', observed: measured.authorLines });
        if (measured.authorWriting.some((mode) => mode !== 'vertical-rl')) authorReflowFindings.push({ width, zoom, key: 'authorVerticalWriting', observed: measured.authorWriting });
        if (horizontalAuthorWriting.some((mode) => mode !== 'horizontal-tb')) authorReflowFindings.push({ width, zoom, key: 'authorHorizontalWriting', observed: horizontalAuthorWriting });
        if (measured.choiceWriting.some((mode) => mode !== 'vertical-rl')) authorReflowFindings.push({ width, zoom, key: 'choiceVerticalWriting', observed: measured.choiceWriting });
        if (measured.choiceLefts.some((left, index) => index > 0 && left >= measured.choiceLefts[index - 1])) authorReflowFindings.push({ width, zoom, key: 'choiceRightToLeft', observed: measured.choiceLefts });
        if (width >= 1024 && (measured.questionCenterOffset === null || measured.questionCenterOffset > 1)) authorReflowFindings.push({ width, zoom, key: 'authorQuestionCentered', observed: measured.questionCenterOffset });
        if (width >= 1024 && (measured.controlsCenterOffset === null || measured.controlsCenterOffset > 1)) authorReflowFindings.push({ width, zoom, key: 'authorControlsCentered', observed: measured.controlsCenterOffset });
        if (measured.overflow > 1) authorReflowFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) authorReflowFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
        console.log(`check:overflow: 作者問題 ${width}px 文字${zoom * 100}% 選択肢${measured.choices}件 違反 ${authorReflowFindings.filter((finding) => finding.width === width && finding.zoom === zoom).length}件`);
      }
    }
    // 発注081: 自由入力の作者問題。**選択式で上限に達した学習者にしか出ない画面である。**
    // 記録を仕込んでから開き、測り終えたら必ず消す——残すと後続の群が別の状態で測られる。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await page.evaluate(async () => {
          const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('koten');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          await new Promise<void>((resolve, reject) => {
            const transaction = database.transaction('events', 'readwrite');
            const store = transaction.objectStore('events');
            // 選択式の正答 13 回で上限 65 に達する（+5・上限 65）。
            for (let index = 0; index < 13; index += 1) {
              store.put({
                eventId: `overflow-seed-${index}`, product: 'hyakunin', poemId: 'p001',
                questionId: 'p001-author-choice', sessionId: `overflow-seed-session-${index}`,
                itemKey: 'p001:author', kind: 'answer', method: 'choice', outcome: 'correct',
                hintUsed: false, effectiveMethod: 'choice', delta: 5, localDate: '2026-09-01',
                sameSessionRepeat: false, appVersion: '0.1.0', dataVersion: 1, masteryRulesVersion: 1,
              });
            }
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
          });
          database.close();
        });
        await page.goto(`${baseUrl}?from=1&to=1`, { waitUntil: 'domcontentloaded' });
        await openLearningMethods(page);
        await page.getByRole('button', { name: '作者', exact: true }).click();
        await page.waitForSelector('.range-picker');
        await startRange();
        // **入力欄ではなく操作面の出現を待つ。** 入力欄を待つと、出題画面が壊れたときに
        // 違反ではなく待ち時間切れになり、「ビルドしていない」と誤って案内される。
        await page.waitForSelector('.session .answer-controls', { timeout: 15000 });
        await ensureVertical();
        const measured = await page.evaluate((rootFontSize) => {
          document.documentElement.style.fontSize = rootFontSize;
          document.documentElement.getBoundingClientRect();
          const scope = [...document.querySelectorAll<HTMLElement>('.question-text--author, .answer-controls, .answer-controls *')]
            .filter((element) => !element.classList.contains('sr-only'));
          const clipped = scope.filter((element) => !element.classList.contains('question-text--vertical') && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1))
            .map((element) => element.className || element.tagName);
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          document.documentElement.style.fontSize = '';
          const field = document.querySelector<HTMLElement>('.answer-field input');
          const fieldRect = field?.getBoundingClientRect() ?? null;
          return {
            clipped, overflow,
            // **この群が本当に自由入力の画面を見たかを、毎回名乗らせる。**
            // 選択肢が残っていれば、測っていたのは選択式の画面である。
            // 画面の見出し（学習方法の名前）とは別に、問の種類を読み上げ用の見出しで持つ。
            heading: document.querySelector('h1.sr-only')?.textContent ?? '',
            choices: document.querySelectorAll('.answer-choices button').length,
            inputs: document.querySelectorAll('.session input[placeholder]').length,
            authorPrompt: Boolean(document.querySelector('.question-poem--author')),
            fieldInsideViewport: fieldRect ? fieldRect.left >= -1 && fieldRect.right <= window.innerWidth + 1 : false,
          };
        }, `${16 * zoom}px`);
        await page.evaluate(async () => {
          const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('koten');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          await new Promise<void>((resolve, reject) => {
            const transaction = database.transaction('events', 'readwrite');
            transaction.objectStore('events').clear();
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
          });
          database.close();
        });
        authorFreeCases += 1;
        if (measured.heading !== '作者問題') authorFreeFindings.push({ width, zoom, key: 'authorHeading', observed: measured.heading });
        if (measured.choices !== 0) authorFreeFindings.push({ width, zoom, key: 'noChoicesOnFreeInput', observed: measured.choices });
        if (measured.inputs !== 1) authorFreeFindings.push({ width, zoom, key: 'freeInputPresent', observed: measured.inputs });
        if (!measured.authorPrompt) authorFreeFindings.push({ width, zoom, key: 'authorPromptPresent', observed: false });
        if (!measured.fieldInsideViewport) authorFreeFindings.push({ width, zoom, key: 'fieldInsideViewport', observed: false });
        if (measured.overflow > 1) authorFreeFindings.push({ width, zoom, key: 'noPageOverflow', observed: measured.overflow });
        if (measured.clipped.length) authorFreeFindings.push({ width, zoom, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
        console.log(`check:overflow: 作者問題（自由入力） ${width}px 文字${zoom * 100}% 入力欄${measured.inputs}件 選択肢${measured.choices}件 違反 ${authorFreeFindings.filter((finding) => finding.width === width && finding.zoom === zoom).length}件`);
      }
    }
    // 発注078 U2: 「わからない！」の開示。**本文と作者で別の DOM を通る。**
    // 片方だけ測ると、もう片方の行は 1 度も見ずに緑になる。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        for (const skill of ['歌本文', '作者'] as const) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(`${baseUrl}?from=1&to=1`, { waitUntil: 'domcontentloaded' });
          await openLearningMethods(page);
          await page.getByRole('button', { name: skill, exact: true }).click();
          await page.waitForSelector('.range-picker');
          await startRange();
          await page.waitForSelector('input[placeholder], .answer-choices button', { timeout: 15000 });
          await page.getByRole('button', { name: 'わからない！', exact: true }).click();
          // 開示が来る前に測ると、行が無いまま「違反 0 件」になる。**出るまで待つ。**
          await page.waitForSelector('.answer-unanswered', { timeout: 15000 });
          const measured = await page.evaluate((rootFontSize) => {
            document.documentElement.style.fontSize = rootFontSize;
            document.documentElement.getBoundingClientRect();
            const field = document.querySelector<HTMLElement>('.answer-unanswered');
            const value = field?.querySelector<HTMLElement>('.answer-unanswered__value') ?? null;
            const mark = field?.querySelector<HTMLElement>('.feedback-mark') ?? null;
            const feedback = document.querySelector<HTMLElement>('.answer-feedback');
            const scope = [...document.querySelectorAll<HTMLElement>('.answer-unanswered, .answer-unanswered *, .answer-feedback, .answer-feedback *, .kana-supplement')]
              .filter((element) => !element.classList.contains('sr-only'));
            const clipped = scope.filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.className || element.tagName);
            const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
            const valueRect = value?.getBoundingClientRect();
            const markRect = mark?.getBoundingClientRect();
            const next = [...document.querySelectorAll<HTMLButtonElement>('.answer-actions button')]
              // 最後の問題では「結果を見る」になる（2026-10-02）。どちらも開示のあとに押す同じボタンである。
              .find((button) => ['次へ', '結果を見る'].includes(button.textContent?.trim() ?? '')) ?? null;
            const valueFontSize = value ? Number.parseFloat(getComputedStyle(value).fontSize) : 0;
            document.documentElement.style.fontSize = '';
            return {
              measuredElements: scope.length,
              valueText: value?.textContent ?? null,
              // 回答欄を作らないことは、**この開示の要**である（発注078 §2）。
              editable: document.querySelectorAll('.answer-controls input, .answer-controls textarea, .answer-controls [contenteditable]').length,
              feedbackText: feedback?.textContent ?? null,
              overlaps: Boolean(valueRect && markRect && markRect.right > valueRect.left + 1 && markRect.left < valueRect.right - 1
                && markRect.bottom > valueRect.top + 1 && markRect.top < valueRect.bottom - 1),
              nextHeight: next ? next.getBoundingClientRect().height : 0,
              valueFontSize, overflow, clipped,
            };
          }, `${16 * zoom}px`);
          unansweredCases += 1;
          if (measured.valueText !== '回答なし') unansweredFindings.push({ width, zoom, skill, key: 'unansweredValuePresent', observed: measured.valueText });
          if (measured.editable !== 0) unansweredFindings.push({ width, zoom, skill, key: 'noAnswerInputAfterReveal', observed: measured.editable });
          if (!measured.feedbackText?.includes('要確認！')) unansweredFindings.push({ width, zoom, skill, key: 'needsReviewNoticePresent', observed: measured.feedbackText });
          if (!measured.feedbackText?.includes('正解：')) unansweredFindings.push({ width, zoom, skill, key: 'answerRevealed', observed: measured.feedbackText });
          if (measured.overlaps) unansweredFindings.push({ width, zoom, skill, key: 'markDoesNotCoverValue', observed: measured.overlaps });
          if (measured.nextHeight < 44) unansweredFindings.push({ width, zoom, skill, key: 'nextButtonTouchTarget', observed: measured.nextHeight });
          // 1 行に収めるための文字縮小を禁じる。**200% にした人の読みを元へ戻さない。**
          if (measured.valueFontSize < 16 * zoom - 0.5) unansweredFindings.push({ width, zoom, skill, key: 'valueTextNotShrunk', observed: measured.valueFontSize });
          if (measured.measuredElements === 0) unansweredFindings.push({ width, zoom, skill, key: 'measuredElements', observed: 0 });
          if (measured.overflow > 1) unansweredFindings.push({ width, zoom, skill, key: 'noPageOverflow', observed: measured.overflow });
          if (measured.clipped.length) unansweredFindings.push({ width, zoom, skill, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
          console.log(`check:overflow: わからないの開示（${skill}） ${width}px 文字${zoom * 100}% 違反 ${unansweredFindings.filter((finding) => finding.width === width && finding.zoom === zoom && finding.skill === skill).length}件`);
        }
      }
    }
    // 発注079: 作者の開示。**正答と誤答で色も印も違う。** 先頭と 2 番目の候補を押し分け、
    // 両方の判定を実際に通ったことを最後に数で確かめる。
    for (const width of widths) {
      for (const zoom of zoomLevels) {
        for (const pick of [0, 1]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(`${baseUrl}?from=1&to=1`, { waitUntil: 'domcontentloaded' });
          await openLearningMethods(page);
          await page.getByRole('button', { name: '作者', exact: true }).click();
          await page.waitForSelector('.range-picker');
          await startRange();
          await page.waitForSelector('.answer-choices button');
          await page.locator('.answer-choices button').nth(pick).click();
          // 開示が来る前に測ると、選択肢が押せるままの画面を測ってしまう。**出るまで待つ。**
          await page.waitForSelector('.answer-choice--answer', { timeout: 15000 });
          const measured = await page.evaluate((rootFontSize) => {
            document.documentElement.style.fontSize = rootFontSize;
            document.documentElement.getBoundingClientRect();
            const choices = [...document.querySelectorAll<HTMLButtonElement>('.answer-choices button')];
            const chosen = document.querySelector<HTMLElement>('.answer-choice--chosen');
            const answer = document.querySelector<HTMLElement>('.answer-choice--answer');
            const scope = [...document.querySelectorAll<HTMLElement>('.answer-choices, .answer-choices *, .answer-feedback, .answer-feedback *')]
              .filter((element) => !element.classList.contains('sr-only'));
            const clipped = scope.filter((element) => !element.classList.contains('answer-choices') && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1))
              .map((element) => element.className || element.tagName);
            const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
            const next = [...document.querySelectorAll<HTMLButtonElement>('.answer-actions button')]
              // 最後の問題では「結果を見る」になる（2026-10-02）。どちらも開示のあとに押す同じボタンである。
              .find((button) => ['次へ', '結果を見る'].includes(button.textContent?.trim() ?? '')) ?? null;
            const chosenRect = chosen?.getBoundingClientRect();
            const answerRect = answer?.getBoundingClientRect();
            const smallest = Math.min(...choices.map((choice) => choice.getBoundingClientRect().height));
            // 押せなくしたうえに薄くすると、選んだ答えも正解も読めなくなる（発注079）。
            const opacities = choices.map((choice) => Number.parseFloat(getComputedStyle(choice).opacity));
            document.documentElement.style.fontSize = '';
            return {
              choiceCount: choices.length,
              allDisabled: choices.every((choice) => choice.disabled),
              chosenCount: document.querySelectorAll('.answer-choice--chosen').length,
              answerCount: document.querySelectorAll('.answer-choice--answer').length,
              markCount: document.querySelectorAll('.answer-choices img').length,
              chosenIsAnswer: Boolean(chosen && answer && chosen === answer),
              sameRect: Boolean(chosenRect && answerRect && chosenRect.left === answerRect.left && chosenRect.top === answerRect.top),
              minChoiceHeight: Number.isFinite(smallest) ? smallest : 0,
              minOpacity: opacities.length ? Math.min(...opacities) : 0,
              nextHeight: next ? next.getBoundingClientRect().height : 0,
              measuredElements: scope.length, overflow, clipped,
            };
          }, `${16 * zoom}px`);
          authorRevealCases += 1;
          if (measured.chosenIsAnswer) authorRevealCorrectSeen += 1; else authorRevealIncorrectSeen += 1;
          const label = measured.chosenIsAnswer ? '正答' : '誤答';
          if (measured.choiceCount < 4) authorRevealFindings.push({ width, zoom, pick: label, key: 'choicesRemainAfterReveal', observed: measured.choiceCount });
          if (!measured.allDisabled) authorRevealFindings.push({ width, zoom, pick: label, key: 'choicesDisabledAfterReveal', observed: measured.allDisabled });
          if (measured.chosenCount !== 1) authorRevealFindings.push({ width, zoom, pick: label, key: 'oneChosenChoice', observed: measured.chosenCount });
          if (measured.answerCount !== 1) authorRevealFindings.push({ width, zoom, pick: label, key: 'oneAnswerChoice', observed: measured.answerCount });
          // 印は「自分の答え」にだけ 1 つ。正解の選択肢に印を足すと「当てた」意味に読める。
          if (measured.markCount !== 1) authorRevealFindings.push({ width, zoom, pick: label, key: 'oneMarkOnChosenOnly', observed: measured.markCount });
          if (!measured.chosenIsAnswer && measured.sameRect) authorRevealFindings.push({ width, zoom, pick: label, key: 'chosenAndAnswerAreDifferentChoices', observed: measured.sameRect });
          if (measured.minOpacity < 1) authorRevealFindings.push({ width, zoom, pick: label, key: 'revealedChoicesNotFaded', observed: measured.minOpacity });
          if (measured.minChoiceHeight < 44) authorRevealFindings.push({ width, zoom, pick: label, key: 'choiceTouchTarget', observed: measured.minChoiceHeight });
          if (measured.nextHeight < 44) authorRevealFindings.push({ width, zoom, pick: label, key: 'nextButtonTouchTarget', observed: measured.nextHeight });
          if (measured.measuredElements === 0) authorRevealFindings.push({ width, zoom, pick: label, key: 'measuredElements', observed: 0 });
          if (measured.overflow > 1) authorRevealFindings.push({ width, zoom, pick: label, key: 'noPageOverflow', observed: measured.overflow });
          if (measured.clipped.length) authorRevealFindings.push({ width, zoom, pick: label, key: 'noClipping', observed: measured.clipped.slice(0, 4) });
          console.log(`check:overflow: 作者の開示（${label}） ${width}px 文字${zoom * 100}% 違反 ${authorRevealFindings.filter((finding) => finding.width === width && finding.zoom === zoom && finding.pick === label).length}件`);
        }
      }
    }
    await context.close();
  } catch (error) {
    for (const page of browser.contexts().flatMap((context) => context.pages())) {
      const state = await page.evaluate(() => ({
        url: location.href, now: Math.round(performance.now()),
        clicks: (window as unknown as { overflowCheckClicks?: string[] }).overflowCheckClicks?.slice(-5),
        expanded: [...document.querySelectorAll('[aria-expanded="true"]')].map((element) => element.id || element.textContent?.trim().slice(0, 20)),
        text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300),
      })).catch(() => null);
      console.error(`check:overflow: 止まったときの画面 ${sanitizeOutput(JSON.stringify(state))}`);
    }
    throw error;
  } finally { await browser.close(); }
} catch (error) {
  aborted = true;
  const details = error instanceof Error ? [error.message, error.stack].filter(Boolean).join('\n') : '';
  console.error(`check:overflow: 検査を起動できません。事前に npm run build を実行してください。${details ? ` ${sanitizeOutput(details)}` : ''}`);
  if (serverLog.trim()) console.error('check:overflow: preview サーバの出力: ' + sanitizeOutput(serverLog.trim().slice(-600)));
  process.exitCode = 1;
} finally { server.kill(); }

if (aborted) {
  console.error('check:overflow: 検査は完走していません。合否を判定できません。');
  process.exit(1);
}

if (scannedCases !== expectedCases) {
  console.error(`check:overflow: 検査対象が不足または過剰です（走査 ${scannedCases} 件、必要 ${expectedCases} 件ちょうど）`);
  process.exit(1);
}

if (reflowCases !== expectedReflowCases) {
  console.error(`check:overflow: 拡大時の走査が不足または過剰です（走査 ${reflowCases} 件、必要 ${expectedReflowCases} 件ちょうど）`);
  process.exit(1);
}

if (onboardingReflowCases !== expectedOnboardingReflowCases) {
  console.error(`check:overflow: 初回設定ダイアログの走査が不足または過剰です（走査 ${onboardingReflowCases} 件、必要 ${expectedOnboardingReflowCases} 件ちょうど）`);
  process.exit(1);
}

console.log(`check:overflow: 初回設定ダイアログの走査 ${onboardingReflowCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${onboardingReflowFindings.length} 件`);
for (const finding of onboardingReflowFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (onboardingReflowFindings.length) process.exitCode = 1;

if (examReflowCases !== expectedExamReflowCases) {
  console.error(`check:overflow: 本番採点一覧の走査が不足または過剰です（走査 ${examReflowCases} 件、必要 ${expectedExamReflowCases} 件ちょうど）`);
  process.exit(1);
}

if (rangePickerReflowCases !== expectedRangePickerReflowCases) {
  console.error(`check:overflow: 本番の範囲選択の走査が不足または過剰です（走査 ${rangePickerReflowCases} 件、必要 ${expectedRangePickerReflowCases} 件ちょうど）`);
  process.exit(1);
}

console.log(`check:overflow: 拡大時の走査 ${reflowCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${reflowFindings.length} 件`);
for (const finding of reflowFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (reflowFindings.length) process.exitCode = 1;

if (newDisplayCases !== expectedNewDisplayCases) {
  console.error(`check:overflow: 057の新しい表示の走査が不足または過剰です（走査 ${newDisplayCases} 件、必要 ${expectedNewDisplayCases} 件ちょうど）`);
  process.exit(1);
}

if (sessionReflowCases !== expectedSessionReflowCases) {
  console.error(`check:overflow: 出題画面の走査が不足または過剰です（走査 ${sessionReflowCases} 件、必要 ${expectedSessionReflowCases} 件ちょうど）`);
  process.exit(1);
}

if (examSessionCases !== expectedExamSessionCases) {
  console.error(`check:overflow: 本番の出題画面の走査が不足または過剰です（走査 ${examSessionCases} 件、必要 ${expectedExamSessionCases} 件ちょうど）`);
  process.exit(1);
}

if (authorReflowCases !== expectedAuthorReflowCases) {
  console.error(`check:overflow: 作者問題の走査が不足または過剰です（走査 ${authorReflowCases} 件、必要 ${expectedAuthorReflowCases} 件ちょうど）`);
  process.exit(1);
}

if (authorFreeCases !== expectedAuthorFreeCases) {
  console.error(`check:overflow: 作者問題（自由入力）の走査が不足または過剰です（走査 ${authorFreeCases} 件、必要 ${expectedAuthorFreeCases} 件ちょうど）`);
  process.exit(1);
}

console.log(`check:overflow: 作者問題（自由入力）の走査 ${authorFreeCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${authorFreeFindings.length} 件`);
for (const finding of authorFreeFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (authorFreeFindings.length) process.exitCode = 1;

if (authorRevealCases !== expectedAuthorRevealCases) {
  console.error(`check:overflow: 作者の開示の走査が不足または過剰です（走査 ${authorRevealCases} 件、必要 ${expectedAuthorRevealCases} 件ちょうど）`);
  process.exit(1);
}

// 正答と誤答は配色も印も違う。片方しか通っていなければ、もう片方は 1 度も見ていない。
if (authorRevealCorrectSeen === 0 || authorRevealIncorrectSeen === 0) {
  console.error(`check:overflow: 作者の開示で正答と誤答の両方を通っていません（正答 ${authorRevealCorrectSeen} 件、誤答 ${authorRevealIncorrectSeen} 件）`);
  process.exit(1);
}

console.log(`check:overflow: 作者の開示の走査 ${authorRevealCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')} × 正答 ${authorRevealCorrectSeen}件/誤答 ${authorRevealIncorrectSeen}件）、違反 ${authorRevealFindings.length} 件`);
for (const finding of authorRevealFindings) console.log(`${finding.pick} ${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (authorRevealFindings.length) process.exitCode = 1;

if (unansweredCases !== expectedUnansweredCases) {
  console.error(`check:overflow: わからないの開示の走査が不足または過剰です（走査 ${unansweredCases} 件、必要 ${expectedUnansweredCases} 件ちょうど）`);
  process.exit(1);
}

console.log(`check:overflow: わからないの開示の走査 ${unansweredCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')} × 歌本文/作者）、違反 ${unansweredFindings.length} 件`);
for (const finding of unansweredFindings) console.log(`${finding.skill} ${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (unansweredFindings.length) process.exitCode = 1;

if (restoreReflowCases !== expectedRestoreReflowCases) {
  console.error(`check:overflow: 復元カードの走査が不足または過剰です（走査 ${restoreReflowCases} 件、必要 ${expectedRestoreReflowCases} 件ちょうど）`);
  process.exit(1);
}

console.log(`check:overflow: 出題画面の走査 ${sessionReflowCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${sessionReflowFindings.length} 件`);
for (const finding of sessionReflowFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (sessionReflowFindings.length) process.exitCode = 1;

console.log(`check:overflow: 本番の出題画面の走査 ${examSessionCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')} × 穴埋め/作者）、違反 ${examSessionFindings.length} 件`);
for (const finding of examSessionFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (examSessionFindings.length) process.exitCode = 1;

console.log(`check:overflow: 作者問題の走査 ${authorReflowCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${authorReflowFindings.length} 件`);
for (const finding of authorReflowFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (authorReflowFindings.length) process.exitCode = 1;

console.log(`check:overflow: 復元カードの走査 ${restoreReflowCases} 件（20/21首 × 幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${restoreReflowFindings.length} 件`);
for (const finding of restoreReflowFindings) console.log(`${finding.rangeEnd}首 ${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (restoreReflowFindings.length) process.exitCode = 1;

console.log(`check:overflow: 057の新しい表示の走査 ${newDisplayCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')} × 開示/紙△）、違反 ${newDisplayFindings.length} 件`);
for (const finding of newDisplayFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (newDisplayFindings.length) process.exitCode = 1;

console.log(`check:overflow: 本番採点一覧の走査 ${examReflowCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${examReflowFindings.length} 件`);
for (const finding of examReflowFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (examReflowFindings.length) process.exitCode = 1;

console.log(`check:overflow: 本番の範囲選択の走査 ${rangePickerReflowCases} 件（幅 ${widths.join('/')} × 文字 ${zoomLevels.map((z) => `${z * 100}%`).join('/')}）、違反 ${rangePickerReflowFindings.length} 件`);
for (const finding of rangePickerReflowFindings) console.log(`${finding.width}px 文字${finding.zoom * 100}% ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (rangePickerReflowFindings.length) process.exitCode = 1;

const failedCases = new Set(findings.map((f) => `${f.cardNo}/${f.reading}/${f.width}`)).size;
console.log(`check:overflow: 合計 ${expectedCases} 件、合格 ${expectedCases - failedCases} 件、不合格 ${failedCases} 件（違反 ${findings.length} 件）`);
for (const finding of findings.slice(0, 50)) console.log(`${finding.cardNo}番 ${finding.reading} ${finding.width}px ${finding.key}: ${JSON.stringify(finding.observed)}`);
if (findings.length > 50) console.log(`check:overflow: 残り ${findings.length - 50} 件`);
if (!findings.length && expectedCases > 0) console.log('check:overflow: 全件合格');
if (findings.length) process.exitCode = 1;

async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try { if ((await fetch(url)).ok) return; } catch { /* preview server is starting */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('vite preview が30秒以内に応答しませんでした');
}

/**
 * 「学習方法を選ぶ」を開き、選択肢の位置が止まるまで待つ。
 * 開く途中は選択肢が動く。押した位置と離した位置が別のボタンになると、クリックは親の要素へ届き、
 * どの学習方法も始まらないまま `.range-picker` を待ち続ける（CI で時々起きた停止の原因）。
 */
async function openLearningMethods(target: any): Promise<void> {
  await target.getByRole('button', { name: '学習方法を選ぶ' }).click();
  await target.waitForSelector('#home-learning-method-panel[data-open="true"]');
  await target.evaluate(async () => {
    const panel = document.getElementById('home-learning-method-panel')!;
    const started = performance.now();
    let previous = '';
    let quiet = 0;
    // 動きが終わったあとにページの位置を直すことがあるので、位置も続けて同じになるまで見る。
    while (quiet < 5) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const moving = panel.getAnimations({ subtree: true }).some(animation =>
        animation.effect?.getComputedTiming().iterations !== Infinity && (animation.playState === 'running' || animation.pending));
      const position = [...panel.querySelectorAll('button')].map(button => {
        const rect = button.getBoundingClientRect();
        return `${rect.top},${rect.left},${rect.height}`;
      }).join('/');
      quiet = !moving && position === previous ? quiet + 1 : 0;
      previous = position;
      if (performance.now() - started > 5000) throw new Error('「学習方法を選ぶ」の開く動きが5秒以内に収まりません');
    }
  });
}

async function assertPortFree(candidate: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const probe: Server = createServer();
    probe.once('error', () => reject(new Error(`ポート ${candidate} は使用中です`)));
    probe.listen(candidate, 'localhost', () => probe.close(() => resolve()));
  });
}

function sanitizeOutput(value: string): string {
  const rootPattern = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\\/]/g, '[\\\\/]');
  return value.replace(new RegExp(rootPattern, 'gi'), '.');
}
