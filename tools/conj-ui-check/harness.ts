// check:conj-ui の土台。conj/ を配るサーバーと、画面を開いて問題を出す手順だけを持つ。
import { createServer, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export type Size = { width: number; height: number };
export type Context = {
  browser: any;
  origin: string;
  /** conj を開き、4つのモードが使えるまで待つ。storage は読み込む前に localStorage へ入れる。 */
  open(size: Size, options?: { storage?: Record<string, string>; reducedMotion?: 'reduce'; path?: string; userAgent?: string }): Promise<any>;
  /** 開いたページで起きた、受け止められていないエラー。 */
  pageErrors: string[];
};
export type Group = (context: Context) => Promise<void>;

const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const mounts: Array<[string, string]> = [['/conj/', 'conj'], ['/100/', 'packages/hyakunin/dist']];

export async function startServer(): Promise<{ server: Server; origin: string }> {
  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url || '/', 'http://localhost');
      const mount = mounts.find(([prefix]) => pathname.startsWith(prefix));
      if (!mount || request.method !== 'GET') { response.writeHead(404).end(); return; }
      const base = path.join(root, mount[1]);
      let file = path.resolve(base, decodeURIComponent(pathname.slice(mount[0].length)) || '.');
      if (file !== base && !file.startsWith(base + path.sep)) { response.writeHead(404).end(); return; }
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const body = await readFile(file);
      response.setHeader('content-type', `${types[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`);
      response.end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: `http://127.0.0.1:${(server.address() as { port: number }).port}` };
}

// 同時に読み込む画面の数。多すぎると、読み込みが時間切れになって、製品の不合格と見分けがつかない。
let loading = 0;
const waiting: Array<() => void> = [];
async function withLoadLimit<T>(work: () => Promise<T>): Promise<T> {
  while (loading >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
  loading += 1;
  try { return await work(); } finally { loading -= 1; waiting.shift()?.(); }
}

export function createContext(browser: any, origin: string): Context {
  const pageErrors: string[] = [];
  return {
    browser, origin, pageErrors,
    async open(size, options = {}) {
      const touch = size.width < 768;
      const context = await browser.newContext({ viewport: size, isMobile: touch, hasTouch: touch, reducedMotion: options.reducedMotion ?? 'no-preference', ...(options.userAgent ? { userAgent: options.userAgent } : {}) });
      // 外部への通信はしない。
      await context.route((url: URL) => url.origin !== origin, (route: any) => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      page.on('pageerror', (error: Error) => pageErrors.push(error.message));
      await page.addInitScript((storage: Record<string, string>) => {
        if (sessionStorage.getItem('conj-ui-check')) return;
        sessionStorage.setItem('conj-ui-check', '1');
        for (const [key, value] of Object.entries({ conjInstallNoticeDismissed: 'true', ...storage })) localStorage.setItem(key, value);
      }, options.storage ?? {});
      await withLoadLimit(async () => {
        await page.goto(`${origin}/conj/${options.path ?? ''}`);
        // rAF で見張ると、WebKit で rAF が途切れたときに、用意ができていても気づけない。タイマーで見張る。
        await page.waitForFunction("!document.getElementById('quizMode').disabled && window.ConjRecordReady===true && window.__conjAdjvRuntimeStatus!==undefined && window.__conjAuxExampleStatus!==undefined && window.__conjWordExampleStatus!==undefined", undefined, { timeout: 60_000, polling: 200 });
      });
      await settle(page);
      return page;
    },
  };
}

/** 描き直し（rAF と 30ms 後）が済むまで待つ。 */
export async function settle(page: any): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 80))));
}

/** 活用表で、指定した語を、全部のマスを空欄にして出す。 */
export async function showTable(page: any, id: string): Promise<void> {
  await page.evaluate(`(()=>{
    const item=items.find(entry=>entry.id===${JSON.stringify(id)});
    if(!item)throw Error('問題がありません: ${id}');
    closeEditor(false);current=item;answered=false;answers={};selected=null;
    blankSlots=new Set(allAnswerSlots().map(slot=>key(slot.row,slot.i)));
    render();closeEditor(false);
  })()`);
  await settle(page);
}

/** 空欄を正答で埋める。wrong の数だけ、先頭から誤答にする。 */
export async function fillTable(page: any, wrong = 0): Promise<void> {
  await page.evaluate(`(()=>{
    closeEditor(false);
    document.querySelectorAll('.katsuyo .editable-answer').forEach((cell,index)=>{
      const i=Number(cell.dataset.i);
      answers[key(cell.dataset.row,i)]=index<${wrong}?'誤':((targetFor(cell.dataset.row,i)||[])[0]||'');
    });
  })()`);
}

export async function saved(page: any): Promise<void> {
  await page.waitForFunction(() => !(window as any).ConjRecordSaving);
}

/** 判別で、正答か誤答の選択肢を押す（種類モードの行も合わせて答える）。 */
export async function answerQuiz(page: any, correct: boolean): Promise<void> {
  await page.evaluate(`(()=>{
    const correct=${correct};
    if(quizState.rowRequired){const row=[...document.querySelectorAll('#quizRows button,#quizRow button')].find(button=>button.dataset.row===quizState.example.row);row?.click();}
    if(quizState.answered)return;
    const ok=choice=>quizState.quizMode==='form'?choice.canonical===quizState.example.form:choice.canonicals.includes(quizState.example.conjugationType);
    const choice=quizChoices.find(entry=>!entry.outside&&ok(entry)===correct);
    [...document.querySelectorAll('#quizChoices button')].find(button=>button.dataset.canonical===choice.canonical).click();
  })()`);
  await saved(page);
}
