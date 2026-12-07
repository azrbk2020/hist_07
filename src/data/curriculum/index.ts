import { COMPARATIVE_TABLES, EGE_2027_STRUCTURE, HISTORICAL_MODULES } from './modules';
import { TOPICS_1_4 } from './topics_1_4';
import { TOPICS_5_8 } from './topics_5_8';
import { TOPICS_9_11 } from './topics_9_11';
import { CARDS_1_4 } from './cards_1_4';
import { CARDS_5_8 } from './cards_5_8';
import { CARDS_9_11 } from './cards_9_11';
import { CARDS_EXTRA } from './cards_extra';
import { CARDS_WARS_EARLY } from './cards_wars_early';
import { CARDS_WARS_MODERN } from './cards_wars_modern';
import { CARDS_HARD_DATES_FIGURES } from './cards_hard_dates_figures';
import { WAR_CAMPAIGNS } from './wars';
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
  ...CARDS_WARS_EARLY,
  ...CARDS_WARS_MODERN,
  ...CARDS_HARD_DATES_FIGURES,
];

export { HISTORICAL_MODULES, COMPARATIVE_TABLES, EGE_2027_STRUCTURE, WAR_CAMPAIGNS };

