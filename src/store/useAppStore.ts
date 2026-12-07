import { create } from 'zustand';
import type {
  AppSettings,
  ConfidenceRating,
  HistoricalTopic,
  LearningAttempt,
  LearningCard,
  LearningSession,
  UserProgress,
} from '../types/models';
import { BackupPayloadSchema } from '../types/schemas';
import { db, DEFAULT_SETTINGS, seedOrSyncDatabase } from '../db/database';
import { evaluateLeitnerAnswer, getCardUrgency } from '../engine/leitner';
import { computeTopicProgress } from '../engine/adaptive';
import { buildDailySession, type BuiltDailySession } from '../engine/sessionBuilder';
import { makeCard } from '../data/curriculum/cardFactory';

export type AppView = 'dashboard' | 'course' | 'wars' | 'leitner' | 'ege' | 'analytics' | 'settings';

interface AppState {
  isInitialized: boolean;
  isLoading: boolean;
  currentView: AppView;
  topics: HistoricalTopic[];
  cards: LearningCard[];
  attempts: LearningAttempt[];
  progressMap: Record<string, UserProgress>;
  sessions: LearningSession[];
  settings: AppSettings;
  activeSession: BuiltDailySession | null;
  selectedTopicId: string;

  init: () => Promise<void>;
  setView: (view: AppView) => void;
  selectTopic: (topicId: string) => void;
  startDailySession: () => void;
  startCustomSession: (topicId?: string, onlyDue?: boolean) => void;
  startCampaignSession: (topicIds: string[]) => void;
  submitCardAnswer: (params: {
    cardId: string;
    userAnswer: string;
    isCorrect: boolean;
    confidence: ConfidenceRating;
    responseTimeMs: number;
  }) => Promise<ReturnType<typeof evaluateLeitnerAnswer> | null>;
  completeActiveSession: () => Promise<void>;
  markLessonPart: (
    topicId: string,
    part: keyof UserProgress['lessonPartCompleted'],
    controlTestScore?: number,
  ) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  addAiGeneratedCards: (
    topicId: string,
    moduleId: string,
    items: Array<{
      question: string;
      answer: string;
      options: string[];
      correctOptionIndex?: number;
      explanation: string;
      cardType: string;
    }>,
  ) => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  resetAllProgress: () => Promise<void>;
}

function getLocalDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const useAppStore = create<AppState>((set, get) => ({
  isInitialized: false,
  isLoading: true,
  currentView: 'dashboard',
  topics: [],
  cards: [],
  attempts: [],
  progressMap: {},
  sessions: [],
  settings: DEFAULT_SETTINGS,
  activeSession: null,
  selectedTopicId: 'm1_slavs',

  init: async () => {
    set({ isLoading: true });
    const data = await seedOrSyncDatabase();
    const existingProgressByTopic = new Map(data.progress.map((p) => [p.topicId, p]));

    const progressMap: Record<string, UserProgress> = {};
    for (const topic of data.topics) {
      const topicCards = data.cards.filter((c) => c.topicId === topic.id);
      const topicAttempts = data.attempts.filter((a) => a.topicId === topic.id);
      progressMap[topic.id] = computeTopicProgress({
        topic,
        topicCards,
        topicAttempts,
        existingProgress: existingProgressByTopic.get(topic.id),
        settings: data.settings,
      });
    }

    await db.progress.bulkPut(Object.values(progressMap));

    set({
      isInitialized: true,
      isLoading: false,
      topics: data.topics,
      cards: data.cards,
      attempts: data.attempts,
      progressMap,
      sessions: data.sessions,
      settings: data.settings,
      selectedTopicId: data.settings.activeTopicId || data.topics[0]?.id || 'm1_slavs',
    });
  },

  setView: (view) => set({ currentView: view }),

  selectTopic: async (topicId) => {
    const topic = get().topics.find((t) => t.id === topicId);
    if (!topic) return;
    const updatedSettings: AppSettings = {
      ...get().settings,
      activeTopicId: topic.id,
      activeModuleId: topic.moduleId,
    };
    await db.settings.put(updatedSettings);
    set({ selectedTopicId: topicId, settings: updatedSettings });
  },

  startDailySession: () => {
    const { cards, topics, progressMap, settings } = get();
    const built = buildDailySession({
      cards,
      topics,
      progressMap,
      settings,
    });
    set({ activeSession: built, currentView: 'leitner' });
  },

  startCustomSession: (topicId, onlyDue) => {
    const { cards, settings } = get();
    const now = Date.now();
    const isDueCard = (c: LearningCard) =>
      c.lastReview !== null && getCardUrgency(c, settings.forgettingThresholdDays, now).isDue;

    let pool = cards;
    if (topicId) {
      pool = pool.filter((c) => c.topicId === topicId);
    }
    if (onlyDue) {
      pool = pool.filter((c) => isDueCard(c));
    }

    const sortedPool = [...pool].sort((a, b) => {
      const aDue = isDueCard(a);
      const bDue = isDueCard(b);
      if (aDue !== bDue) return aDue ? -1 : 1;
      if (aDue && bDue) return a.nextReview - b.nextReview;

      const aUnseen = a.lastReview === null;
      const bUnseen = b.lastReview === null;
      if (aUnseen !== bUnseen) return aUnseen ? -1 : 1;
      if (aUnseen && bUnseen) return 0;

      return (a.lastReview ?? 0) - (b.lastReview ?? 0);
    });

    const orderedCards = sortedPool.slice(0, 20);
    const todayStr = getLocalDateKey(now);
    set({
      activeSession: {
        session: {
          id: `custom_${now}`,
          date: todayStr,
          startedAt: now,
          completedAt: null,
          cards: orderedCards.map((c) => c.id),
          completedCards: [],
          correctAnswers: 0,
          incorrectAnswers: 0,
          duration: 0,
          targetDurationMinutes: settings.dailyDurationMinutes,
          backlogSmoothedCount: 0,
        },
        orderedCards,
        breakdown: {
          dueAndBox1: orderedCards.filter((c) => isDueCard(c)).length,
          weakTopicReinforcement: 0,
          newLessonCards: orderedCards.filter((c) => c.lastReview === null).length,
          egePractice: orderedCards.filter((c) => c.cardType === 'ege_format').length,
          crossEraControl: 0,
          backlogSmoothed: 0,
        },
      },
      currentView: 'leitner',
    });
  },

  startCampaignSession: (topicIds) => {
    const { cards, settings } = get();
    const now = Date.now();
    const topicSet = new Set(topicIds);
    const isDueCard = (c: LearningCard) =>
      c.lastReview !== null && getCardUrgency(c, settings.forgettingThresholdDays, now).isDue;

    const militaryPriorityTypes = new Set<LearningCard['cardType']>([
      'map',
      'personality',
      'personality_by_desc',
      'date_to_event',
      'event_to_date',
      'chronology',
    ]);

    const pool = cards.filter((c) => topicSet.has(c.topicId));
    const sortedPool = [...pool].sort((a, b) => {
      const aDue = isDueCard(a);
      const bDue = isDueCard(b);
      if (aDue !== bDue) return aDue ? -1 : 1;

      const aUnseen = a.lastReview === null;
      const bUnseen = b.lastReview === null;
      if (aUnseen !== bUnseen) return aUnseen ? -1 : 1;

      const aMil = militaryPriorityTypes.has(a.cardType);
      const bMil = militaryPriorityTypes.has(b.cardType);
      if (aMil !== bMil) return aMil ? -1 : 1;

      if (a.difficulty !== b.difficulty) return b.difficulty - a.difficulty;
      return (a.lastReview ?? 0) - (b.lastReview ?? 0);
    });

    const orderedCards = sortedPool.slice(0, 20);
    const todayStr = getLocalDateKey(now);
    set({
      activeSession: {
        session: {
          id: `war_${now}`,
          date: todayStr,
          startedAt: now,
          completedAt: null,
          cards: orderedCards.map((c) => c.id),
          completedCards: [],
          correctAnswers: 0,
          incorrectAnswers: 0,
          duration: 0,
          targetDurationMinutes: settings.dailyDurationMinutes,
          backlogSmoothedCount: 0,
        },
        orderedCards,
        breakdown: {
          dueAndBox1: orderedCards.filter((c) => isDueCard(c)).length,
          weakTopicReinforcement: 0,
          newLessonCards: orderedCards.filter((c) => c.lastReview === null).length,
          egePractice: orderedCards.filter((c) => c.cardType === 'ege_format').length,
          crossEraControl: 0,
          backlogSmoothed: 0,
        },
      },
      currentView: 'leitner',
    });
  },

  submitCardAnswer: async ({ cardId, userAnswer, isCorrect, confidence, responseTimeMs }) => {
    const state = get();
    const card = state.cards.find((c) => c.id === cardId);
    if (!card) return null;

    const now = Date.now();
    const result = evaluateLeitnerAnswer({
      card,
      userAnswer,
      isCorrect,
      confidence,
      responseTimeMs,
      settings: state.settings,
      now,
    });

    const newCards = state.cards.map((c) => (c.id === cardId ? result.updatedCard : c));
    const newAttempts = [...state.attempts, result.attempt];

    const topic = state.topics.find((t) => t.id === card.topicId);
    const updatedProgressMap = { ...state.progressMap };

    if (topic) {
      const topicCards = newCards.filter((c) => c.topicId === topic.id);
      const topicAttempts = newAttempts.filter((a) => a.topicId === topic.id);
      const updatedProg = computeTopicProgress({
        topic,
        topicCards,
        topicAttempts,
        existingProgress: updatedProgressMap[topic.id],
        settings: state.settings,
        now,
      });
      updatedProgressMap[topic.id] = updatedProg;
      await db.progress.put(updatedProg);
    }

    // Update streak if first activity today
    const today = getLocalDateKey(now);
    const yesterday = getLocalDateKey(now - 24 * 60 * 60 * 1000);
    let updatedSettings = state.settings;
    if (state.settings.lastActiveDate !== today) {
      const nextStreak =
        state.settings.lastActiveDate === yesterday ? state.settings.streakDays + 1 : 1;
      updatedSettings = {
        ...state.settings,
        streakDays: nextStreak,
        lastActiveDate: today,
      };
      await db.settings.put(updatedSettings);
    }

    // Update active session state if running
    let nextActiveSession = state.activeSession;
    if (nextActiveSession && nextActiveSession.session.cards.includes(cardId)) {
      const sess = nextActiveSession.session;
      const alreadyDone = sess.completedCards.includes(cardId);
      const updatedSess: LearningSession = {
        ...sess,
        completedCards: alreadyDone ? sess.completedCards : [...sess.completedCards, cardId],
        correctAnswers: sess.correctAnswers + (result.attempt.isCorrect ? 1 : 0),
        incorrectAnswers: sess.incorrectAnswers + (result.attempt.isCorrect ? 0 : 1),
        duration: Math.max(1, Math.round((now - sess.startedAt) / 60000)),
      };
      nextActiveSession = {
        ...nextActiveSession,
        session: updatedSess,
        orderedCards: nextActiveSession.orderedCards.map((c) =>
          c.id === cardId ? result.updatedCard : c,
        ),
      };
    }

    await Promise.all([db.cards.put(result.updatedCard), db.attempts.put(result.attempt)]);

    set({
      cards: newCards,
      attempts: newAttempts,
      progressMap: updatedProgressMap,
      settings: updatedSettings,
      activeSession: nextActiveSession,
    });

    return result;
  },

  completeActiveSession: async () => {
    const { activeSession, sessions } = get();
    if (!activeSession) return;
    const completed: LearningSession = {
      ...activeSession.session,
      completedAt: Date.now(),
      duration: Math.max(1, Math.round((Date.now() - activeSession.session.startedAt) / 60000)),
    };
    await db.sessions.put(completed);
    set({
      sessions: [completed, ...sessions.filter((s) => s.id !== completed.id)],
      activeSession: null,
    });
  },

  markLessonPart: async (topicId, part, controlTestScore) => {
    const state = get();
    const topic = state.topics.find((t) => t.id === topicId);
    if (!topic) return;
    const prev = state.progressMap[topicId];
    const nextExisting: UserProgress = {
      ...prev,
      lessonPartCompleted: {
        ...prev.lessonPartCompleted,
        [part]: true,
      },
      controlTestBestScore:
        controlTestScore !== undefined
          ? Math.max(prev.controlTestBestScore ?? 0, controlTestScore)
          : prev.controlTestBestScore,
    };

    const topicCards = state.cards.filter((c) => c.topicId === topicId);
    const topicAttempts = state.attempts.filter((a) => a.topicId === topicId);
    const computed = computeTopicProgress({
      topic,
      topicCards,
      topicAttempts,
      existingProgress: nextExisting,
      settings: state.settings,
    });

    await db.progress.put(computed);
    set({
      progressMap: {
        ...state.progressMap,
        [topicId]: computed,
      },
    });
  },

  updateSettings: async (partial) => {
    const next: AppSettings = {
      ...get().settings,
      ...partial,
      boxIntervals: {
        ...get().settings.boxIntervals,
        ...(partial.boxIntervals ?? {}),
      },
    };
    await db.settings.put(next);
    set({ settings: next });
  },

  addAiGeneratedCards: async (topicId, moduleId, items) => {
    const now = Date.now();
    const created: LearningCard[] = items.map((item, idx) =>
      makeCard({
        id: `ai_${topicId}_${now}_${idx}`,
        topicId,
        moduleId,
        cardType: 'qa',
        question: item.question,
        answer: item.answer,
        options: item.options,
        correctOptionIndex: item.correctOptionIndex,
        explanation: item.explanation,
        verificationStatus: 'needs_review',
        source: 'Сгенерировано ИИ-помощником (требует проверки по ФИПИ)',
      }),
    );
    const withFlag = created.map((c) => ({ ...c, isAiGenerated: true }));
    await db.cards.bulkPut(withFlag);

    const nextCards = [...get().cards, ...withFlag];
    set({ cards: nextCards });
  },

  exportBackupJson: () => {
    const { settings, progressMap, cards, attempts, sessions } = get();
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      progress: Object.values(progressMap),
      cardSnapshots: cards.map((c) => ({
        id: c.id,
        box: c.box,
        nextReview: c.nextReview,
        lastReview: c.lastReview,
        correctCount: c.correctCount,
        incorrectCount: c.incorrectCount,
        doubtCount: c.doubtCount,
        returnToBox1Count: c.returnToBox1Count,
        history: c.history,
      })),
      attempts,
      sessions,
    };
    return JSON.stringify(payload, null, 2);
  },

  importBackupJson: async (jsonText) => {
    try {
      const parsedRaw = JSON.parse(jsonText);
      const result = BackupPayloadSchema.safeParse(parsedRaw);
      if (!result.success) {
        return { ok: false, error: 'Файл не соответствует формату резервной копии.' };
      }

      const data = result.data;
      const snapMap = new Map(data.cardSnapshots.map((s) => [s.id, s]));
      const updatedCards = get().cards.map((card) => {
        const snap = snapMap.get(card.id);
        if (!snap) return card;
        return {
          ...card,
          box: snap.box,
          nextReview: snap.nextReview,
          lastReview: snap.lastReview,
          correctCount: snap.correctCount,
          incorrectCount: snap.incorrectCount,
          doubtCount: snap.doubtCount,
          returnToBox1Count: snap.returnToBox1Count,
          history: snap.history,
        };
      });

      await db.transaction('rw', db.cards, db.attempts, db.progress, db.sessions, db.settings, async () => {
        await db.cards.bulkPut(updatedCards);
        await db.attempts.clear();
        await db.attempts.bulkPut(data.attempts);
        await db.progress.clear();
        await db.progress.bulkPut(data.progress);
        await db.sessions.clear();
        await db.sessions.bulkPut(data.sessions);
        await db.settings.put(data.settings);
      });

      await get().init();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Ошибка чтения JSON-файла.' };
    }
  },

  resetAllProgress: async () => {
    await db.transaction('rw', db.cards, db.attempts, db.progress, db.sessions, db.settings, async () => {
      await db.cards.clear();
      await db.attempts.clear();
      await db.progress.clear();
      await db.sessions.clear();
      await db.settings.clear();
    });
    await get().init();
  },
}));
