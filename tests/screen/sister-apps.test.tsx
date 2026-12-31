import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { afterEach, expect, test } from 'vitest';
import { SISTER_APPS } from '../../packages/hyakunin/src/ui/components/SisterApps.tsx';
import { Home } from '../../packages/hyakunin/src/ui/screens/Home.tsx';

let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { render(null, root); root.remove(); root = undefined; } });

test('姉妹アプリはホームに閉じた1行で置き、色の設定より後ろに出す', () => {
  root = document.createElement('div');
  document.body.append(root);
  render(<Home poems={[]} questions={[]} />, root);
  const fold = root.querySelector<HTMLDetailsElement>('.sister-apps')!;
  expect(fold.querySelector('summary')?.textContent).toBe('姉妹アプリ');
  expect(fold.querySelector('summary svg')?.getAttribute('aria-hidden')).toBe('true');
  expect(fold.open).toBe(false);
  expect(root.querySelector('.hy-theme-picker')!.compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const links = Array.from(fold.querySelectorAll('a'));
  expect(links.map((link) => link.querySelector('.sister-apps__name')?.textContent)).toEqual(['古典文法活用ノート', '変体仮名メーカー']);
  for (const link of links) expect(link.rel).toContain('noreferrer');
  expect(links.map((link) => link.querySelector('img')?.getAttribute('src')?.split('/').pop())).toEqual(['conj.webp', 'vintage-kana.webp']);
  expect(links.every((link) => link.querySelector('img')?.alt === '')).toBe(true);
});

test('姉妹アプリの行き先は、このリポジトリから公開しているページである', () => {
  for (const app of SISTER_APPS) {
    const folder = app.url.replace('https://yama-books.github.io/koten/', '');
    expect(folder).not.toContain('http');
    expect(existsSync(join(process.cwd(), folder, 'index.html')), app.url).toBe(true);
  }
});
