import { render } from 'preact';
import { ErrorBoundary } from '@koten/shared/error-boundary';
import '../../shared/src/styles/tokens.css';
import manifest from './data/generated/manifest.json';
import words from './data/generated/words.json';
import type { KanazukaiManifest, Word } from './data/schema.ts';
import { openRecordStore } from './storage/records.ts';
import { App } from './ui/App.tsx';
import './styles.css';

const root = document.getElementById('app')!;
void openRecordStore().then((store) => {
  render(<ErrorBoundary><App store={store} words={words as unknown as readonly Word[]} dataVersion={(manifest as KanazukaiManifest).dataVersion} search={location.search} /></ErrorBoundary>, root);
});
