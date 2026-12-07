import type {
  AppSettings,
  CardType,
  HistoricalTopic,
  LearningAttempt,
  LearningCard,
  UserProgress,
  WeakAreaCategory,
} from '../types/models';
import { getCardUrgency } from './leitner';

const BOX_WEIGHTS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 0.15,
  2: 0.35,
  3: 0.6,
  4: 0.85,
  5: 1.0,
};

export function mapCardTypeToWeakArea(cardType: CardType): WeakAreaCategory {
  switch (cardType) {
    case 'date_to_event':
    case 'event_to_date':
    case 'chronology':
      return 'dates';
    case 'personality':
    case 'personality_by_desc':
    case 'comparison':
      return 'personalities';
    case 'term':
      return 'concepts';
    case 'cause_effect':
      return 'causes';
    case 'map':
    case 'culture':
      return 'culture_maps';
    default:
      return 'ege';
  }
}

export const WEAK_AREA_LABELS: Record<WeakAreaCategory, string> = {
  dates: 'Хронология и даты',
  personalities: 'Исторические личности',
  concepts: 'Термины и понятия',
  causes: 'Причинно-следственные связи',
  ege: 'Задания формата ЕГЭ',
  culture_maps: 'Культура и исторические карты',
};

/**
 * Computes comprehensive topic mastery (0-100%) without inflating on repeated answers to the same single card.
 * Factors: distinct cards practiced, box distribution, error stability penalty, and forgetting-curve decay.
 */
export function computeTopicProgress(params: {
  topic: HistoricalTopic;
  topicCards: LearningCard[];
  topicAttempts: LearningAttempt[];
  existingProgress?: UserProgress;
  settings: AppSettings;
  now?: number;
}): UserProgress {
  const { topic, topicCards, topicAttempts, existingProgress, settings } = params;
  const now = params.now ?? Date.now();

  if (topicCards.length === 0) {
    return (
      existingProgress ?? {
        topicId: topic.id,
        masteryPercent: 0,
        stablePercent: 0,
        unstablePercent: 0,
        systematicErrorCount: 0,
        staleCardCount: 0,
        totalAttempts: 0,
        correctAttempts: 0,
        incorrectAttempts: 0,
        lastStudied: null,
        weakAreas: [],
        lessonPartCompleted: {
          study: false,
          understanding: false,
          flashcards: false,
          controlTest: false,
        },
        controlTestBestScore: null,
      }
    );
  }

  let totalWeight = 0;
  let stableCards = 0;
  let unstableCards = 0;
  let systematicErrors = 0;
  let staleCount = 0;
  let studiedCards = 0;
  let latestReview: number | null = existingProgress?.lastStudied ?? null;

  const weakCategoryErrors: Record<WeakAreaCategory, { errors: number; total: number }> = {
    dates: { errors: 0, total: 0 },
    personalities: { errors: 0, total: 0 },
    concepts: { errors: 0, total: 0 },
    causes: { errors: 0, total: 0 },
    ege: { errors: 0, total: 0 },
    culture_maps: { errors: 0, total: 0 },
  };

  for (const card of topicCards) {
    const attemptsForCard = card.correctCount + card.incorrectCount;
    const urgency = getCardUrgency(card, settings.forgettingThresholdDays, now);
    const area = mapCardTypeToWeakArea(card.cardType);

    weakCategoryErrors[area].total += attemptsForCard;
    weakCategoryErrors[area].errors += card.incorrectCount + card.returnToBox1Count;

    if (attemptsForCard === 0 && card.lastReview === null) {
      // Unstudied card contributes 0 to mastery
      continue;
    }

    studiedCards += 1;
    if (card.lastReview && (latestReview === null || card.lastReview > latestReview)) {
      latestReview = card.lastReview;
    }

    let cardScore = BOX_WEIGHTS[card.box];

    // Penalize systematic returns to Box 1 and high doubt rate
    if (card.returnToBox1Count >= 2 || card.incorrectCount > card.correctCount) {
      systematicErrors += 1;
      cardScore *= 0.65;
    } else if (card.box <= 3 || card.doubtCount > 0) {
      unstableCards += 1;
      if (card.doubtCount > 0) {
        cardScore *= 0.9;
      }
    }

    if (card.box >= 4 && card.returnToBox1Count < 2) {
      stableCards += 1;
    }

    if (urgency.isStale) {
      staleCount += 1;
      // Decay overdue knowledge so unused material does not stay at 100%
      const decayFactor = Math.max(0.55, 1 - urgency.overdueDays * 0.03);
      cardScore *= decayFactor;
    }

    totalWeight += cardScore;
  }

  // Coverage factor ensures answering 1 card 5 times cannot yield 100% topic mastery
  const rawAverageOverAllCards = totalWeight / topicCards.length;
  const lessonBonus =
    (existingProgress?.lessonPartCompleted.study ? 0.04 : 0) +
    (existingProgress?.lessonPartCompleted.understanding ? 0.04 : 0) +
    (existingProgress?.lessonPartCompleted.controlTest && (existingProgress.controlTestBestScore ?? 0) >= 70
      ? 0.06
      : 0);

  const masteryPercent = Math.min(
    100,
    Math.max(0, Math.round((rawAverageOverAllCards * 0.86 + (studiedCards > 0 ? lessonBonus : 0)) * 100)),
  );

  const stablePercent = Math.round((stableCards / topicCards.length) * 100);
  const unstablePercent = Math.round((unstableCards / topicCards.length) * 100);

  const weakAreas: WeakAreaCategory[] = (Object.entries(weakCategoryErrors) as [WeakAreaCategory, { errors: number; total: number }][])
    .filter(([, stats]) => stats.total > 0 && (stats.errors / stats.total >= 0.3 || stats.errors >= 2))
    .map(([area]) => area);

  const correctAttempts = topicAttempts.filter((a) => a.isCorrect).length;
  const incorrectAttempts = topicAttempts.filter((a) => !a.isCorrect).length;

  return {
    topicId: topic.id,
    masteryPercent,
    stablePercent,
    unstablePercent,
    systematicErrorCount: systematicErrors,
    staleCardCount: staleCount,
    totalAttempts: topicAttempts.length,
    correctAttempts,
    incorrectAttempts,
    lastStudied: latestReview,
    weakAreas,
    lessonPartCompleted: existingProgress?.lessonPartCompleted ?? {
      study: false,
      understanding: false,
      flashcards: false,
      controlTest: false,
    },
    controlTestBestScore: existingProgress?.controlTestBestScore ?? null,
  };
}

export interface AdaptiveDiagnosis {
  weakTopics: Array<{
    topic: HistoricalTopic;
    progress: UserProgress;
    reason: string;
  }>;
  categoryAccuracy: Record<WeakAreaCategory, { accuracy: number; total: number }>;
  recommendations: string[];
  suggestedComparisonIds: string[];
}

export function buildAdaptiveDiagnosis(params: {
  topics: HistoricalTopic[];
  progressMap: Record<string, UserProgress>;
  attempts: LearningAttempt[];
}): AdaptiveDiagnosis {
  const { topics, progressMap, attempts } = params;

  const categoryStats: Record<WeakAreaCategory, { correct: number; total: number }> = {
    dates: { correct: 0, total: 0 },
    personalities: { correct: 0, total: 0 },
    concepts: { correct: 0, total: 0 },
    causes: { correct: 0, total: 0 },
    ege: { correct: 0, total: 0 },
    culture_maps: { correct: 0, total: 0 },
  };

  for (const att of attempts) {
    const area = mapCardTypeToWeakArea(att.cardType);
    categoryStats[area].total += 1;
    if (att.isCorrect) categoryStats[area].correct += 1;
  }

  const categoryAccuracy = {} as Record<WeakAreaCategory, { accuracy: number; total: number }>;
  for (const key of Object.keys(categoryStats) as WeakAreaCategory[]) {
    const st = categoryStats[key];
    categoryAccuracy[key] = {
      accuracy: st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0,
      total: st.total,
    };
  }

  const weakTopics = topics
    .map((topic) => {
      const p = progressMap[topic.id];
      if (!p || p.totalAttempts === 0) return null;
      const isWeak = p.masteryPercent < 55 || p.systematicErrorCount > 0 || p.staleCardCount > 0;
      if (!isWeak) return null;

      let reason = 'Требуется закрепление материала';
      if (p.systematicErrorCount > 0) {
        reason = `Повторные ошибки (${p.systematicErrorCount} карт. возвращено в 1-ю коробку)`;
      } else if (p.staleCardCount > 0) {
        reason = `Материал давно не повторялся (${p.staleCardCount} карт.)`;
      } else if (p.weakAreas.length > 0) {
        reason = `Затруднения: ${p.weakAreas.map((w) => WEAK_AREA_LABELS[w]).join(', ')}`;
      }
      return { topic, progress: p, reason };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.progress.masteryPercent - b.progress.masteryPercent)
    .slice(0, 6);

  const recommendations: string[] = [];
  if (weakTopics.length > 0) {
    recommendations.push(
      `Сфокусируйтесь на теме «${weakTopics[0].topic.title}»: ${weakTopics[0].reason.toLowerCase()}.`,
    );
  }
  if (categoryAccuracy.dates.total >= 3 && categoryAccuracy.dates.accuracy < 70) {
    recommendations.push(
      'Точность по хронологии ниже 70% — используйте встроенные сравнительные таблицы правителей и эпох.',
    );
  }
  if (categoryAccuracy.causes.total >= 3 && categoryAccuracy.causes.accuracy < 70) {
    recommendations.push(
      'Усильте отработку причинно-следственных связей (задание 18 ЕГЭ): проговаривайте предпосылки до проверки ответа.',
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      'Отличный темп! Продолжайте ежедневные короткие сессии, чтобы перевести карточки в 4-ю и 5-ю коробки Лейтнера.',
    );
  }

  const suggestedComparisonIds: string[] = [];
  const weakIds = new Set(weakTopics.map((w) => w.topic.id));
  if (weakIds.has('m1_princes') || weakIds.has('m1_vladimir_yaroslav') || categoryAccuracy.dates.accuracy < 75) {
    suggestedComparisonIds.push('cmp_early_princes');
  }
  if (weakIds.has('m4_palace_coups') || weakIds.has('m4_peter_reforms')) {
    suggestedComparisonIds.push('cmp_palace_coups');
  }
  if (weakIds.has('m5_social_movements') || weakIds.has('m6_social_movements')) {
    suggestedComparisonIds.push('cmp_19c_movements');
  }

  return {
    weakTopics,
    categoryAccuracy,
    recommendations,
    suggestedComparisonIds,
  };
}
