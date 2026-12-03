import { classifyPractice } from '../karuta/support-evidence.ts';
import { assessment, jstDay, missionById, missionProgress } from '../karuta/tomofuda-model.ts';
import { evaluateLearningTrial, isExamMission, studyConditions } from '../karuta/learning-policy.ts';

/**
 * 要確認の判定が使う、かるた側の既存の規則（書き写さずに再利用する）。
 * かるたを含むビルドだけで読み込み、`buildReviewList` の入力 `karuta` に渡す。
 */
export const karutaReviewAdapter = { classifyPractice, assessment, jstDay, missionById, missionProgress, evaluateLearningTrial, isExamMission, studyConditions };
export type KarutaReviewAdapter = typeof karutaReviewAdapter;
