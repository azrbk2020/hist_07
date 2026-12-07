import { z } from 'zod';

export const ConfidenceRatingSchema = z.enum(['confident', 'doubt', 'mistake', 'dont_know']);

export const CardHistoryEntrySchema = z.object({
  timestamp: z.number(),
  isCorrect: z.boolean(),
  confidence: ConfidenceRatingSchema,
  previousBox: z.number().int().min(1).max(5),
  newBox: z.number().int().min(1).max(5),
  responseTimeMs: z.number().nonnegative(),
});

export const CardTypeSchema = z.enum([
  'qa',
  'date_to_event',
  'event_to_date',
  'personality',
  'term',
  'chronology',
  'cause_effect',
  'matching',
  'comparison',
  'source_analysis',
  'personality_by_desc',
  'map',
  'culture',
  'ege_format',
]);

export const LearningAttemptSchema = z.object({
  id: z.string(),
  cardId: z.string(),
  topicId: z.string(),
  cardType: CardTypeSchema,
  userAnswer: z.string(),
  isCorrect: z.boolean(),
  confidence: ConfidenceRatingSchema,
  responseTime: z.number().nonnegative(),
  timestamp: z.number(),
  previousBox: z.number().int().min(1).max(5),
  newBox: z.number().int().min(1).max(5),
});

export const CardProgressSnapshotSchema = z.object({
  id: z.string(),
  box: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  nextReview: z.number(),
  lastReview: z.number().nullable(),
  correctCount: z.number().int().nonnegative(),
  incorrectCount: z.number().int().nonnegative(),
  doubtCount: z.number().int().nonnegative(),
  returnToBox1Count: z.number().int().nonnegative(),
  history: z.array(CardHistoryEntrySchema),
});

export const UserProgressSchema = z.object({
  topicId: z.string(),
  masteryPercent: z.number().min(0).max(100),
  stablePercent: z.number().min(0).max(100),
  unstablePercent: z.number().min(0).max(100),
  systematicErrorCount: z.number().int().nonnegative(),
  staleCardCount: z.number().int().nonnegative(),
  totalAttempts: z.number().int().nonnegative(),
  correctAttempts: z.number().int().nonnegative(),
  incorrectAttempts: z.number().int().nonnegative(),
  lastStudied: z.number().nullable(),
  weakAreas: z.array(z.enum(['dates', 'personalities', 'concepts', 'causes', 'ege', 'culture_maps'])),
  lessonPartCompleted: z.object({
    study: z.boolean(),
    understanding: z.boolean(),
    flashcards: z.boolean(),
    controlTest: z.boolean(),
  }),
  controlTestBestScore: z.number().nullable(),
});

export const AppSettingsSchema = z.object({
  id: z.literal('user_settings'),
  boxIntervals: z.object({
    1: z.number().int().min(1).max(30),
    2: z.number().int().min(1).max(60),
    3: z.number().int().min(1).max(90),
    4: z.number().int().min(1).max(120),
    5: z.number().int().min(1).max(180),
  }),
  doubtBehavior: z.enum(['stay', 'promote_cautious']),
  dailyDurationMinutes: z.union([z.literal(10), z.literal(20), z.literal(30), z.literal(45), z.literal(60)]),
  forgettingThresholdDays: z.number().int().min(1).max(30),
  maxDailyOverdueCap: z.number().int().min(10).max(100),
  activeModuleId: z.string(),
  activeTopicId: z.string(),
  streakDays: z.number().int().nonnegative(),
  lastActiveDate: z.string().nullable(),
});

export const LearningSessionSchema = z.object({
  id: z.string(),
  date: z.string(),
  startedAt: z.number(),
  completedAt: z.number().nullable(),
  cards: z.array(z.string()),
  completedCards: z.array(z.string()),
  correctAnswers: z.number().int().nonnegative(),
  incorrectAnswers: z.number().int().nonnegative(),
  duration: z.number().nonnegative(),
  targetDurationMinutes: z.union([z.literal(10), z.literal(20), z.literal(30), z.literal(45), z.literal(60)]),
  backlogSmoothedCount: z.number().int().nonnegative(),
});

export const BackupPayloadSchema = z.object({
  version: z.number().int(),
  exportedAt: z.string(),
  settings: AppSettingsSchema,
  progress: z.array(UserProgressSchema),
  cardSnapshots: z.array(CardProgressSnapshotSchema),
  attempts: z.array(LearningAttemptSchema),
  sessions: z.array(LearningSessionSchema),
});

export type BackupPayload = z.infer<typeof BackupPayloadSchema>;
