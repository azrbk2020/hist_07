export type VerificationStatus = 'fipi' | 'verified' | 'needs_review';

export type CardType =
  | 'qa'
  | 'date_to_event'
  | 'event_to_date'
  | 'personality'
  | 'term'
  | 'chronology'
  | 'cause_effect'
  | 'matching'
  | 'comparison'
  | 'source_analysis'
  | 'personality_by_desc'
  | 'map'
  | 'culture'
  | 'ege_format';

export type ConfidenceRating = 'confident' | 'doubt' | 'mistake' | 'dont_know';

export type WeakAreaCategory = 'dates' | 'personalities' | 'concepts' | 'causes' | 'ege' | 'culture_maps';

export type HistoricalMapId =
  | 'kievan_rus'
  | 'kulikovo'
  | 'livonian_northern'
  | 'black_sea_wars'
  | 'war_1812'
  | 'ww1_eastern_front'
  | 'ww2_stalingrad_kursk'
  | 'ww2_major_ops';

export interface WarCampaign {
  id: string;
  era: 'early' | 'empire' | 'modern';
  title: string;
  years: string;
  opponents: string;
  topicIds: string[];
  mapId?: HistoricalMapId;
  summary: string;
  commanders: Array<{ name: string; side: 'russia' | 'opponent'; role: string }>;
  geographyPoints: Array<{ place: string; type: string; significance: string }>;
  keyBattles: Array<{ year: string; title: string; outcome: string }>;
  treatyOrResult: string;
  egeFocus: string;
}

export interface HistoricalDateItem {
  year: string;
  event: string;
}

export interface HistoricalPersonalityItem {
  name: string;
  role: string;
  contribution: string;
}

export interface HistoricalConceptItem {
  term: string;
  definition: string;
}

export interface EgeGuidance {
  tasks: string[];
  requiredKnowledge: string[];
  commonTraps: string[];
  mustMemorizeFacts: string[];
}

export interface TopicStructuredContent {
  chronologicalFrame: string;
  historicalContext: string;
  mainEvents: string[];
  courseOfEvents: string;
  outcomes: string[];
  significance: string;
}

export interface ComprehensionQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface HistoricalModule {
  id: string;
  order: number;
  title: string;
  period: string;
  description: string;
  codifierRange: string;
}

export interface HistoricalTopic {
  id: string;
  moduleId: string;
  order: number;
  title: string;
  period: string;
  codifierCode: string;
  content: TopicStructuredContent;
  keyDates: HistoricalDateItem[];
  personalities: HistoricalPersonalityItem[];
  concepts: HistoricalConceptItem[];
  causes: string[];
  consequences: string[];
  relatedTopics: string[];
  comprehensionQuestions: ComprehensionQuestion[];
  egeGuidance: EgeGuidance;
  verified: boolean;
  verificationStatus: VerificationStatus;
  source: string;
}

export interface CardHistoryEntry {
  timestamp: number;
  isCorrect: boolean;
  confidence: ConfidenceRating;
  previousBox: number;
  newBox: number;
  responseTimeMs: number;
}

export interface LearningCard {
  id: string;
  question: string;
  answer: string;
  options?: string[];
  correctOptionIndex?: number;
  sequenceItems?: string[];
  matchingLeft?: string[];
  matchingRight?: string[];
  sourceExcerpt?: string;
  mapId?: HistoricalMapId;
  explanation: string;
  errorReason?: string;
  historicalContext?: string;
  mnemonicTip?: string;
  relatedConnection?: string;
  topicId: string;
  moduleId: string;
  cardType: CardType;
  egeTaskNumber?: string;
  box: 1 | 2 | 3 | 4 | 5;
  nextReview: number;
  lastReview: number | null;
  correctCount: number;
  incorrectCount: number;
  doubtCount: number;
  returnToBox1Count: number;
  difficulty: 1 | 2 | 3;
  history: CardHistoryEntry[];
  verificationStatus: VerificationStatus;
  source: string;
  isAiGenerated?: boolean;
}

export interface LearningAttempt {
  id: string;
  cardId: string;
  topicId: string;
  cardType: CardType;
  userAnswer: string;
  isCorrect: boolean;
  confidence: ConfidenceRating;
  responseTime: number;
  timestamp: number;
  previousBox: number;
  newBox: number;
}

export interface UserProgress {
  topicId: string;
  masteryPercent: number;
  stablePercent: number;
  unstablePercent: number;
  systematicErrorCount: number;
  staleCardCount: number;
  totalAttempts: number;
  correctAttempts: number;
  incorrectAttempts: number;
  lastStudied: number | null;
  weakAreas: WeakAreaCategory[];
  lessonPartCompleted: {
    study: boolean;
    understanding: boolean;
    flashcards: boolean;
    controlTest: boolean;
  };
  controlTestBestScore: number | null;
}

export interface LearningSession {
  id: string;
  date: string;
  startedAt: number;
  completedAt: number | null;
  cards: string[];
  completedCards: string[];
  correctAnswers: number;
  incorrectAnswers: number;
  duration: number;
  targetDurationMinutes: 10 | 20 | 30 | 45 | 60;
  backlogSmoothedCount: number;
}

export interface AppSettings {
  id: 'user_settings';
  boxIntervals: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
  doubtBehavior: 'stay' | 'promote_cautious';
  dailyDurationMinutes: 10 | 20 | 30 | 45 | 60;
  forgettingThresholdDays: number;
  maxDailyOverdueCap: number;
  activeModuleId: string;
  activeTopicId: string;
  streakDays: number;
  lastActiveDate: string | null;
}

export interface ComparativeTableData {
  id: string;
  title: string;
  topicIds: string[];
  leftHeader: string;
  rightHeader: string;
  rows: Array<{
    criterion: string;
    leftValue: string;
    rightValue: string;
  }>;
  summary: string;
  verificationStatus: VerificationStatus;
}
