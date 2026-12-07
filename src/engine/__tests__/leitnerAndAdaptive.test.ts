import { describe, expect, it } from 'vitest';
import type { LearningCard } from '../../types/models';
import { DAY_MS, DEFAULT_BOX_INTERVALS, evaluateLeitnerAnswer, getCardUrgency } from '../leitner';
import { computeTopicProgress } from '../adaptive';
import { buildDailySession } from '../sessionBuilder';
import { HISTORICAL_MODULES, HISTORICAL_TOPICS, INITIAL_CARDS } from '../../data/curriculum';
import { DEFAULT_SETTINGS } from '../../db/database';
import { BackupPayloadSchema } from '../../types/schemas';

describe('Leitner Spaced Repetition Engine', () => {
  const sampleCard = INITIAL_CARDS[0];
  const baseNow = 1_700_000_000_000;

  it('promotes card from Box 1 through Box 5 on confident correct answers and retains Box 5', () => {
    let card: LearningCard = { ...sampleCard, box: 1 };
    for (let expectedNext = 2; expectedNext <= 5; expectedNext++) {
      const res = evaluateLeitnerAnswer({
        card,
        userAnswer: card.answer,
        isCorrect: true,
        confidence: 'confident',
        responseTimeMs: 2500,
        settings: DEFAULT_SETTINGS,
        now: baseNow,
      });
      expect(res.newBox).toBe(expectedNext);
      expect(res.intervalDays).toBe(DEFAULT_BOX_INTERVALS[expectedNext as 1 | 2 | 3 | 4 | 5]);
      card = res.updatedCard;
    }

    // Correct answer on Box 5 stays in Box 5 with Box 5 interval
    const box5Res = evaluateLeitnerAnswer({
      card,
      userAnswer: card.answer,
      isCorrect: true,
      confidence: 'confident',
      responseTimeMs: 2000,
      settings: DEFAULT_SETTINGS,
      now: baseNow,
    });
    expect(box5Res.newBox).toBe(5);
    expect(box5Res.intervalDays).toBe(14);
    expect(box5Res.updatedCard.nextReview).toBe(baseNow + 14 * DAY_MS);
  });

  it('returns card to Box 1 on wrong answer or mistake/dont_know and tracks returnToBox1Count', () => {
    const box4Card = { ...sampleCard, box: 4 as const };
    const wrongRes = evaluateLeitnerAnswer({
      card: box4Card,
      userAnswer: 'Неверный вариант',
      isCorrect: false,
      confidence: 'mistake',
      responseTimeMs: 3200,
      settings: DEFAULT_SETTINGS,
      now: baseNow,
    });
    expect(wrongRes.newBox).toBe(1);
    expect(wrongRes.returnedToBox1).toBe(true);
    expect(wrongRes.updatedCard.returnToBox1Count).toBe(1);
    expect(wrongRes.updatedCard.incorrectCount).toBe(1);

    // Objective wrong overrides even if user clicked 'confident'
    const overrideRes = evaluateLeitnerAnswer({
      card: box4Card,
      userAnswer: 'Ошибка',
      isCorrect: false,
      confidence: 'confident',
      responseTimeMs: 1800,
      settings: DEFAULT_SETTINGS,
      now: baseNow,
    });
    expect(overrideRes.newBox).toBe(1);
    expect(overrideRes.attempt.isCorrect).toBe(false);
  });

  it('applies cautious retention when answer is correct but confidence is doubt', () => {
    const box3Card = { ...sampleCard, box: 3 as const };
    const doubtRes = evaluateLeitnerAnswer({
      card: box3Card,
      userAnswer: box3Card.answer,
      isCorrect: true,
      confidence: 'doubt',
      responseTimeMs: 4100,
      settings: DEFAULT_SETTINGS,
      now: baseNow,
    });
    expect(doubtRes.newBox).toBe(3);
    expect(doubtRes.cautiousHold).toBe(true);
    expect(doubtRes.intervalDays).toBe(2);
    expect(doubtRes.updatedCard.doubtCount).toBe(1);
  });

  it('detects stale overdue cards via forgetting threshold', () => {
    const overdueCard = {
      ...sampleCard,
      box: 2 as const,
      lastReview: baseNow - 12 * DAY_MS,
      nextReview: baseNow - 8 * DAY_MS,
    };
    const urgency = getCardUrgency(overdueCard, 5, baseNow);
    expect(urgency.isDue).toBe(true);
    expect(urgency.isStale).toBe(true);
    expect(urgency.overdueDays).toBe(8);
  });
});

describe('Adaptive Mastery & Daily Session Builder', () => {
  it('does not inflate topic mastery to 100% from answering only one card repeatedly', () => {
    const topic = HISTORICAL_TOPICS[0];
    const topicCards = INITIAL_CARDS.filter((c) => c.topicId === topic.id);
    expect(topicCards.length).toBeGreaterThanOrEqual(3);

    // Only first card reaches Box 5, other cards remain unstudied
    const modifiedCards = topicCards.map((c, idx) =>
      idx === 0
        ? { ...c, box: 5 as const, lastReview: Date.now(), correctCount: 5 }
        : c,
    );

    const progress = computeTopicProgress({
      topic,
      topicCards: modifiedCards,
      topicAttempts: [],
      settings: DEFAULT_SETTINGS,
    });

    expect(progress.masteryPercent).toBeLessThan(45);
  });

  it('smooths large overdue backlog instead of dumping all due cards into one session', () => {
    const now = Date.now();
    const overdueCards = INITIAL_CARDS.map((c) => ({
      ...c,
      box: 1 as const,
      lastReview: now - 10 * DAY_MS,
      nextReview: now - 5 * DAY_MS,
    }));

    const built = buildDailySession({
      cards: overdueCards,
      topics: HISTORICAL_TOPICS,
      progressMap: {},
      settings: { ...DEFAULT_SETTINGS, dailyDurationMinutes: 10 },
      now,
    });

    expect(built.orderedCards.length).toBe(10);
    expect(built.breakdown.backlogSmoothed).toBeGreaterThan(0);
  });

  it('does not immediately repeat Box 1 cards reviewed today and advances to unseen cards across topics', () => {
    const now = Date.now();
    // Simulate completing session 1 (18 cards), including some answered wrong -> Box 1 with nextReview = +1 day
    const session1 = buildDailySession({
      cards: INITIAL_CARDS,
      topics: HISTORICAL_TOPICS,
      progressMap: {},
      settings: { ...DEFAULT_SETTINGS, dailyDurationMinutes: 20 },
      now,
    });
    expect(session1.orderedCards.length).toBe(18);

    const session1Ids = new Set(session1.orderedCards.map((c) => c.id));
    const cardsAfterSession1 = INITIAL_CARDS.map((card, idx) => {
      if (!session1Ids.has(card.id)) return card;
      const res = evaluateLeitnerAnswer({
        card,
        userAnswer: idx % 2 === 0 ? 'Ошибка' : card.answer,
        isCorrect: idx % 2 !== 0,
        confidence: idx % 2 === 0 ? 'mistake' : 'confident',
        responseTimeMs: 2500,
        settings: DEFAULT_SETTINGS,
        now,
      });
      return res.updatedCard;
    });

    const session2 = buildDailySession({
      cards: cardsAfterSession1,
      topics: HISTORICAL_TOPICS,
      progressMap: {},
      settings: { ...DEFAULT_SETTINGS, dailyDurationMinutes: 20 },
      now: now + 60_000, // 1 minute later
    });

    expect(session2.orderedCards.length).toBe(18);
    const overlap = session2.orderedCards.filter((c) => session1Ids.has(c.id));
    expect(overlap).toHaveLength(0);
  });
});

describe('Curriculum & Schema Integrity', () => {
  it('contains all 11 historical modules and valid topic/card links', () => {
    expect(HISTORICAL_MODULES).toHaveLength(11);
    const moduleIds = new Set(HISTORICAL_MODULES.map((m) => m.id));
    const topicIds = new Set(HISTORICAL_TOPICS.map((t) => t.id));

    for (const topic of HISTORICAL_TOPICS) {
      expect(moduleIds.has(topic.moduleId)).toBe(true);
      expect(topic.codifierCode.length).toBeGreaterThan(0);
      expect(topic.comprehensionQuestions.length).toBeGreaterThanOrEqual(1);
    }

    for (const card of INITIAL_CARDS) {
      expect(topicIds.has(card.topicId)).toBe(true);
      expect(card.explanation.length).toBeGreaterThan(10);
    }

    // Verify all 14 or diverse card types are represented
    const cardTypes = new Set(INITIAL_CARDS.map((c) => c.cardType));
    expect(cardTypes.size).toBeGreaterThanOrEqual(12);
  });

  it('validates backup payload schema cleanly', () => {
    const validPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: DEFAULT_SETTINGS,
      progress: [],
      cardSnapshots: [],
      attempts: [],
      sessions: [],
    };
    expect(BackupPayloadSchema.safeParse(validPayload).success).toBe(true);
  });
});
