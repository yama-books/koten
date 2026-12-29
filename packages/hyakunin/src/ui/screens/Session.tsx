import { NavigationHeaderV03 } from '../components/NavigationV03.tsx';
import { createLocalId } from '../../domain/local-id.ts';
import { useRouteArrival, type RouteDirection } from '../motion/route-arrival.ts';
import { appConfig } from "@koten/shared/app-config";
import type { UserSettings } from "@koten/shared/domain/event";
import { MasteryMeter } from "@koten/shared/mastery-meter";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { springIncrease } from "../list-motion.ts";
import { useQuestionArrival } from "../motion/question-arrival.ts";
import {
  buildFeedback,
  beginQuestion,
  reveal,
  submitAnswer,
  submitSelfGrade,
  useHint,
  advance,
  failSave,
  type FlowState,
} from "../../domain/flow.ts";
import type { Judgement } from "../../domain/question.ts";
import { buildEvent, buildViewEvent } from "../../domain/record.ts";
import {
  authorChoiceCountFor,
  rungRecordFor,
  type RungProgress,
} from "../../domain/entry.ts";
import type { OutcomeKind } from "../../domain/result.ts";
import {
  toQuestion,
  type PublishedQuestion,
} from "../../data/question-schema.ts";
import type { Poem } from "../../data/schema.ts";
import { ENTRY_LABELS, type EntryId } from "../../domain/entry.ts";
import type { ApplicationPort } from "../adapters/indexeddb-port.ts";
import {
  AnswerFeedback,
  PartialSupplement,
  QuestionNote,
  PARTIAL_NOTE,
} from "../components/AnswerFeedback.tsx";
import { FeedbackMark } from "../components/FeedbackMark.tsx";
import { PoemToolbar, PoemNumber } from "../components/PoemToolbar.tsx";
import type { AnswerMode } from "./RangePicker.tsx";
import { promptGroups } from "./prompt-layout.ts";

type Props = {
  routeMotion?: RouteDirection | null;
  questions: readonly PublishedQuestion[];
  /**
   * 歌ごとの段の進み具合（発注086）。**記録に残す段と「手で上げた」印をここから作る**
   * （`rungRecordFor`）。渡さなければ全首が一番下の段で、記録の無い学習者と同じになる。
   */
  progress?: RungProgress;
  /** 項目別得点（2026-09-15）。**段の天井の判定に要る**——渡さないと自動で送った段が「手で上げた」ことになる。 */
  masteryScores?: Readonly<Record<string, number>>;
  poems?: readonly Poem[];
  entry?: EntryId;
  answerMode?: AnswerMode;
  sessionId: string;
  port: ApplicationPort;
  settings: UserSettings;
  onSettings: (settings: UserSettings) => void;
  onBack?: () => void;
  onRequestExit?: (guard: () => void) => Promise<void>;
  onComplete: (
    outcomes: readonly Readonly<{
      questionId: string;
      poemId: string;
      kind: Exclude<OutcomeKind, "viewed">;
    }>[],
  ) => void;
};
const today = () => new Date().toISOString().slice(0, 10);
/** R2: 再確認は途中保存しないので、中断ダイアログを開く前から画面に出しておく。 */
export const REVIEW_INTERRUPT_NOTE =
  "途中で終了すると、この再確認の続きは再開できません。（答え合わせ済みの記録は残ります）";
const PAPER_PARTIAL_NOTE = "△は現代仮名遣いで書けた場合です。";
/**
 * 発注078 U2: 「わからない！」で開いた画面の判定表示。**誤答と同じ ✓ と「要確認！」**を使う。
 * **これは表示だけの値である。** 保存する事象は閲覧（`viewed`）のままで、`buildFeedback` は通さない
 * ——通すと、判定の無い状態に誤答の判定を与えたように読める。
 */
const UNANSWERED_FEEDBACK = {
  mark: "check",
  historical: "",
  answer: "",
  mastery: "",
} as const;
const blankPattern = /＿+/;
type ExamAnswer = Readonly<{
  question: PublishedQuestion;
  input: string;
  judgement: Judgement | "viewed";
}>;

function hasKanaDifference(question: PublishedQuestion): boolean {
  return question.answerHistorical !== question.answerModern;
}

/**
 * 作者の選択肢は、生成データの並び順をそのまま見せない。
 * 生成側は近い歌の作者を候補にするため、中央付近の歌では正解が3番目に固定されやすい。
 * Fisher-Yates で表示順だけを混ぜ、同じ問題の表示中は useMemo で順序を保持する。
 */
export function shuffleCandidates(
  candidates: readonly string[],
  random: () => number = Math.random,
): readonly string[] {
  const shuffled = [...candidates];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex]!,
      shuffled[index]!,
    ];
  }
  return shuffled;
}

/**
 * 生成済みデータの5択を壊さず、表示時だけ最大8択まで候補を広げる。
 * 正解の歌番号に近い作者を優先し、同じ作者名は重複させない。
 * poems が無い復元・試験経路では既存 candidates の範囲へ安全に退避する。
 */
export function authorCandidatePool(
  question: PublishedQuestion,
  poems: readonly Poem[],
): readonly string[] {
  const cardNo = Number(question.poemId.slice(1));
  const currentPoem = poems.find((candidate) => candidate.cardNo === cardNo);
  const correctAuthor = currentPoem?.author?.canonical ?? question.answer;
  const seen = new Set<string>([correctAuthor]);
  const distractors: string[] = [];
  const add = (candidate: string | undefined) => {
    if (!candidate || seen.has(candidate)) return;
    seen.add(candidate);
    distractors.push(candidate);
  };
  [...poems]
    .filter((candidate) => candidate.cardNo !== cardNo)
    .sort(
      (left, right) =>
        Math.abs(left.cardNo - cardNo) - Math.abs(right.cardNo - cardNo) ||
        left.cardNo - right.cardNo,
    )
    .forEach((candidate) => add(candidate.author?.canonical));
  question.candidates.forEach((candidate) => {
    if (candidate !== correctAuthor) add(candidate);
  });
  return [correctAuthor, ...distractors.slice(0, 7)];
}

function PromptLine({
  line,
  answer,
  hidden,
  revealed,
}: {
  line: string;
  answer: string;
  hidden: boolean;
  revealed: boolean;
}) {
  if (!hidden) return <span class="question-line">{line}</span>;
  const at = answer ? line.indexOf(answer) : -1;
  const before = at >= 0 ? line.slice(0, at) : "";
  const after = at >= 0 ? line.slice(at + answer.length) : line;
  return (
    <span class="question-line">
      {before}
      <span class={`blank-slot${revealed ? " blank-slot--filled" : ""}`}>
        {revealed ? answer : <span class="sr-only">空欄</span>}
      </span>
      {after}
    </span>
  );
}

export function Session({
  routeMotion = null,
  questions,
  progress = new Map(),
  masteryScores = {},
  poems = [],
  entry = "learn",
  answerMode = "screen",
  sessionId,
  port,
  settings,
  onSettings,
  onBack = () => {},
  onRequestExit,
  onComplete,
}: Props) {
  const routeRoot = useRef<HTMLElement>(null);
  useRouteArrival(routeRoot, sessionId, routeMotion, ':scope > .nav-edge');
  const first = questions[0];
  const initial = useMemo<FlowState>(
    () => ({
      phase: "prompt",
      questionIndex: 0,
      questionCount: questions.length,
      cardNo: Number(first.poemId.slice(1)),
      cardIndex: 0,
      cardCount: new Set(questions.map((question) => question.poemId)).size,
      hintUsed: false,
      submitted: null,
      judgement: null,
      saveFailure: null,
    }),
    [first, questions],
  );
  const [flow, setFlow] = useState(() =>
    beginQuestion(initial, toQuestion(first), settings.reading),
  );
  const [input, setInput] = useState("");
  const [paperOpen, setPaperOpen] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const writeInFlight = useRef(false);
  const eventIds = useRef(new Map<string, string>());
  const examReceipts = useRef(new Map<string, Awaited<ReturnType<ApplicationPort['appendEvent']>>>());
  function eventIdFor(key: string) {
    let id = eventIds.current.get(key);
    if (!id) { id = createLocalId(); eventIds.current.set(key, id); }
    return id;
  }
  const exitInFlight = useRef(false);
  const [exitBusy, setExitBusy] = useState(false);
  const [exitError, setExitError] = useState(false);
  const [outcomes, setOutcomes] = useState<
    readonly Readonly<{
      questionId: string;
      poemId: string;
      kind: Exclude<OutcomeKind, "viewed">;
    }>[]
  >([]);
  const [examAnswers, setExamAnswers] = useState<readonly ExamAnswer[]>([]);
  const [paperGrades, setPaperGrades] = useState<
    Readonly<Record<string, Judgement>>
  >({});
  useQuestionArrival(routeRoot, flow.questionIndex);
  const [savingGrades, setSavingGrades] = useState(false);
  const [gradeSaveFailed, setGradeSaveFailed] = useState(false);
  const [unknownSaveFailed, setUnknownSaveFailed] = useState(false);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const continueButtonRef = useRef<HTMLButtonElement>(null);
  const exitButtonRef = useRef<HTMLButtonElement>(null);
  const wasConfirmExit = useRef(false);
  const completing = useRef(false);
  const answerInputRef = useRef<HTMLInputElement>(null);
  /*
   * マウス・トラックパッドで操作する端末（PC）では、出題のたびに回答欄へカーソルを置く。
   * キーボードだけで「入力 → Enter で答え合わせ → Enter で次へ」と進められるようにするため。
   * タッチ端末では勝手にソフトウェアキーボードが開いて問題文が隠れるので対象外にする。
   */
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    if (flow.phase === "prompt") {
      answerInputRef.current?.focus({ preventScroll: true });
    } else if (flow.phase === "revealed") {
      // 答え合わせで回答欄が読み取り専用に変わるとフォーカスが外れるため、「次へ」に移して Enter で進めるようにする。
      nextButtonRef.current?.focus({ preventScroll: true });
    }
  }, [flow.phase, flow.questionIndex]);
  useLayoutEffect(() => {
    if (confirmExit) {
      continueButtonRef.current?.focus();
    } else if (wasConfirmExit.current) {
      backButtonRef.current?.focus();
    }
    wasConfirmExit.current = confirmExit;
  }, [confirmExit]);
  function exitGuard() {
    if (writeInFlight.current || savingGrades || gradeSaveFailed || unknownSaveFailed || flow.phase === 'answered' || flow.phase === 'save-failed' || completing.current) throw new Error('Save the current answer first.');
  }
  async function requestExit() {
    if (!onRequestExit) { setConfirmExit(true); return; }
    if (exitInFlight.current) return;
    exitInFlight.current = true;
    setExitBusy(true);
    setExitError(false);
    try { exitGuard(); await onRequestExit(exitGuard); }
    catch { setExitError(true); }
    finally { exitInFlight.current = false; setExitBusy(false); }
  }
  const question =
    questions[Math.min(flow.questionIndex, questions.length - 1)];
  const authorScore = question
    ? (masteryScores[`${question.poemId}:author`] ?? 0)
    : 0;
  const authorChoiceCount = authorChoiceCountFor(authorScore);
  const authorCandidates = useMemo(
    () =>
      question?.type === "author" && question.candidates.length > 0
        ? shuffleCandidates(
            authorCandidatePool(question, poems).slice(0, authorChoiceCount),
          )
        : [],
    [question?.questionId, question?.candidates, poems, authorChoiceCount],
  );
  const isExam = entry === "exam";
  /** 出題中の見出し。「とりあえず始める」で始めた回は「とりあえず練習」と出す（2026-12-03 利用者指示）。 */
  const sessionTitle = entry === "quick" ? "とりあえず練習" : ENTRY_LABELS[entry];
  // 答え合わせを終えた問も数える。最後の問を答え合わせした時点で 100% になる——
  // 以前は完了の画面だけが 100% を見せていた（2026-10-02 にその画面を外した）。
  const completedQuestionCount = Math.min(
    flow.questionIndex + (flow.phase === "revealed" ? 1 : 0),
    flow.questionCount,
  );
  const progressPercent = flow.questionCount === 0
    ? 0
    : Math.round((completedQuestionCount / flow.questionCount) * 100);
  /*
   * **進み具合の帯は、増えた分だけを「びよーん」と伸ばす**（依頼者・2026-10-01）。
   * 帯は回答の段ごとに別の場所へ描き直されるので、画面の中から読み上げ名で探す。
   * 動かせない環境と動きを減らす設定では何もしない（`springIncrease` が判断する）。
   */
  const shownProgress = useRef(progressPercent);
  useLayoutEffect(() => {
    const from = shownProgress.current;
    shownProgress.current = progressPercent;
    springIncrease(document.querySelector('[role="meter"][aria-label="セッションの進捗"] .mastery-meter__fill'), from, progressPercent);
  }, [progressPercent]);
  /*
   * 出題中の進み具合は円で見せる（2026-12-03 利用者指示）。上の帯をやめ、右上に円と歌番号を置く。
   * 円は問の数で区切り、後の区切りほど配色の強調色を濃くする。中には「何首目か」を書く。
   */
  const ordinal = Math.min(flow.questionIndex + 1, flow.questionCount);
  const progressMeter = (
    <MasteryMeter
      label="セッション"
      meterLabel="セッションの進捗"
      text={`${completedQuestionCount}問/${flow.questionCount}問`}
      percent={progressPercent}
      color="blue"
    />
  );
  async function finalizeExam() {
    if (writeInFlight.current || exitInFlight.current) return;
    const answers =
      answerMode === "screen"
        ? examAnswers
        : questions.map((item) => ({
            question: item,
            input: "",
            judgement: paperGrades[item.questionId]!,
          }));
    if (
      answers.length !== questions.length ||
      answers.some((item) => !item.judgement)
    )
      return;
    writeInFlight.current = true;
    setSavingGrades(true);
    setGradeSaveFailed(false);
    const saved = await Promise.all(
      answers.map(async ({ question: answeredQuestion, judgement }) => {
        const common = {
          eventId: eventIdFor('exam:' + answeredQuestion.questionId),
          product: "hyakunin",
          poemId: answeredQuestion.poemId,
          questionId: answeredQuestion.questionId,
          sessionId,
          itemKey: `${answeredQuestion.poemId}:${answeredQuestion.skill}`,
          hintUsed: false,
          sameSessionRepeat: false,
          localDate: today(),
          appVersion: appConfig.appVersion,
          dataVersion: appConfig.dataVersion,
          // 段は**答えた問題**から取る。ID の文字列から推測しない（発注084）。
          // 手で上げて挑んだときは印を付け、天井は自動の位置の段にする（発注086）。
          ...rungRecordFor(answeredQuestion, progress, masteryScores),
        } as const;
        const event = judgement === "viewed"
          ? buildViewEvent({ ...common, kind: "view" })
          : buildEvent({
              ...common,
              kind: "answer",
              method: answerMode === "paper" ? "paper-handwriting" : "free-input",
              judgement,
              currentScore: 0,
            });
        const previous = examReceipts.current.get(event.eventId);
        const result = previous ?? await port.appendEvent(event).catch((error: unknown) => ({ reason: 'write-failed' as const, error }));
        if (!('reason' in result)) examReceipts.current.set(event.eventId, result);
        return { question: answeredQuestion, judgement, result };
      }),
    );
    writeInFlight.current = false;
    if (saved.some(({ result }) => "reason" in result)) {
      setSavingGrades(false);
      setGradeSaveFailed(true);
      return;
    }
    const nextOutcomes = saved.filter(({ judgement }) => judgement !== "viewed").map(
      ({ question: answeredQuestion, judgement }) => ({
        questionId: answeredQuestion.questionId,
        poemId: answeredQuestion.poemId,
        kind: judgement as Judgement,
      }),
    );
    setOutcomes(nextOutcomes);
    onComplete(nextOutcomes);
  }
  if (!question || flow.phase === "complete") {
    /*
     * **練習（exam 以外）はここへ来ない。** 最後の問題のボタンが「結果を見る」になり、
     * 押すとそのまま `onComplete` を呼ぶ（`next`）。以前はここに「今回の範囲を確認しました」と
     * 「結果を見る」だけの画面を挟んでいたが、結果画面と役目が重なり、押す手間が 1 回増えるだけだった
     * （依頼者裁定・2026-10-02）。
     */
    if (!isExam) return null;
    const rows =
      answerMode === "screen"
        ? examAnswers
        : questions.map((item) => ({
            question: item,
            input: "",
            judgement: paperGrades[item.questionId],
          }));
    const paperReady =
      answerMode === "screen" ||
      questions.every((item) => paperGrades[item.questionId] !== undefined);
    return (
      <main class="session" ref={routeRoot}>
        {onRequestExit && <NavigationHeaderV03 title={sessionTitle} onBack={() => void requestExit()} onInterrupt={() => void requestExit()} busy={exitBusy} />}
        {exitError && <p role="alert">保存を確認してからもう一度お試しください。</p>}
        {progressMeter}
        <h1>採点する</h1>
        <p class="review-note">
          採点が確定するまで習熟度には反映されません。途中で閉じた場合は記録されません。
        </p>
        {answerMode === "paper" && questions.some(hasKanaDifference) && (
          <p class="review-note">{PAPER_PARTIAL_NOTE}</p>
        )}
        <ol class="grade-list">
          {rows.map(({ question: item, input: answer, judgement }) => (
            <li key={item.questionId}>
              <span class="grade-number">{Number(item.poemId.slice(1))}番</span>
              {answerMode === "screen" ? (
                <>
                  <span class="grade-line">
                    <span class="grade-label">{"自分の答え: "}</span>
                    <span class="grade-value">{answer || "（未入力）"}</span>
                  </span>
                  <span class="grade-line">
                    {item.type === "author" ? <span class="grade-value"><PartialSupplement answer={item.answer} answerHistorical={item.answerHistorical} answerModern={item.answerModern} showModern={false} isAuthor /></span> : <><span class="grade-label">{"正答: "}</span><span class="grade-value">{item.answer}</span></>}
                  </span>
                  <span
                    class={`grade-mark grade-mark--${judgement}`}
                    /*
                     * **閲覧も誤答も、学習者から見れば同じ「もう一度見る歌」である**（依頼者指示・2026-09-07）。
                     * 印は両方とも要確認にし、括弧で理由だけを分ける。判定そのもの（viewed / incorrect）は変えない。
                     */
                    aria-label={
                      judgement === "correct"
                        ? "正解"
                        : judgement === "partial"
                          ? "△"
                          : judgement === "viewed"
                            ? "要確認（わからなかった）"
                            : "要確認（誤答）"
                    }
                  >
                    {judgement === "correct"
                      ? <FeedbackMark kind="correct" label="正解" />
                      : judgement === "partial"
                        ? "△"
                        : judgement === "viewed"
                          ? <FeedbackMark kind="incorrect" label="要確認（わからなかった）" />
                          : <FeedbackMark kind="incorrect" label="要確認（誤答）" />}
                  </span>
                  {judgement === "partial" && (
                    <>
                      <span class="grade-mark-note">{PARTIAL_NOTE}</span>
                      {/* 作者の正答枠は上の grade-line が同じ形で出している。ここで重ねると同じ2行が2回並ぶ（発注074 工程12）。 */}
                      {item.type !== "author" && (
                        <PartialSupplement
                          answerHistorical={item.answerHistorical}
                          answerModern={item.answerModern}
                          answer={item.answer}
                        />
                      )}
                    </>
                  )}
                  <QuestionNote note={item.note} />
                </>
              ) : (
                <>
                  <span class="grade-line">
                    {item.type === "author" ? <span class="grade-value"><PartialSupplement answer={item.answer} answerHistorical={item.answerHistorical} answerModern={item.answerModern} showModern={false} isAuthor /></span> : <><span class="grade-label">{"正答: "}</span><span class="grade-value">{item.answer}</span></>}
                  </span>
                  <div
                    class="grade-choice"
                    aria-label={`${Number(item.poemId.slice(1))}番の自己採点`}
                  >
                    <button
                      type="button"
                      disabled={savingGrades || gradeSaveFailed}
                      aria-pressed={judgement === "correct"}
                      onClick={() =>
                        setPaperGrades((grades) => ({
                          ...grades,
                          [item.questionId]: "correct",
                        }))
                      }
                    >
                      ○
                    </button>
                    {hasKanaDifference(item) && (
                      <button
                        type="button"
                        disabled={savingGrades || gradeSaveFailed}
                        aria-pressed={judgement === "partial"}
                        onClick={() =>
                          setPaperGrades((grades) => ({
                            ...grades,
                            [item.questionId]: "partial",
                          }))
                        }
                      >
                        △
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingGrades || gradeSaveFailed}
                      aria-pressed={judgement === "incorrect"}
                      onClick={() =>
                        setPaperGrades((grades) => ({
                          ...grades,
                          [item.questionId]: "incorrect",
                        }))
                      }
                    >
                      ×
                    </button>
                  </div>
                  {/* △を押す前から出す。何を基準に選ぶのかが分からないと自己採点できない。 */}
                  {item.type !== "author" && hasKanaDifference(item) && (
                    <PartialSupplement
                      answerHistorical={item.answerHistorical}
                      answerModern={item.answerModern}
                      answer={item.answer}
                    />
                  )}
                  <QuestionNote note={item.note} />
                </>
              )}
            </li>
          ))}
        </ol>
        {gradeSaveFailed && (
          <p class="review-note" role="alert">
            保存に失敗しました。もう一度お試しください。
          </p>
        )}
        <button
          class="primary"
          type="button"
          disabled={!paperReady || savingGrades}
          onClick={() => void finalizeExam()}
        >
          結果へ
        </button>
      </main>
    );
  }
  const displayFlow =
    flow.questionIndex === 0
      ? flow
      : { ...flow, cardNo: Number(question.poemId.slice(1)) };
  const poem = poems.find(
    (candidate) => candidate.cardNo === Number(question.poemId.slice(1)),
  );
  const reading = entry === "exam" ? "no-ruby" : settings.reading;
  const answerForReading =
    reading === "historical"
      ? (question.answerHistorical ?? question.answer)
      : reading === "modern"
        ? (question.answerModern ?? question.answer)
        : question.answer;
  const revealed = displayFlow.phase === "revealed" || paperOpen;
  /** 最後の問題。答え合わせのあとのボタンは「次へ」ではなく「結果を見る」になる。 */
  const isLastQuestion = displayFlow.questionIndex === questions.length - 1;
  async function persistSettings(next: UserSettings) {
    onSettings(next);
    await port.saveSettings(next);
    if (next.reading !== "no-ruby") setFlow((state) => useHint(state));
  }
  async function saveAnswered(
    answered: FlowState,
    method: "choice" | "free-input" | "paper-handwriting",
  ) {
    if (writeInFlight.current || exitInFlight.current) return;
    writeInFlight.current = true;
    const saving =
      answered.phase === "save-failed"
        ? { ...answered, phase: "answered" as const, saveFailure: null }
        : answered;
    setFlow(saving);
    const event = buildEvent({
      ...rungRecordFor(question, progress, masteryScores),
      eventId: eventIdFor('answer:' + flow.questionIndex),
      product: "hyakunin",
      poemId: question.poemId,
      questionId: question.questionId,
      sessionId,
      itemKey: `${question.poemId}:${question.skill}`,
      kind: "answer",
      method,
      hintUsed: saving.hintUsed,
      judgement: saving.judgement ?? "incorrect",
      currentScore: 0,
      sameSessionRepeat: false,
      localDate: today(),
      appVersion: appConfig.appVersion,
      dataVersion: appConfig.dataVersion,
    });
    const result = await port.appendEvent(event).catch((error: unknown) => ({ reason: 'write-failed' as const, error }));
    writeInFlight.current = false;
    if (!("reason" in result))
      setOutcomes((items) => [
        ...items,
        { questionId: question.questionId, poemId: question.poemId, kind: answered.judgement! },
      ]);
    setFlow((state) =>
      "reason" in result ? failSave(state, result) : reveal(state, result),
    );
  }
  async function submit(answer = input, method: "choice" | "free-input" = "free-input") {
    if (writeInFlight.current || exitInFlight.current) return;
    const answered =
      displayFlow.phase === "save-failed"
        ? displayFlow
        // 未配線：歌の `reading.status` を渡していない。2026-09-05 時点で正本の100首はすべて confirmed
        // なので実害は無いが、将来どれかの読みが「保留」になっても判定へ届かない。別件として記録済み。
        : submitAnswer(displayFlow, toQuestion(question), answer, {
            readingStatus: "confirmed",
          });
    if (isExam) {
      setExamAnswers((answers) => [
        ...answers,
        { question, input: answer, judgement: answered.judgement! },
      ]);
      nextExam(answered);
      return;
    }
    await saveAnswered(answered, method);
  }
  async function showUnknown() {
    if (writeInFlight.current || exitInFlight.current) return;
    if (isExam) {
      setExamAnswers((answers) => [
        ...answers,
        { question, input: "", judgement: "viewed" },
      ]);
      nextExam(displayFlow);
      return;
    }
    writeInFlight.current = true;
    setUnknownSaveFailed(false);
    const result = await port.appendEvent(
      buildViewEvent({
        ...rungRecordFor(question, progress, masteryScores),
        eventId: eventIdFor('view:' + flow.questionIndex),
        product: "hyakunin",
        poemId: question.poemId,
        questionId: question.questionId,
        sessionId,
        itemKey: `${question.poemId}:${question.skill}`,
        kind: "view",
        hintUsed: displayFlow.hintUsed,
        localDate: today(),
        sameSessionRepeat: false,
        appVersion: appConfig.appVersion,
        dataVersion: appConfig.dataVersion,
      }),
    ).catch((error: unknown) => ({ reason: 'write-failed' as const, error }));
    writeInFlight.current = false;
    if ("reason" in result) {
      setUnknownSaveFailed(true);
      return;
    }
    setFlow({
      ...displayFlow,
      phase: "revealed",
      submitted: null,
      judgement: null,
      saveFailure: null,
    });
  }
  async function gradePaper(judgement: "correct" | "partial" | "incorrect") {
    setPaperOpen(false);
    await saveAnswered(
      submitSelfGrade(displayFlow, judgement),
      "paper-handwriting",
    );
  }
  function next() {
    if (writeInFlight.current || exitInFlight.current) return;
    const advanced = advance(displayFlow);
    if (advanced.phase === "complete" && !isExam) {
      // 「結果を見る」の二度押し（クリックと Enter）で結果の集計を二度走らせない。
      if (completing.current) return;
      completing.current = true;
      onComplete(outcomes);
      return;
    }
    const nextQuestion = questions[advanced.questionIndex];
    setFlow(
      advanced.phase === "prompt" && nextQuestion
        ? beginQuestion(
            advanced,
            toQuestion(nextQuestion),
            entry === "exam" ? "no-ruby" : settings.reading,
          )
        : advanced,
    );
    setInput("");
    setPaperOpen(false);
    setUnknownSaveFailed(false);
  }
  function nextExam(answered: FlowState) {
    const advanced = advance({ ...answered, phase: "revealed" });
    const nextQuestion = questions[advanced.questionIndex];
    setFlow(
      advanced.phase === "prompt" && nextQuestion
        ? beginQuestion(advanced, toQuestion(nextQuestion), "no-ruby")
        : advanced,
    );
    setInput("");
  }
  function keyDown(event: KeyboardEvent) {
    if (confirmExit) {
      if (event.key === "Escape") {
        event.preventDefault();
        setConfirmExit(false);
      } else if (event.key === "Tab") {
        event.preventDefault();
        const buttons = [continueButtonRef.current, exitButtonRef.current].filter(
          (button): button is HTMLButtonElement => Boolean(button),
        );
        const activeIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const direction = event.shiftKey ? -1 : 1;
        const nextIndex = (activeIndex + direction + buttons.length) % buttons.length;
        buttons[nextIndex]?.focus();
      }
      return;
    }
    if (
      event.key === "Enter" &&
      !event.isComposing &&
      displayFlow.phase === "revealed"
    ) {
      event.preventDefault();
      next();
    }
  }
  /**
   * 「わからない！」で開いた状態。**送信した回答も判定も無い**（発注078 U2）。
   * 紙の自己採点は `judgement` が入るので、ここには来ない。
   */
  const unanswered =
    displayFlow.phase === "revealed" &&
    !displayFlow.submitted &&
    displayFlow.judgement === null;
  const feedback = displayFlow.judgement
    ? buildFeedback(
        { historical: question.answerHistorical, answer: question.answer },
        displayFlow.judgement,
      )
    : null;
  const displayKu = poem
    ? reading === "no-ruby"
      ? poem.ku
      : poem.reading[reading].ku
    : null;
  const hasBlank = blankPattern.test(question.prompt);
  const fallback = question.prompt.split(blankPattern);
  const isAuthorQuestion = question.type === "author";
  /**
   * **選択肢を並べて答える作者問題か。type だけでは決まらない**（発注081）。
   * 習熟が選択式の上限に達した首には、候補の無い `-author-free` が出る。
   * ここを type のままにすると選択肢ゼロの欄が出て、回答そのものができない。
   * 見出し・字組み・紙の指示は「作者問題か」で決まるので `isAuthorQuestion` を使う。
   */
  const isAuthorChoice = isAuthorQuestion && question.candidates.length > 0;
  /*
   * 歌番号は歌の並びの先頭に置く（2026-12-03 利用者指示）。縦書きは漢数字の縦書きで歌の右の1列として、
   * 横書きは算用数字で1行目のすぐ上に。どちらも本文と同じ書体で、数字を大きく「番」を小さく。
   */
  const poemNo = Number(question.poemId.slice(1));
  const poemNumber = onRequestExit ? <PoemNumber cardNo={poemNo} writing={settings.writing} /> : null;
  return (
    <main class="session" onKeyDown={keyDown} ref={routeRoot}>
      {onRequestExit ? <NavigationHeaderV03 title={sessionTitle} onBack={() => void requestExit()} onInterrupt={() => void requestExit()} busy={exitBusy} /> :
      <header class="nav-edge">
        <button ref={backButtonRef} class="back-link" type="button" onClick={() => setConfirmExit(true)}>ホームへ戻る</button>
        <span class="wordmark">{sessionTitle}</span><span class="progress" aria-live="polite">{Number(question.poemId.slice(1))}番</span>
      </header>}
      {exitError && <p role="alert">保存が完了していません。保存を確認してからもう一度お試しください。</p>}
      {entry === "review" && (
        <p class="review-note review-note--persistent">{REVIEW_INTERRUPT_NOTE}</p>
      )}
      <PoemToolbar
        reading={settings.reading}
        writing={settings.writing}
        onReading={(nextReading) => persistSettings({ ...settings, reading: nextReading })}
        onWriting={(writing) => persistSettings({ ...settings, writing })}
        showReading={entry !== "exam"}
        firstHint
        ordinal={ordinal}
        total={flow.questionCount}
        percent={progressPercent}
      />
      <article class={`question-text question-text--${settings.writing}${isAuthorQuestion ? " question-text--author" : ""}`}>
        <h1 class="sr-only">{isAuthorQuestion ? "作者問題" : "穴埋め問題"}</h1>
        {/* 歌番号は本文と同じ書体で。縦書きは右上、横書きは歌の左上（2026-12-03 利用者指示）。 */}
        {isAuthorQuestion ? poem ? (
          <div class="question-poem question-poem--author" lang="ja">
            {poemNumber}
            {displayKu?.map((line, index) => <span class="question-line" key={`${question.questionId}-${index}`}>{line}</span>)}
          </div>
        ) : (
          <div class="question-poem question-poem--author question-poem--fallback" lang="ja">{poemNumber}<span class="question-line">{question.prompt}</span></div>
        ) : displayKu ? (
          <div class="question-poem" lang="ja">
            {poemNumber}
            {promptGroups(displayKu, question.blankedKu).map((group) =>
              group.kind === "line" ? (
                <span class="question-line" key={`${question.questionId}-${group.from}`}>{group.line}</span>
              ) : group.span === 1 ? (
                /* 1 句のときは従来どおり。**語単位の部分空欄がここで動いている**ので壊さない。 */
                <PromptLine
                  key={`${question.questionId}-${group.from}`}
                  line={group.lines[0]!}
                  answer={answerForReading}
                  hidden
                  revealed={revealed}
                />
              ) : revealed ? (
                /*
                 * **開示したら本文へ戻す。** 箱の中へ詰めると、5 句ぶんの文字が 1 列に伸びて
                 * 隣の行の倍以上になる（2026-09-15 に実測。3 句で 300px 対 150px）。
                 * 空欄だったことは色で示し、字組みは他の行と揃える。
                 */
                group.lines.map((line, offset) => (
                  <span
                    class="question-line question-line--revealed"
                    key={`${question.questionId}-${group.from + offset}`}
                  >
                    {line}
                  </span>
                ))
              ) : (
                /* 続いた句は**まとめて 1 つの大きな空欄**にする（依頼者指示・2026-09-15）。 */
                <span
                  class="question-line question-line--span"
                  key={`${question.questionId}-${group.from}`}
                  style={{ "--blank-span": group.span }}
                >
                  <span class="blank-slot blank-slot--span">
                    <span class="sr-only">{`空欄（${group.span}句）`}</span>
                  </span>
                </span>
              ),
            )}
          </div>
        ) : (
          <div class="question-poem question-poem--fallback">
            {poemNumber}
            <span>{fallback[0]}</span>
            {hasBlank && (
              <span
                class={`blank-slot${revealed ? " blank-slot--filled" : ""}`}
              >
                {revealed ? (
                  answerForReading
                ) : (
                  <span class="sr-only">空欄</span>
                )}
              </span>
            )}
            {hasBlank && <span>{fallback[1] ?? ""}</span>}
          </div>
        )}
      </article>
      {(((displayFlow.phase === "prompt" ||
        displayFlow.phase === "save-failed") &&
        answerMode === "screen") ||
        displayFlow.phase === "revealed") && (
          <section class="answer-controls">
            {isAuthorChoice
              ? (
                /*
                 * 発注079: **開示後も選択肢を残す。** 消すと、選んだ作者も正解も画面から居なくなり、
                 * 答えられなかったとき（078の「回答なし」）より手応えが薄くなる。
                 * **印は「自分の答え」にだけ付く**——選んでいない「わからない！」では、
                 * 正解に色は付くが印は付かない（依頼者裁定・2026-09-08）。
                 */
                <div
                  class={`answer-choices${authorCandidates.length >= 7 ? " answer-choices--dense" : ""}${authorCandidates.length >= 8 ? " answer-choices--very-dense" : ""}`}
                  aria-label="作者を選ぶ"
                  style={{ "--author-choice-count": authorCandidates.length }}
                >
                  {displayFlow.phase !== "revealed" && <p>作者を選んでください。</p>}
                  {authorCandidates.map((candidate) => {
                    const revealedChoice = displayFlow.phase === "revealed";
                    const chosen = revealedChoice && displayFlow.submitted?.input === candidate;
                    const isAnswerChoice = revealedChoice && candidate === question.answer;
                    const role = chosen && isAnswerChoice
                      ? "あなたの答え・正解"
                      : chosen
                        ? "あなたが選んだ答え"
                        : isAnswerChoice
                          ? "正しい答え"
                          : null;
                    return (
                      <button
                        key={candidate}
                        type="button"
                        disabled={revealedChoice}
                        class={`${chosen ? " answer-choice--chosen" : ""}${isAnswerChoice ? " answer-choice--answer" : ""}`.trim() || undefined}
                        onClick={() => void submit(candidate, "choice")}
                      >
                        {chosen && displayFlow.judgement && (
                          <FeedbackMark
                            kind={displayFlow.judgement === "correct" ? "correct" : "incorrect"}
                            label={displayFlow.judgement === "correct" ? "正解" : "要確認！"}
                            visualOnly
                            silent
                          />
                        )}
                        {candidate}
                        {role && <span class="sr-only">{role}</span>}
                      </button>
                    );
                  })}
                </div>
              )
              : answerMode === "screen" &&
                (displayFlow.phase !== "revealed" || Boolean(displayFlow.submitted)) && (
                /*
                 * 出題と採点で **同じ input を使い回す**（発注076 §3）。別の要素にすると、
                 * 開示のたびに回答欄が生まれ直し、利用者は自分の答えを探し直すことになる。
                 * 印の列は出題の時点から確保してあるので、○ が付いても入力の x と幅は動かない。
                 */
                <label
                  key="answer-field"
                  class={`answer-field${displayFlow.phase === "revealed" ? (displayFlow.judgement === "correct" ? " answer-retained" : " answer-retained answer-retained--attention") : ""}`}
                >
                  <span class="answer-retained__label">{displayFlow.phase === "revealed" ? "自分の答え" : "答えを入力"}</span>
                  {displayFlow.phase === "revealed" && (displayFlow.judgement === "correct"
                    ? <FeedbackMark kind="correct" label="正解" visualOnly silent />
                    : displayFlow.judgement === "incorrect"
                      ? <FeedbackMark kind="incorrect" label="要確認！" visualOnly silent />
                      : null)}
                  <input
                    aria-describedby={displayFlow.phase === "revealed" ? undefined : "answer-help"}
                    value={displayFlow.phase === "revealed" ? displayFlow.submitted?.input ?? "" : input}
                    readOnly={displayFlow.phase === "revealed"}
                    placeholder={displayFlow.phase === "revealed" ? undefined : "答えを入力"}
                    onInput={(event) => setInput(event.currentTarget.value)}
                    ref={answerInputRef}
                    onKeyDown={(event) => {
                      // IME の変換確定の Enter（Safari は keyCode 229）では送信しない。
                      if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
                      if (displayFlow.phase === "revealed" || input.trim() === "") return;
                      event.preventDefault();
                      event.stopPropagation();
                      void submit();
                    }}
                  />
                </label>
              )}
            {/*
              * 発注078 U2: 答えを出せなかった行。**回答欄は作らない。**
              * 空の input を置くと、送信していない答えが在るように見え、編集もできると誤認される。
              * 印の列と行の高さは回答行と同じにして、2 列目には読み上げできる文字を置く。
              */}
            {unanswered && (
              <div class="answer-field answer-unanswered">
                <span class="answer-retained__label">自分の答え</span>
                <FeedbackMark kind="incorrect" label="要確認！" visualOnly silent />
                <p class="answer-unanswered__value">回答なし</p>
              </div>
            )}
            {displayFlow.phase !== "revealed" && !isAuthorChoice && answerMode === "screen" && <>
              <p id="answer-help"><strong>歴史的仮名遣い</strong>で答えてください（ひらがな可）</p>
              <div class="answer-actions">
                <button
                  class="primary"
                  type="button"
                  disabled={input.trim() === ""}
                  onClick={() => void submit()}
                >
                  {displayFlow.phase === "save-failed"
                    ? "もう一度保存する"
                    : isExam
                      ? "記録して次へ"
                      : "答え合わせ"}
                </button>
              </div>
            </>}
            {displayFlow.phase !== "revealed" && answerMode === "screen" && (
              <div class="answer-actions">
                <button type="button" onClick={() => void showUnknown()}>
                  わからない！
                </button>
              </div>
            )}
            {unknownSaveFailed && displayFlow.phase !== "revealed" && (
              <p class="review-note" role="alert">
                保存に失敗しました。もう一度お試しください。
              </p>
            )}
            {/* 判定・正解・補足・注記は回答欄の下。読み上げ順もこの順になる（発注076 §3）。 */}
            {displayFlow.phase === "revealed" && <>
              {feedback ? (
                <AnswerFeedback
                  feedback={feedback}
                  forms={{ answer: question.answer, historical: question.answerHistorical, modern: question.answerModern }}
                  note={question.note}
                  isAuthor={isAuthorQuestion}
                />
              ) : (
                /*
                 * 発注078 U2: 答えを出せなかった問も、誤答と同じ「要確認！」と正解で返す。
                 * **記録は閲覧（`viewed`）のままである。** ここで変えたのは表示だけで、
                 * 誤答イベントへ変換したわけではない。
                 */
                <AnswerFeedback
                  feedback={UNANSWERED_FEEDBACK}
                  forms={{ answer: question.answer, historical: question.answerHistorical, modern: question.answerModern }}
                  note={question.note}
                  isAuthor={isAuthorQuestion}
                />
              )}
              <div class="answer-actions">
                <button ref={nextButtonRef} class="primary" type="button" onClick={next}>
                  {isLastQuestion ? "結果を見る" : "次へ"}
                </button>
              </div>
            </>}
          </section>
        )}
      {displayFlow.phase === "prompt" &&
        answerMode === "paper" &&
        !paperOpen && (
          <>
            {isExam && isAuthorQuestion && <p class="paper-author-prompt">作者名を書いてください。</p>}
            <button
              class="primary"
              type="button"
              onClick={
                isExam
                  ? () => nextExam(displayFlow)
                  : () => {
                      port.countUi?.("reveal", today());
                      setPaperOpen(true);
                    }
              }
            >
              {isExam ? "次へ" : "答えを確認する"}
            </button>
          </>
        )}
      {displayFlow.phase === "prompt" &&
        answerMode === "paper" &&
        paperOpen && (
          <section class="self-grade" aria-label="自己採点">
            <p>書いた答えを選んでください。</p>
            <PartialSupplement
              answerHistorical={question.answerHistorical}
              answerModern={question.answerModern}
              answer={question.answer}
              isAuthor={isAuthorQuestion}
            />
            <button type="button" onClick={() => gradePaper("correct")}>
              漢字・歴史的仮名遣いで書けた
            </button>
            {hasKanaDifference(question) && (
              <button type="button" onClick={() => gradePaper("partial")}>
                現代仮名遣いで書けた
              </button>
            )}
            <button type="button" onClick={() => gradePaper("incorrect")}>
              書けなかった
            </button>
          </section>
        )}
      {displayFlow.phase === "save-failed" && (
        <p class="review-note" aria-live="assertive">
          保存失敗。答えは残っています。もう一度お試しください。
        </p>
      )}
      {confirmExit && (
        <div class="interrupt-layer">
          <section
            class="interrupt-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="interrupt-title"
          >
            <h2 id="interrupt-title">練習を中断しますか？</h2>
            <p>{entry === "review" ? REVIEW_INTERRUPT_NOTE : "入力途中の答えは保存されません。ここまでの記録は残ります。"}</p>
            <div class="interrupt-actions">
              <button
                ref={continueButtonRef}
                class="primary"
                type="button"
                onClick={() => setConfirmExit(false)}
              >
                練習を続ける
              </button>
              <button ref={exitButtonRef} type="button" onClick={onBack}>
                トップへ戻る
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
