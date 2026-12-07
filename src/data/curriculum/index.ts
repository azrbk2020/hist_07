import { COMPARATIVE_TABLES, EGE_2027_STRUCTURE, HISTORICAL_MODULES } from './modules';
import { TOPICS_1_4 } from './topics_1_4';
import { TOPICS_5_8 } from './topics_5_8';
import { TOPICS_9_11 } from './topics_9_11';
import { CARDS_1_4 } from './cards_1_4';
import { CARDS_5_8 } from './cards_5_8';
import { CARDS_9_11 } from './cards_9_11';
import { CARDS_EXTRA } from './cards_extra';
import type { HistoricalTopic, LearningCard } from '../../types/models';

export const HISTORICAL_TOPICS: HistoricalTopic[] = [
  ...TOPICS_1_4,
  ...TOPICS_5_8,
  ...TOPICS_9_11,
];

export const INITIAL_CARDS: LearningCard[] = [
  ...CARDS_1_4,
  ...CARDS_5_8,
  ...CARDS_9_11,
  ...CARDS_EXTRA,
];

export { HISTORICAL_MODULES, COMPARATIVE_TABLES, EGE_2027_STRUCTURE };
