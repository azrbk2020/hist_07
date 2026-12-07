import type {
  AppSettings,
  HistoricalTopic,
  LearningCard,
  LearningSession,
  UserProgress,
} from '../types/models';
import { getCardUrgency } from './leitner';

const DURATION_TO_CARD_BUDGET: Record<AppSettings['dailyDurationMinutes'], number> = {
  10: 10,
  20: 18,
  30: 26,
  45: 38,
  60: 50,
};

export interface BuiltDailySession {
  session: LearningSession;
  orderedCards: LearningCard[];
  breakdown: {
    dueAndBox1: number;
    weakTopicReinforcement: number;
    newLessonCards: number;
    egePractice: number;
    crossEraControl: number;
    backlogSmoothed: number;
  };
}

/**
 * Builds a balanced, non-overloading daily study session tailored to duration,
 * Leitner due queue, weak topics, current lesson, EGE tasks, and past-era retention.
 */
export function buildDailySession(params: {
  cards: LearningCard[];
  topics: HistoricalTopic[];
  progressMap: Record<string, UserProgress>;
  settings: AppSettings;
  now?: number;
}): BuiltDailySession {
  const { cards, topics, progressMap, settings } = params;
  const now = params.now ?? Date.now();
  const budget = Math.min(
    DURATION_TO_CARD_BUDGET[settings.dailyDurationMinutes],
    Math.max(10, settings.maxDailyOverdueCap),
  );

  const selectedIds = new Set<string>();
  const orderedCards: LearningCard[] = [];

  const pushCard = (c: LearningCard): boolean => {
    if (selectedIds.has(c.id) || orderedCards.length >= budget) return false;
    selectedIds.add(c.id);
    orderedCards.push(c);
    return true;
  };

  // Identify weak topics
  const weakTopicIds = new Set(
    Object.values(progressMap)
      .filter((p) => p.totalAttempts > 0 && (p.masteryPercent < 55 || p.systematicErrorCount > 0))
      .map((p) => p.topicId),
  );

  // 1. Due & Box 1 cards (sorted by urgency + weak topic priority + systematic error count)
  const dueCards = cards
    .filter((c) => {
      const urgency = getCardUrgency(c, settings.forgettingThresholdDays, now);
      return c.lastReview !== null && (urgency.isDue || c.box === 1);
    })
    .sort((a, b) => {
      const aWeak = weakTopicIds.has(a.topicId) ? 1 : 0;
      const bWeak = weakTopicIds.has(b.topicId) ? 1 : 0;
      if (aWeak !== bWeak) return bWeak - aWeak;
      if (a.box !== b.box) return a.box - b.box;
      if (a.returnToBox1Count !== b.returnToBox1Count) return b.returnToBox1Count - a.returnToBox1Count;
      return a.nextReview - b.nextReview;
    });

  // Cap due cards to max 60% of budget if there are new lesson cards to introduce, smoothing missed-day backlogs
  const maxDueQuota = Math.max(4, Math.floor(budget * 0.6));
  let dueAndBox1 = 0;
  for (const c of dueCards) {
    if (dueAndBox1 >= maxDueQuota) break;
    if (pushCard(c)) dueAndBox1 += 1;
  }
  const backlogSmoothed = Math.max(0, dueCards.length - dueAndBox1);

  // 2. Weak topic reinforcement (unseen or low-box cards in struggling topics)
  let weakTopicReinforcement = 0;
  const weakQuota = Math.max(2, Math.floor(budget * 0.2));
  const weakPool = cards.filter((c) => weakTopicIds.has(c.topicId) && !selectedIds.has(c.id) && c.box <= 2);
  for (const c of weakPool) {
    if (weakTopicReinforcement >= weakQuota) break;
    if (pushCard(c)) weakTopicReinforcement += 1;
  }

  // 3. New cards from active topic (or next incomplete topic in chronological order)
  const activeTopic =
    topics.find((t) => t.id === settings.activeTopicId) ??
    topics.find((t) => (progressMap[t.id]?.masteryPercent ?? 0) < 80) ??
    topics[0];

  let newLessonCards = 0;
  const newQuota = Math.max(3, Math.floor(budget * 0.25));
  if (activeTopic) {
    const activePool = cards.filter((c) => c.topicId === activeTopic.id && !selectedIds.has(c.id));
    for (const c of activePool) {
      if (newLessonCards >= newQuota) break;
      if (pushCard(c)) newLessonCards += 1;
    }
  }

  // 4. Dedicated EGE-format tasks (Part 1 & Part 2)
  let egePractice = 0;
  const egeQuota = Math.max(2, Math.floor(budget * 0.15));
  const egePool = cards
    .filter(
      (c) =>
        !selectedIds.has(c.id) &&
        (c.cardType === 'ege_format' || c.cardType === 'source_analysis' || c.cardType === 'cause_effect'),
    )
    .sort((a, b) => a.box - b.box);
  for (const c of egePool) {
    if (egePractice >= egeQuota) break;
    if (pushCard(c)) egePractice += 1;
  }

  // 5. Cross-era retention check from earlier studied modules (or fill remaining budget)
  let crossEraControl = 0;
  const studiedTopicIds = new Set(
    Object.values(progressMap)
      .filter((p) => p.totalAttempts > 0 && p.topicId !== activeTopic?.id)
      .map((p) => p.topicId),
  );
  const crossEraPool = cards
    .filter((c) => !selectedIds.has(c.id) && studiedTopicIds.has(c.topicId))
    .sort((a, b) => (a.lastReview ?? 0) - (b.lastReview ?? 0));

  for (const c of crossEraPool) {
    if (orderedCards.length >= budget) break;
    if (pushCard(c)) crossEraControl += 1;
  }

  // Fill any remaining slots with unseen cards in chronological module order
  if (orderedCards.length < budget) {
    const remainingPool = cards.filter((c) => !selectedIds.has(c.id));
    for (const c of remainingPool) {
      if (orderedCards.length >= budget) break;
      if (pushCard(c)) newLessonCards += 1;
    }
  }

  const todayStr = new Date(now).toISOString().slice(0, 10);
  const session: LearningSession = {
    id: `sess_${todayStr}_${now}`,
    date: todayStr,
    startedAt: now,
    completedAt: null,
    cards: orderedCards.map((c) => c.id),
    completedCards: [],
    correctAnswers: 0,
    incorrectAnswers: 0,
    duration: 0,
    targetDurationMinutes: settings.dailyDurationMinutes,
    backlogSmoothedCount: backlogSmoothed,
  };

  return {
    session,
    orderedCards,
    breakdown: {
      dueAndBox1,
      weakTopicReinforcement,
      newLessonCards,
      egePractice,
      crossEraControl,
      backlogSmoothed,
    },
  };
}
