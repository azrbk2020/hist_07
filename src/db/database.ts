import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  HistoricalTopic,
  LearningAttempt,
  LearningCard,
  LearningSession,
  UserProgress,
} from '../types/models';
import { DEFAULT_BOX_INTERVALS } from '../engine/leitner';
import { HISTORICAL_TOPICS, INITIAL_CARDS } from '../data/curriculum';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'user_settings',
  boxIntervals: { ...DEFAULT_BOX_INTERVALS },
  doubtBehavior: 'stay',
  dailyDurationMinutes: 20,
  forgettingThresholdDays: 5,
  maxDailyOverdueCap: 40,
  activeModuleId: 'mod_1',
  activeTopicId: 'm1_slavs',
  streakDays: 0,
  lastActiveDate: null,
};

export class HistoryTrainerDB extends Dexie {
  topics!: Table<HistoricalTopic, string>;
  cards!: Table<LearningCard, string>;
  attempts!: Table<LearningAttempt, string>;
  progress!: Table<UserProgress, string>;
  sessions!: Table<LearningSession, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('HistoryEGE2027DB');
    this.version(1).stores({
      topics: 'id, moduleId, order, codifierCode',
      cards: 'id, topicId, moduleId, cardType, box, nextReview',
      attempts: 'id, cardId, topicId, timestamp',
      progress: 'topicId, masteryPercent, lastStudied',
      sessions: 'id, date, startedAt',
      settings: 'id',
    });
  }
}

export const db = new HistoryTrainerDB();

/**
 * Ensures IndexedDB is populated with the verified historical curriculum
 * while preserving all existing user Leitner progress and custom AI cards.
 */
export async function seedOrSyncDatabase(): Promise<{
  topics: HistoricalTopic[];
  cards: LearningCard[];
  attempts: LearningAttempt[];
  progress: UserProgress[];
  sessions: LearningSession[];
  settings: AppSettings;
}> {
  await db.transaction('rw', db.topics, db.cards, db.settings, async () => {
    await db.topics.bulkPut(HISTORICAL_TOPICS);

    const existingCards = await db.cards.toArray();
    const existingById = new Map(existingCards.map((c) => [c.id, c]));

    const cardsToPut: LearningCard[] = INITIAL_CARDS.map((seedCard) => {
      const existing = existingById.get(seedCard.id);
      if (!existing) return seedCard;
      // Preserve user Leitner state while updating verified content fields
      return {
        ...seedCard,
        box: existing.box,
        nextReview: existing.nextReview,
        lastReview: existing.lastReview,
        correctCount: existing.correctCount,
        incorrectCount: existing.incorrectCount,
        doubtCount: existing.doubtCount,
        returnToBox1Count: existing.returnToBox1Count,
        history: existing.history,
      };
    });

    await db.cards.bulkPut(cardsToPut);

    const existingSettings = await db.settings.get('user_settings');
    if (!existingSettings) {
      await db.settings.put(DEFAULT_SETTINGS);
    }
  });

  const [topics, cards, attempts, progress, sessions, settingsRow] = await Promise.all([
    db.topics.orderBy('order').toArray(),
    db.cards.toArray(),
    db.attempts.orderBy('timestamp').toArray(),
    db.progress.toArray(),
    db.sessions.orderBy('startedAt').reverse().toArray(),
    db.settings.get('user_settings'),
  ]);

  return {
    topics,
    cards,
    attempts,
    progress,
    sessions,
    settings: settingsRow ?? DEFAULT_SETTINGS,
  };
}
