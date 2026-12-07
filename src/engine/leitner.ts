import type { AppSettings, ConfidenceRating, LearningAttempt, LearningCard } from '../types/models';

export const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_BOX_INTERVALS: AppSettings['boxIntervals'] = {
  1: 1,
  2: 2,
  3: 4,
  4: 7,
  5: 14,
};

export interface LeitnerEvaluationResult {
  updatedCard: LearningCard;
  attempt: LearningAttempt;
  previousBox: 1 | 2 | 3 | 4 | 5;
  newBox: 1 | 2 | 3 | 4 | 5;
  intervalDays: number;
  returnedToBox1: boolean;
  cautiousHold: boolean;
}

/**
 * Evaluates a user's response using the 5-box Leitner system + 4-level confidence rating.
 * Objective correctness overrides subjective overconfidence; subjective doubt triggers cautious retention.
 */
export function evaluateLeitnerAnswer(params: {
  card: LearningCard;
  userAnswer: string;
  isCorrect: boolean;
  confidence: ConfidenceRating;
  responseTimeMs: number;
  settings: AppSettings;
  now?: number;
}): LeitnerEvaluationResult {
  const { card, userAnswer, isCorrect, confidence, responseTimeMs, settings } = params;
  const now = params.now ?? Date.now();
  const previousBox = card.box;

  // Objective correctness is primary: mistake / dont_know / wrong answer always return to Box 1
  const effectivelyCorrect = isCorrect && confidence !== 'mistake' && confidence !== 'dont_know';

  let newBox: 1 | 2 | 3 | 4 | 5 = previousBox;
  let intervalDays = settings.boxIntervals[1];
  let returnedToBox1 = false;
  let cautiousHold = false;

  if (!effectivelyCorrect) {
    newBox = 1;
    intervalDays = settings.boxIntervals[1];
    returnedToBox1 = previousBox > 1 || !isCorrect;
  } else if (confidence === 'doubt') {
    if (settings.doubtBehavior === 'stay') {
      newBox = previousBox;
      intervalDays = Math.max(1, Math.floor(settings.boxIntervals[previousBox] / 2));
      cautiousHold = true;
    } else {
      newBox = (previousBox < 5 ? previousBox + 1 : 5) as 1 | 2 | 3 | 4 | 5;
      intervalDays = Math.max(1, Math.floor(settings.boxIntervals[newBox] * 0.75));
      cautiousHold = true;
    }
  } else {
    // Confident + correct
    newBox = (previousBox < 5 ? previousBox + 1 : 5) as 1 | 2 | 3 | 4 | 5;
    intervalDays = settings.boxIntervals[newBox];
  }

  const nextReview = now + intervalDays * DAY_MS;

  const historyEntry = {
    timestamp: now,
    isCorrect: effectivelyCorrect,
    confidence,
    previousBox,
    newBox,
    responseTimeMs,
  };

  const updatedCard: LearningCard = {
    ...card,
    box: newBox,
    lastReview: now,
    nextReview,
    correctCount: card.correctCount + (effectivelyCorrect ? 1 : 0),
    incorrectCount: card.incorrectCount + (effectivelyCorrect ? 0 : 1),
    doubtCount: card.doubtCount + (effectivelyCorrect && confidence === 'doubt' ? 1 : 0),
    returnToBox1Count: card.returnToBox1Count + (!effectivelyCorrect && previousBox > 1 ? 1 : 0),
    history: [...card.history.slice(-29), historyEntry],
  };

  const attempt: LearningAttempt = {
    id: `att_${now}_${Math.random().toString(36).slice(2, 8)}`,
    cardId: card.id,
    topicId: card.topicId,
    cardType: card.cardType,
    userAnswer,
    isCorrect: effectivelyCorrect,
    confidence,
    responseTime: responseTimeMs,
    timestamp: now,
    previousBox,
    newBox,
  };

  return {
    updatedCard,
    attempt,
    previousBox,
    newBox,
    intervalDays,
    returnedToBox1,
    cautiousHold,
  };
}

/**
 * Checks whether a card is due or significantly overdue (risk of forgetting).
 */
export function getCardUrgency(
  card: LearningCard,
  forgettingThresholdDays: number,
  now = Date.now(),
): {
  isDue: boolean;
  isStale: boolean;
  overdueDays: number;
  forgettingProbability: number;
} {
  const diffMs = now - card.nextReview;
  const isDue = diffMs >= 0;
  const overdueDays = isDue ? Math.floor(diffMs / DAY_MS) : 0;
  const isStale = card.lastReview !== null && overdueDays >= forgettingThresholdDays;

  // Simple Ebbinghaus-inspired probability estimate based on box stability & overdue ratio
  const stabilityDays = Math.max(1, card.box * 2.5);
  const daysSinceLastReview = card.lastReview ? Math.max(0, (now - card.lastReview) / DAY_MS) : 0;
  const forgettingProbability =
    card.lastReview === null
      ? 0.5
      : Math.min(0.98, Math.max(0.05, 1 - Math.exp(-daysSinceLastReview / (stabilityDays * 1.8))));

  return {
    isDue,
    isStale,
    overdueDays,
    forgettingProbability,
  };
}
