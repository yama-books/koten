import { useRef, useState } from 'preact/hooks';
import { commitResumeJournalV03, readResumeJournalV03, offerResumeV03, startWithResumeGateV03, type DraftV03, type ResumeJournalV03 } from '../../domain/resume-v03.ts';
import type { Session } from '@koten/shared/domain/event';
import type { ExitActionV03, ExitDialogRequestV03 } from './NavigationV03.tsx';
import { closeDialogMotionV03 } from '../motion/dialog-v03.ts';
import { designCompareV03 } from '../design-compare-v03.ts';

/** 比較候補（?confirm=close）：保存が済んだあとにだけ、確認ダイアログの閉じる動きを見せてから離れる。
 * 既定（instant）は従来どおり即座に離れる。保存の前に画面を離れる経路はどちらにもない。 */
async function closeAfterSaved() {
  if (designCompareV03().confirm !== 'close') return;
  const el = document.querySelector<HTMLDialogElement>('dialog.hy-exit-v03[open]');
  await closeDialogMotionV03(el);
  if (el) el.style.visibility = 'hidden';
}

type Request = {
  view: ExitDialogRequestV03;
  perform: (action: ExitActionV03) => Promise<void>;
  cancel?: () => void;
};

/** Owned once by AppScreens. No learning writes, route changes or clock
 * changes are implicit; callers supply existing operations. */
export function useResumeFlowV03() {
  const [journal, setJournal] = useState<ResumeJournalV03>();
  const current = useRef<ResumeJournalV03>();
  const [request, setRequest] = useState<Request>();
  const pending = useRef<Request>();
  const busy = useRef(false);
  const loading = useRef<Promise<ResumeJournalV03>>();
  const [loadingError, setLoadingError] = useState(false);
  function load(): Promise<ResumeJournalV03> {
    // A displayed confirmation owns its original revision. A background load
    // must not silently change the revision that confirmation authorizes.
    if (pending.current || busy.current) return Promise.reject(new Error('Another operation is in progress.'));
    if (loading.current) return loading.current;
    const operation = readResumeJournalV03().then(next => {
      current.current = next;
      setJournal(next);
      setLoadingError(false);
      return next;
    }, error => {
      current.current = undefined;
      setJournal(undefined);
      setLoadingError(true);
      throw error;
    }).finally(() => { loading.current = undefined; });
    loading.current = operation;
    return operation;
  }
  async function change(change: Parameters<typeof commitResumeJournalV03>[1]) {
    const prior = current.current;
    if (!prior) throw new Error('Resume journal is not loaded.');
    const next = await commitResumeJournalV03(prior.revision, change);
    current.current = next;
    setJournal(next);
  }
  function open(next: Request) {
    if (pending.current || busy.current || loading.current) return false;
    pending.current = next;
    setRequest(next);
    return true;
  }
  function dismiss(reason: 'cancel' | 'done') {
    if (busy.current) return;
    const previous = pending.current;
    pending.current = undefined;
    setRequest(undefined);
    if (reason === 'cancel') previous?.cancel?.();
  }
  async function perform(action: ExitActionV03) {
    if (!pending.current || busy.current) throw new Error('No available confirmation.');
    busy.current = true;
    try { await pending.current.perform(action); }
    finally { busy.current = false; }
  }
  function offer(last: Session | null) {
    return journal ? offerResumeV03(journal, last) : null;
  }
  function interrupt(options: {
    canResume: boolean; capture: () => DraftV03 | Promise<DraftV03>;
    leave: () => void; endGuard: () => void | Promise<void>; cancel?: () => void; lossNote?: string; quickEnd?: boolean;
  }) {
    return open({ view: { kind: 'interrupt', canResume: options.canResume, lossNote: options.lossNote, quickEnd: options.quickEnd },
      cancel: options.cancel,
      perform: async action => {
        if (action === 'suspend' && options.canResume) {
          await change({ kind: 'suspend', draft: await options.capture() });
          await closeAfterSaved();
          options.leave();
        } else if (action === 'end') {
          await options.endGuard();
          await change({ kind: 'end' });
          await closeAfterSaved();
          options.leave();
        } else throw new Error('Invalid interrupt action.');
      } });
  }
  /** Prepare must not start timers, record a response, or navigate; it returns
   * a synchronous apply callback after checking all data/assets/permissions.
   * The previous draft survives a failed prepare or journal write. */
  async function activate(options: {
    last: Session | null; canResume?: boolean; resumeLabel?: { mode: string; detail: string }; prepareNew: () => Promise<{ learningId: string | null; apply: () => void }>;
    prepareResume: (draft: DraftV03) => Promise<{ learningId: string | null; apply: () => void }>;
  }) {
    if (pending.current || busy.current || loading.current) throw new Error('Another operation is in progress.');
    if (!current.current) throw new Error('Resume journal is not loaded.');
    const old = offerResumeV03(current.current, options.last);
    const initial = current.current;
    const start = async (prepare: () => Promise<{ learningId: string | null; apply: () => void }>) => {
      // Use the captured confirmation revision. An implicit pin on a failed
      // prepare may advance OUR revision; it must never refresh from another tab.
      const prior = current.current;
      if (!prior || prior.revision < initial.revision) throw new Error('Resume confirmation expired.');
      await startWithResumeGateV03(prior, options.last, true, async () => {
        const prepared = await prepare();
        return { learningId: prepared.learningId, activate: prepared.apply };
      }, async (revision, change) => {
        const next = await commitResumeJournalV03(revision, change);
        current.current = next;
        setJournal(next);
        return next;
      });
    };
    if (!old) {
      busy.current = true;
      try { await start(options.prepareNew); } finally { busy.current = false; }
      return;
    }
    open({ view: { kind: 'replace', canResume: options.canResume !== false, resumeLabel: options.resumeLabel }, perform: async action => {
      if (action === 'replace') await start(options.prepareNew);
      else if (action === 'resume') await start(() => options.prepareResume(old));
      else throw new Error('Invalid start action.');
    } });
  }
  async function resume(options: { last: Session | null; prepareResume: (draft: DraftV03) => Promise<{ learningId: string | null; apply: () => void }> }) {
    if (pending.current || busy.current || loading.current || !current.current) throw new Error('Resume is unavailable.');
    const initial = current.current;
    const draft = offerResumeV03(initial, options.last);
    if (!draft) throw new Error('No suspended practice.');
    busy.current = true;
    try {
      await startWithResumeGateV03(initial, options.last, true, async () => {
        const prepared = await options.prepareResume(draft);
        return { learningId: prepared.learningId, activate: prepared.apply };
      }, async (revision, change) => {
        const next = await commitResumeJournalV03(revision, change);
        current.current = next;
        setJournal(next);
        return next;
      });
    } finally { busy.current = false; }
  }
  return { journal, loadingError, load, change, offer, interrupt, activate, resume, request: request?.view, perform, dismiss };
}
