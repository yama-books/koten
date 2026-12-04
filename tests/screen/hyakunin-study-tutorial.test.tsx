import { render } from 'preact';
import { act } from 'preact/test-utils';
import { expect, test } from 'vitest';
import { StudyTutorialHint, useStudyTutorialHint, type TutorialMode } from '../../packages/hyakunin/src/karuta/StudyTutorialHint.tsx';

test('first eligible memorization only; start hides the tip, each mode has its own flag', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const karutaKey = 'hyakunin:study-tutorial:karuta:v1';
  const missionKey = 'hyakunin:study-tutorial:mission:v1';
  localStorage.removeItem(karutaKey); localStorage.removeItem(missionKey);
  function View({ mode, id, eligible }: { mode: TutorialMode; id: string; eligible: boolean }) {
    return <StudyTutorialHint visible={useStudyTutorialHint(mode, id, eligible)} />;
  }
  function show(mode: TutorialMode,id: string,eligible: boolean) {
    act(() => render(<View key={mode} mode={mode} id={id} eligible={eligible}/>,host));
    return host.querySelector('.karuta-study-tutorial');
  }
  try {
    expect(show('karuta','first',false)).toBeNull();
    expect(localStorage.getItem(karutaKey)).toBeNull();
    expect(show('karuta','first',true)?.textContent).toBe('札をタップして歌を確認');
    expect(localStorage.getItem(karutaKey)).toBe('1');
    expect(show('karuta','first',false)).toBeNull();
    expect(show('karuta','second',true)).toBeNull();
    expect(show('mission','first',true)).not.toBeNull();
    expect(localStorage.getItem(missionKey)).toBe('1');
    expect(show('mission','first',false)).toBeNull();
    expect(show('mission','second',true)).toBeNull();
  } finally {
    act(() => render(null,host)); host.remove();
    localStorage.removeItem(karutaKey); localStorage.removeItem(missionKey);
  }
});
