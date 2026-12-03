import { useLayoutEffect, useState } from 'preact/hooks';

export type TutorialMode = 'karuta' | 'mission';
const seen = new Set<TutorialMode>();
const key = (mode: TutorialMode) => 'hyakunin:study-tutorial:' + mode + ':v1';

/** Device-local introduction, never a learning event or a scoring flag. */
export function useStudyTutorialHint(mode: TutorialMode, id: string | undefined, eligible: boolean) {
  const [owner, setOwner] = useState<string>();
  useLayoutEffect(() => {
    if (!eligible || !id || owner === id || seen.has(mode)) return;
    try { if (localStorage.getItem(key(mode)) === '1') return; } catch { /* memory fallback */ }
    seen.add(mode);
    try { localStorage.setItem(key(mode), '1'); } catch { /* this session still remembers */ }
    setOwner(id);
  }, [mode, id, eligible, owner]);
  return eligible && owner === id && id !== undefined;
}

/** A non-interactive hint over the board, never pointing to the answer. */
export function StudyTutorialHint({ visible }: { visible: boolean }) {
  return visible ? <span class="karuta-study-tutorial" role="status">札をタップして歌を確認</span> : null;
}
