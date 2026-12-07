import type { LearningCard } from '../types/models';

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"']/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/g, '');
}

/**
 * Returns the canonical correct option index when the card uses multiple-choice options.
 */
export function resolveCorrectOptionIndex(card: LearningCard): number | null {
  if (!card.options || card.options.length === 0) {
    return null;
  }

  if (
    typeof card.correctOptionIndex === 'number' &&
    card.correctOptionIndex >= 0 &&
    card.correctOptionIndex < card.options.length
  ) {
    return card.correctOptionIndex;
  }

  const normAns = normalizeText(card.answer);
  const exactIdx = card.options.findIndex((opt) => normalizeText(opt) === normAns);
  if (exactIdx !== -1) {
    return exactIdx;
  }

  // Fallback for legacy / AI-generated cards without explicit index:
  // pick the unique option matching by containment only if unambiguous.
  const fuzzyMatches = card.options
    .map((opt, idx) => ({ opt: normalizeText(opt), idx }))
    .filter(({ opt }) => opt.length > 0 && (normAns.includes(opt) || opt.includes(normAns)));

  if (fuzzyMatches.length === 1) {
    return fuzzyMatches[0].idx;
  }

  return null;
}

export function isOptionCorrect(card: LearningCard, chosenOption: string): boolean {
  if (!chosenOption || !card.options || card.options.length === 0) {
    return false;
  }

  const correctIdx = resolveCorrectOptionIndex(card);
  if (correctIdx !== null) {
    return normalizeText(chosenOption) === normalizeText(card.options[correctIdx]);
  }

  const normOpt = normalizeText(chosenOption);
  const normAns = normalizeText(card.answer);
  return normOpt.length > 0 && (normOpt === normAns || normAns.includes(normOpt) || normOpt.includes(normAns));
}

export function isOptionTheCorrectOne(card: LearningCard, option: string, optionIndex: number): boolean {
  const correctIdx = resolveCorrectOptionIndex(card);
  if (correctIdx !== null) {
    return optionIndex === correctIdx;
  }
  const normOpt = normalizeText(option);
  const normAns = normalizeText(card.answer);
  return normOpt === normAns || (normOpt.length > 0 && normAns.includes(normOpt));
}

export function isChronologyCorrect(card: LearningCard, sequenceOrder: string[]): boolean {
  if (!card.sequenceItems || card.sequenceItems.length === 0) {
    return false;
  }
  if (sequenceOrder.length !== card.sequenceItems.length) {
    return false;
  }
  return sequenceOrder.every(
    (item, idx) => normalizeText(item) === normalizeText(card.sequenceItems![idx]),
  );
}

export function isMatchingCorrect(
  card: LearningCard,
  matchingSelection: Record<number, string>,
): boolean {
  if (!card.matchingLeft || !card.matchingRight) {
    return false;
  }
  if (card.matchingLeft.length !== card.matchingRight.length) {
    return false;
  }
  return card.matchingLeft.every(
    (_left, idx) =>
      normalizeText(matchingSelection[idx] ?? '') === normalizeText(card.matchingRight![idx]),
  );
}
