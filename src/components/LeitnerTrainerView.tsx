import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  Layers,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { ConfidenceRating, LearningCard } from '../types/models';
import { getCardUrgency } from '../engine/leitner';
import { HistoricalMapSVG } from './HistoricalMapSVG';

const CARD_TYPE_LABELS: Record<LearningCard['cardType'], string> = {
  qa: 'Вопрос — ответ',
  date_to_event: 'Дата — событие',
  event_to_date: 'Событие — дата',
  personality: 'Историческая личность',
  term: 'Термин и понятие',
  chronology: 'Хронология',
  cause_effect: 'Причина — следствие',
  matching: 'Соответствие',
  comparison: 'Сравнение',
  source_analysis: 'Исторический источник',
  personality_by_desc: 'Личность по описанию',
  map: 'Историческая карта',
  culture: 'Памятник культуры',
  ege_format: 'Формат ЕГЭ 2027',
};

export const LeitnerTrainerView: React.FC = () => {
  const {
    cards,
    topics,
    settings,
    activeSession,
    startDailySession,
    startCustomSession,
    submitCardAnswer,
    completeActiveSession,
  } = useAppStore();

  const [cardIndex, setCardIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [sequenceOrder, setSequenceOrder] = useState<string[]>([]);
  const [matchingSelection, setMatchingSelection] = useState<Record<number, string>>({});
  const [showAnswerPhase, setShowAnswerPhase] = useState(false);
  const [objectiveCorrect, setObjectiveCorrect] = useState<boolean>(false);
  const [userAnswerText, setUserAnswerText] = useState<string>('');
  const [cardStartTime, setCardStartTime] = useState<number>(Date.now());
  const [lastTransition, setLastTransition] = useState<{
    previousBox: number;
    newBox: number;
    intervalDays: number;
    cautiousHold: boolean;
  } | null>(null);

  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [sessionFinishedSummary, setSessionFinishedSummary] = useState<{
    total: number;
    correct: number;
    incorrect: number;
    returnedToBox1: number;
  } | null>(null);

  const sessionCards = activeSession?.orderedCards ?? [];
  const currentCard = sessionCards[cardIndex];
  const currentTopic = topics.find((t) => t.id === currentCard?.topicId);

  // Initialize interactive inputs when card changes
  useEffect(() => {
    if (!currentCard) return;
    setSelectedOption(null);
    setShowAnswerPhase(false);
    setLastTransition(null);
    setAiAnalysis(null);
    setAiError(null);
    setCardStartTime(Date.now());

    if (currentCard.cardType === 'chronology' && currentCard.sequenceItems) {
      // Deterministic shuffle-like reversal so user must actively order items
      const items = [...currentCard.sequenceItems];
      if (items.length >= 2) {
        const rotated = [...items.slice(1), items[0]].reverse();
        setSequenceOrder(rotated);
      } else {
        setSequenceOrder(items);
      }
    } else {
      setSequenceOrder([]);
    }

    setMatchingSelection({});
  }, [currentCard?.id]);

  const dueCount = useMemo(() => {
    const now = Date.now();
    return cards.filter((c) => {
      const u = getCardUrgency(c, settings.forgettingThresholdDays, now);
      return c.lastReview !== null && (u.isDue || c.box === 1);
    }).length;
  }, [cards, settings.forgettingThresholdDays]);

  const moveSeqItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sequenceOrder.length) return;
    const copy = [...sequenceOrder];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    setSequenceOrder(copy);
  };

  const handleCheckAnswer = () => {
    if (!currentCard) return;
    let isCorrect = false;
    let answerSummary = '';

    if (currentCard.cardType === 'chronology' && currentCard.sequenceItems) {
      isCorrect =
        sequenceOrder.length === currentCard.sequenceItems.length &&
        sequenceOrder.every((item, i) => item === currentCard.sequenceItems![i]);
      answerSummary = sequenceOrder.join(' → ');
    } else if (
      currentCard.cardType === 'matching' &&
      currentCard.matchingLeft &&
      currentCard.matchingRight
    ) {
      isCorrect = currentCard.matchingLeft.every(
        (_left, idx) => matchingSelection[idx] === currentCard.matchingRight![idx],
      );
      answerSummary = currentCard.matchingLeft
        .map((l, idx) => `${l}: ${matchingSelection[idx] ?? '—'}`)
        .join('; ');
    } else if (currentCard.options && currentCard.options.length > 0) {
      if (!selectedOption) return;
      answerSummary = selectedOption;
      // Match option accurately against answer text
      const normOpt = selectedOption.trim().toLowerCase();
      const normAns = currentCard.answer.trim().toLowerCase();
      isCorrect =
        normOpt === normAns ||
        normAns.includes(normOpt) ||
        normOpt.includes(normAns);
    } else {
      isCorrect = true;
      answerSummary = 'Самопроверка';
    }

    setObjectiveCorrect(isCorrect);
    setUserAnswerText(answerSummary);
    setShowAnswerPhase(true);
  };

  const handleConfidenceSubmit = async (confidence: ConfidenceRating) => {
    if (!currentCard) return;
    const elapsed = Math.max(500, Date.now() - cardStartTime);
    const res = await submitCardAnswer({
      cardId: currentCard.id,
      userAnswer: userAnswerText,
      isCorrect: objectiveCorrect,
      confidence,
      responseTimeMs: elapsed,
    });

    if (res) {
      setLastTransition({
        previousBox: res.previousBox,
        newBox: res.newBox,
        intervalDays: res.intervalDays,
        cautiousHold: res.cautiousHold,
      });
    }
  };

  const handleNextCard = async () => {
    if (cardIndex + 1 < sessionCards.length) {
      setCardIndex((prev) => prev + 1);
    } else {
      const sess = activeSession?.session;
      const summary = {
        total: sessionCards.length,
        correct: sess?.correctAnswers ?? 0,
        incorrect: sess?.incorrectAnswers ?? 0,
        returnedToBox1: sessionCards.filter((c) => c.box === 1 && c.incorrectCount > 0).length,
      };
      await completeActiveSession();
      setSessionFinishedSummary(summary);
      setCardIndex(0);
    }
  };

  const askAiMistakeAnalysis = async () => {
    if (!currentCard || !currentTopic) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicTitle: currentTopic.title,
          codifierCode: currentTopic.codifierCode,
          question: currentCard.question,
          userAnswer: userAnswerText || 'Затрудняюсь ответить',
          correctAnswer: currentCard.answer,
          mode: 'analyze_mistake',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? 'Не удалось получить разбор ИИ.');
      } else {
        setAiAnalysis(data.text);
      }
    } catch {
      setAiError('Нет связи с сервером ИИ. Разбор доступен по встроенным объяснениям ниже.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!activeSession || sessionCards.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
          <h1 className="font-editorial text-3xl font-bold text-slate-900">
            Тренажёр интервального повторения (метод Лейтнера)
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Пять коробок усвоения с настраиваемыми интервалами ({settings.boxIntervals[1]} /{' '}
            {settings.boxIntervals[2]} / {settings.boxIntervals[3]} / {settings.boxIntervals[4]} /{' '}
            {settings.boxIntervals[5]} дн.). Правильный ответ продвигает карточку дальше, ошибка
            возвращает её в 1-ю коробку, а отметка «Знаю, но сомневаюсь» применяет осторожное правило удержания.
          </p>

          {sessionFinishedSummary && (
            <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="text-sm font-semibold text-emerald-900">
                Учебная сессия завершена и сохранена!
              </div>
              <div className="mt-2 flex flex-wrap gap-6 text-xs font-mono text-emerald-900 tabular-nums">
                <span>Пройдено: {sessionFinishedSummary.total}</span>
                <span>Верно: {sessionFinishedSummary.correct}</span>
                <span>Ошибки: {sessionFinishedSummary.incorrect}</span>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setSessionFinishedSummary(null);
                setCardIndex(0);
                startDailySession();
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#172D6B] transition-colors min-h-[44px]"
            >
              <Play className="w-4 h-4 fill-current" />
              Сформировать занятие на сегодня ({settings.dailyDurationMinutes} мин)
            </button>

            <button
              type="button"
              onClick={() => {
                setSessionFinishedSummary(null);
                setCardIndex(0);
                startCustomSession(undefined, true);
              }}
              disabled={dueCount === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              Только карточки к повторению ({dueCount})
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Session Progress Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Сессия на {activeSession.session.targetDurationMinutes} мин</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Карточка {cardIndex + 1} из {sessionCards.length}
            </span>
            {activeSession.breakdown.backlogSmoothed > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-800">
                  Очередь сглажена (отложено {activeSession.breakdown.backlogSmoothed})
                </span>
              </>
            )}
          </div>
          <div className="h-1.5 w-64 max-w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#1E3A8A] transition-all"
              style={{ width: `${Math.round(((cardIndex + 1) / sessionCards.length) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
          <span className="text-emerald-700 font-semibold">
            Верно: {activeSession.session.correctAnswers}
          </span>
          <span className="text-red-700 font-semibold">
            Ошибки: {activeSession.session.incorrectAnswers}
          </span>
        </div>
      </div>

      {/* Main Card Surface */}
      {currentCard && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8 space-y-6">
          {/* Unboxed Metadata Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-800">
                {CARD_TYPE_LABELS[currentCard.cardType]}
              </span>
              {currentCard.egeTaskNumber && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#1E3A8A]">{currentCard.egeTaskNumber}</span>
                </>
              )}
              {currentTopic && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{currentTopic.title}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>Коробка {currentCard.box}/5</span>
              {currentCard.verificationStatus === 'needs_review' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-sans font-medium">
                    Материал требует проверки
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Optional Map or Source Excerpt */}
          {currentCard.mapId && <HistoricalMapSVG mapId={currentCard.mapId} />}

          {currentCard.sourceExcerpt && (
            <blockquote className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 text-sm italic text-slate-800 leading-relaxed">
              {currentCard.sourceExcerpt}
            </blockquote>
          )}

          {/* Question */}
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
            {currentCard.question}
          </h2>

          {/* Interactive Answer Zone */}
          {!showAnswerPhase && (
            <div className="space-y-4">
              {currentCard.cardType === 'chronology' && currentCard.sequenceItems && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">
                    Расставьте события сверху вниз от раннего к позднему:
                  </p>
                  {sequenceOrder.map((item, idx) => (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#FBFBF9] px-4 py-3"
                    >
                      <span className="text-sm text-slate-800">
                        <span className="font-mono text-xs text-slate-500 mr-2">{idx + 1}.</span>
                        {item}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveSeqItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Переместить вверх"
                          className="rounded border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSeqItem(idx, 1)}
                          disabled={idx === sequenceOrder.length - 1}
                          aria-label="Переместить вниз"
                          className="rounded border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {currentCard.cardType === 'matching' &&
                currentCard.matchingLeft &&
                currentCard.matchingRight && (
                  <div className="space-y-3">
                    {currentCard.matchingLeft.map((leftItem, idx) => (
                      <div
                        key={leftItem}
                        className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-3.5 space-y-2"
                      >
                        <div className="text-sm font-medium text-slate-900">{leftItem}</div>
                        <select
                          value={matchingSelection[idx] ?? ''}
                          onChange={(e) =>
                            setMatchingSelection((prev) => ({ ...prev, [idx]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                        >
                          <option value="">Выберите соответствие...</option>
                          {[...currentCard.matchingRight!].reverse().map((rightOpt) => (
                            <option key={rightOpt} value={rightOpt}>
                              {rightOpt}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}

              {currentCard.options && currentCard.options.length > 0 && (
                <div className="space-y-2.5">
                  {currentCard.options.map((opt) => {
                    const selected = selectedOption === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelectedOption(opt)}
                        className={`w-full text-left rounded-lg border px-4 py-3.5 text-sm transition-colors min-h-[48px] ${
                          selected
                            ? 'border-[#1E3A8A] bg-blue-50/70 text-slate-900 font-medium'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setObjectiveCorrect(false);
                    setUserAnswerText('Не знаю ответа');
                    setShowAnswerPhase(true);
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                >
                  Не знаю ответа — показать разбор
                </button>

                <button
                  type="button"
                  onClick={handleCheckAnswer}
                  disabled={
                    Boolean(currentCard.options?.length && !selectedOption) ||
                    Boolean(
                      currentCard.cardType === 'matching' &&
                        currentCard.matchingLeft &&
                        Object.keys(matchingSelection).length < currentCard.matchingLeft.length,
                    )
                  }
                  className="rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B] disabled:opacity-40 transition-colors min-h-[44px]"
                >
                  Проверить ответ
                </button>
              </div>
            </div>
          )}

          {/* Answer Feedback & 4-Level Confidence Assessment */}
          {showAnswerPhase && (
            <div className="space-y-5 pt-2">
              <div
                className={`rounded-lg border p-4 ${
                  objectiveCorrect
                    ? 'border-emerald-200 bg-emerald-50/60'
                    : 'border-red-200 bg-red-50/60'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {objectiveCorrect ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                      <span className="text-emerald-900">Ответ верный!</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-red-700" />
                      <span className="text-red-900">Допущена ошибка — изучите разбор</span>
                    </>
                  )}
                </div>
                <div className="mt-2 text-sm text-slate-900">
                  <span className="font-semibold">Эталонный ответ: </span>
                  {currentCard.answer}
                </div>
              </div>

              {/* Detailed Historical Explanation */}
              <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-2.5 text-sm text-slate-700 leading-relaxed">
                <div>
                  <span className="font-semibold text-slate-900">Исторический разбор: </span>
                  {currentCard.explanation}
                </div>
                {!objectiveCorrect && currentCard.errorReason && (
                  <div>
                    <span className="font-semibold text-red-800">Причина частой ошибки: </span>
                    {currentCard.errorReason}
                  </div>
                )}
                {currentCard.historicalContext && (
                  <div>
                    <span className="font-semibold text-slate-900">Контекст эпохи: </span>
                    {currentCard.historicalContext}
                  </div>
                )}
                {currentCard.mnemonicTip && (
                  <div>
                    <span className="font-semibold text-[#1E3A8A]">Как запомнить: </span>
                    {currentCard.mnemonicTip}
                  </div>
                )}
                {currentCard.relatedConnection && (
                  <div>
                    <span className="font-semibold text-slate-900">Связь с другими событиями: </span>
                    {currentCard.relatedConnection}
                  </div>
                )}
              </div>

              {/* AI Tutor mistake analysis button */}
              {!objectiveCorrect && (
                <div>
                  <button
                    type="button"
                    onClick={askAiMistakeAnalysis}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    <Bot className="w-4 h-4 text-[#1E3A8A]" />
                    {aiLoading ? 'Анализирую ошибку...' : 'Разобрать ошибку с ИИ-преподавателем'}
                  </button>
                  {aiError && <p className="mt-2 text-xs text-amber-800">{aiError}</p>}
                  {aiAnalysis && (
                    <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Пояснение ИИ · Материал требует проверки по учебнику
                      </div>
                      {aiAnalysis}
                    </div>
                  )}
                </div>
              )}

              {/* 4-level Confidence Assessment or Transition Result */}
              {!lastTransition ? (
                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-700">
                    Оцените уверенность ответа (влияет на перемещение в коробках Лейтнера):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      disabled={!objectiveCorrect}
                      onClick={() => handleConfidenceSubmit('confident')}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-40 transition-colors min-h-[44px]"
                    >
                      Знаю уверенно
                    </button>
                    <button
                      type="button"
                      disabled={!objectiveCorrect}
                      onClick={() => handleConfidenceSubmit('doubt')}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40 transition-colors min-h-[44px]"
                    >
                      Знаю, но сомневаюсь
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfidenceSubmit('mistake')}
                      className="rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-900 hover:bg-red-100 transition-colors min-h-[44px]"
                    >
                      Допустил ошибку
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfidenceSubmit('dont_know')}
                      className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 transition-colors min-h-[44px]"
                    >
                      Не знаю ответа
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-200">
                  <div className="text-xs text-slate-700">
                    <span className="font-mono font-semibold text-slate-900">
                      Коробка {lastTransition.previousBox} → Коробка {lastTransition.newBox}
                    </span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>
                      Следующее повторение через{' '}
                      <strong className="font-mono">{lastTransition.intervalDays} дн.</strong>
                    </span>
                    {lastTransition.cautiousHold && (
                      <span className="block text-amber-800 mt-0.5">
                        Осторожное правило: из-за сомнения карточка закреплена для более ранней проверки.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleNextCard}
                    className="rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B] transition-colors min-h-[44px] whitespace-nowrap"
                  >
                    {cardIndex + 1 < sessionCards.length ? 'Следующая карточка →' : 'Завершить сессию'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
