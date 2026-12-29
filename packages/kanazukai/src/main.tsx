import { render } from 'preact';
import { ErrorBoundary } from '@koten/shared/error-boundary';
import '../../shared/src/styles/tokens.css';
import manifest from './data/generated/manifest.json';
import words from './data/generated/words.json';
import type { KanazukaiManifest, Word } from './data/schema.ts';
import { openRecordStore } from './storage/records.ts';
import { App } from './ui/App.tsx';
import './styles.css';

/** index.html の起動画面が用意する。開発中は CSS を別に読まないので ready がない。 */
const boot = (window as { kanaBoot?: { ready: Promise<unknown> | null; fail: () => void } }).kanaBoot;
const root = document.getElementById('app')!;

async function start() {
  const store = await openRecordStore();
  render(<ErrorBoundary><App store={store} words={words as unknown as readonly Word[]} dataVersion={(manifest as KanazukaiManifest).dataVersion} search={location.search} /></ErrorBoundary>, root);
  // 起動画面（ネコと読み込みバー）は、最初の画面を描いたら外す。
  document.getElementById('boot')?.remove();
}

if (boot?.ready) void boot.ready.then(start, () => {});
else void start();
