import type { CardType, HistoricalMapId, LearningCard, VerificationStatus } from '../../types/models';

export interface RawCardInput {
  id: string;
  topicId: string;
  moduleId: string;
  cardType: CardType;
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
  egeTaskNumber?: string;
  difficulty?: 1 | 2 | 3;
  verificationStatus?: VerificationStatus;
  source?: string;
}

export function makeCard(input: RawCardInput): LearningCard {
  let resolvedCorrectIndex = input.correctOptionIndex;
  if (resolvedCorrectIndex === undefined && input.options && input.options.length > 0) {
    const normAns = input.answer.trim().toLowerCase().replace(/ё/g, 'е');
    const exactIdx = input.options.findIndex(
      (o) => o.trim().toLowerCase().replace(/ё/g, 'е') === normAns,
    );
    if (exactIdx !== -1) {
      resolvedCorrectIndex = exactIdx;
    }
  }

  return {
    id: input.id,
    topicId: input.topicId,
    moduleId: input.moduleId,
    cardType: input.cardType,
    question: input.question,
    answer: input.answer,
    options: input.options,
    correctOptionIndex: resolvedCorrectIndex,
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
