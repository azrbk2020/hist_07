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

  const isUnseen = (c: LearningCard): boolean => c.lastReview === null;
  const isDue = (c: LearningCard): boolean =>
    c.lastReview !== null && getCardUrgency(c, settings.forgettingThresholdDays, now).isDue;
  const isAvailable = (c: LearningCard): boolean => isUnseen(c) || isDue(c);

  const topicOrderMap = new Map(topics.map((t, idx) => [t.id, idx]));
  const activeIdxRaw = topics.findIndex((t) => t.id === settings.activeTopicId);
  const activeIdx =
    activeIdxRaw >= 0
      ? activeIdxRaw
      : Math.max(
          0,
          topics.findIndex((t) => (progressMap[t.id]?.masteryPercent ?? 0) < 80),
        );
  const orderedTopicsFromActive = [
    ...topics.slice(activeIdx),
    ...topics.slice(0, activeIdx),
  ];
  const topicDistanceFromActive = (topicId: string): number => {
    const idx = topicOrderMap.get(topicId) ?? 0;
    return (idx - activeIdx + topics.length) % Math.max(1, topics.length);
  };

  // 1. Genuinely due cards (strictly respect nextReview; do NOT bypass interval just because box === 1)
  const dueCards = cards
    .filter((c) => isDue(c))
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

  // 2. Weak topic reinforcement (only unseen or due low-box cards in struggling topics)
  let weakTopicReinforcement = 0;
  const weakQuota = Math.max(2, Math.floor(budget * 0.2));
  const weakPool = cards
    .filter((c) => weakTopicIds.has(c.topicId) && !selectedIds.has(c.id) && c.box <= 2 && isAvailable(c))
    .sort((a, b) => {
      if (isUnseen(a) !== isUnseen(b)) return isUnseen(a) ? -1 : 1;
      return a.nextReview - b.nextReview;
    });
  for (const c of weakPool) {
    if (weakTopicReinforcement >= weakQuota) break;
    if (pushCard(c)) weakTopicReinforcement += 1;
  }

  // 3. New unseen cards starting from active topic and advancing sequentially through subsequent topics
  const activeTopic = orderedTopicsFromActive[0];

  let newLessonCards = 0;
  const newQuota = Math.max(3, Math.floor(budget * 0.25));
  for (const topic of orderedTopicsFromActive) {
    if (newLessonCards >= newQuota) break;
    const unseenInTopic = cards.filter(
      (c) => c.topicId === topic.id && !selectedIds.has(c.id) && isUnseen(c),
    );
    for (const c of unseenInTopic) {
      if (newLessonCards >= newQuota) break;
      if (pushCard(c)) newLessonCards += 1;
    }
  }

  // 4. Dedicated EGE-format tasks (unseen or due first)
  let egePractice = 0;
  const egeQuota = Math.max(2, Math.floor(budget * 0.15));
  const egePool = cards
    .filter(
      (c) =>
        !selectedIds.has(c.id) &&
        isAvailable(c) &&
        (c.cardType === 'ege_format' || c.cardType === 'source_analysis' || c.cardType === 'cause_effect'),
    )
    .sort((a, b) => {
      if (isUnseen(a) !== isUnseen(b)) return isUnseen(a) ? -1 : 1;
      return a.box - b.box;
    });
  for (const c of egePool) {
    if (egePractice >= egeQuota) break;
    if (pushCard(c)) egePractice += 1;
  }

  // 5. Cross-era retention check from earlier studied modules (only genuinely due or unseen cards)
  let crossEraControl = 0;
  const studiedTopicIds = new Set(
    Object.values(progressMap)
      .filter((p) => p.totalAttempts > 0 && p.topicId !== activeTopic?.id)
      .map((p) => p.topicId),
  );
  const crossEraPool = cards
    .filter((c) => !selectedIds.has(c.id) && isAvailable(c) && studiedTopicIds.has(c.topicId))
    .sort((a, b) => (a.lastReview ?? 0) - (b.lastReview ?? 0));

  for (const c of crossEraPool) {
    if (orderedCards.length >= budget) break;
    if (pushCard(c)) crossEraControl += 1;
  }

  // 6a. Fill remaining slots with unseen cards (in topic progression order), then any remaining due cards
  if (orderedCards.length < budget) {
    const remainingUnseen = cards
      .filter((c) => !selectedIds.has(c.id) && isUnseen(c))
      .sort((a, b) => topicDistanceFromActive(a.topicId) - topicDistanceFromActive(b.topicId));
    for (const c of remainingUnseen) {
      if (orderedCards.length >= budget) break;
      if (pushCard(c)) newLessonCards += 1;
    }
  }

  if (orderedCards.length < budget) {
    const remainingDue = cards
      .filter((c) => !selectedIds.has(c.id) && isDue(c))
      .sort((a, b) => a.nextReview - b.nextReview);
    for (const c of remainingDue) {
      if (orderedCards.length >= budget) break;
      if (pushCard(c)) dueAndBox1 += 1;
    }
  }

  // 6b. Only if every card in the bank is already studied and none are due, fill with oldest-reviewed cards
  if (orderedCards.length < budget) {
    const fallbackOldest = cards
      .filter((c) => !selectedIds.has(c.id))
      .sort((a, b) => (a.lastReview ?? 0) - (b.lastReview ?? 0));
    for (const c of fallbackOldest) {
      if (orderedCards.length >= budget) break;
      if (pushCard(c)) crossEraControl += 1;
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
