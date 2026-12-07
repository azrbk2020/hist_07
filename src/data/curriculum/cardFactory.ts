import type { CardType, LearningCard, VerificationStatus } from '../../types/models';

export interface RawCardInput {
  id: string;
  topicId: string;
  moduleId: string;
  cardType: CardType;
  question: string;
  answer: string;
  options?: string[];
  sequenceItems?: string[];
  matchingLeft?: string[];
  matchingRight?: string[];
  sourceExcerpt?: string;
  mapId?: 'kievan_rus' | 'kulikovo' | 'war_1812' | 'ww2_stalingrad_kursk';
  explanation: string;
  errorReason?: string;
  historicalContext?: string;
  mnemonicTip?: string;
  relatedConnection?: string;
  egeTaskNumber?: string;
  difficulty?: 1 | 2 | 3;
  verificationStatus?: VerificationStatus;
  source?: string;
}

export function makeCard(input: RawCardInput): LearningCard {
  return {
    id: input.id,
    topicId: input.topicId,
    moduleId: input.moduleId,
    cardType: input.cardType,
    question: input.question,
    answer: input.answer,
    options: input.options,
    sequenceItems: input.sequenceItems,
    matchingLeft: input.matchingLeft,
    matchingRight: input.matchingRight,
    sourceExcerpt: input.sourceExcerpt,
    mapId: input.mapId,
    explanation: input.explanation,
    errorReason: input.errorReason,
    historicalContext: input.historicalContext,
    mnemonicTip: input.mnemonicTip,
    relatedConnection: input.relatedConnection,
    egeTaskNumber: input.egeTaskNumber,
    difficulty: input.difficulty ?? 2,
    box: 1,
    nextReview: 0,
    lastReview: null,
    correctCount: 0,
    incorrectCount: 0,
    doubtCount: 0,
    returnToBox1Count: 0,
    history: [],
    verificationStatus: input.verificationStatus ?? 'fipi',
    source: input.source ?? 'Кодификатор ФИПИ ЕГЭ 2027',
  };
}
