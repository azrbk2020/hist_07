import { describe, expect, it } from 'vitest';
import { HISTORICAL_MODULES, HISTORICAL_TOPICS, INITIAL_CARDS, WAR_CAMPAIGNS } from '../../data/curriculum';
import {
  isChronologyCorrect,
  isMatchingCorrect,
  isOptionCorrect,
  isOptionTheCorrectOne,
  resolveCorrectOptionIndex,
} from '../answerCheck';

describe('Curriculum & Answer Checking Integrity', () => {
  it('contains expanded card bank (240+ cards) with unique IDs and valid topic/module references', () => {
    expect(INITIAL_CARDS.length).toBeGreaterThanOrEqual(240);

    const ids = INITIAL_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);

    const topicIds = new Set(HISTORICAL_TOPICS.map((t) => t.id));
    const moduleIds = new Set(HISTORICAL_MODULES.map((m) => m.id));

    for (const card of INITIAL_CARDS) {
      expect(topicIds.has(card.topicId), `Unknown topicId ${card.topicId} on ${card.id}`).toBe(true);
      expect(moduleIds.has(card.moduleId), `Unknown moduleId ${card.moduleId} on ${card.id}`).toBe(true);
    }

    expect(WAR_CAMPAIGNS.length).toBeGreaterThanOrEqual(10);
    for (const war of WAR_CAMPAIGNS) {
      expect(war.topicIds.length).toBeGreaterThan(0);
      for (const tid of war.topicIds) {
        expect(topicIds.has(tid), `Unknown topicId ${tid} in war ${war.id}`).toBe(true);
      }
    }
  });

  it('every multiple-choice card resolves an exact valid correctOptionIndex and grades only that option as correct', () => {
    const mcqCards = INITIAL_CARDS.filter((c) => c.options && c.options.length > 0);
    expect(mcqCards.length).toBeGreaterThanOrEqual(190);

    for (const card of mcqCards) {
      const opts = card.options!;
      expect(new Set(opts).size, `Duplicate options in ${card.id}`).toBe(opts.length);

      const idx = resolveCorrectOptionIndex(card);
      expect(idx, `Missing correctOptionIndex for ${card.id}`).not.toBeNull();
      expect(idx!, `Out of bounds correctOptionIndex for ${card.id}`).toBeGreaterThanOrEqual(0);
      expect(idx!, `Out of bounds correctOptionIndex for ${card.id}`).toBeLessThan(opts.length);

      opts.forEach((opt, i) => {
        const expected = i === idx;
        expect(
          isOptionCorrect(card, opt),
          `Card ${card.id} option[${i}] ("${opt}") expected=${expected}`,
        ).toBe(expected);
        expect(
          isOptionTheCorrectOne(card, opt, i),
          `Card ${card.id} highlight option[${i}] expected=${expected}`,
        ).toBe(expected);
      });
    }
  });

  it('every chronology card has >= 2 unique sequence items and grades exact order accurately', () => {
    const chronCards = INITIAL_CARDS.filter((c) => c.cardType === 'chronology');
    expect(chronCards.length).toBeGreaterThan(0);

    for (const card of chronCards) {
      expect(card.sequenceItems).toBeDefined();
      const items = card.sequenceItems!;
      expect(items.length).toBeGreaterThanOrEqual(3);
      expect(new Set(items).size).toBe(items.length);

      expect(isChronologyCorrect(card, [...items])).toBe(true);
      expect(isChronologyCorrect(card, [...items].reverse())).toBe(false);
    }
  });

  it('every matching card has aligned unique pairs and grades exact matches accurately', () => {
    const matchCards = INITIAL_CARDS.filter((c) => c.cardType === 'matching');
    expect(matchCards.length).toBeGreaterThan(0);

    for (const card of matchCards) {
      expect(card.matchingLeft).toBeDefined();
      expect(card.matchingRight).toBeDefined();
      const left = card.matchingLeft!;
      const right = card.matchingRight!;
      expect(left.length).toBeGreaterThanOrEqual(2);
      expect(left.length).toBe(right.length);
      expect(new Set(right).size).toBe(right.length);

      const correctMap: Record<number, string> = {};
      const wrongMap: Record<number, string> = {};
      right.forEach((val, idx) => {
        correctMap[idx] = val;
        wrongMap[idx] = right[(idx + 1) % right.length];
      });

      expect(isMatchingCorrect(card, correctMap)).toBe(true);
      expect(isMatchingCorrect(card, wrongMap)).toBe(false);
    }
  });

  it('every topic comprehension question has valid correctIndex and unique options', () => {
    for (const topic of HISTORICAL_TOPICS) {
      expect(topic.comprehensionQuestions.length).toBeGreaterThan(0);
      for (const q of topic.comprehensionQuestions) {
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(q.options.length);
      }
    }
  });

  it('handles legacy/AI cards without correctOptionIndex cleanly without substring traps', () => {
    const legacyCard = {
      ...INITIAL_CARDS[0],
      correctOptionIndex: undefined,
      answer: 'Опричнина',
      options: ['Отмена опричнины', 'Опричнина', 'Земский собор', 'Смутное время'],
    };
    expect(isOptionCorrect(legacyCard, 'Опричнина')).toBe(true);
    expect(isOptionCorrect(legacyCard, 'Отмена опричнины')).toBe(false);
  });
});
