import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bot, CheckCircle2, Table2, XCircle } from 'lucide-react';
import { COMPARATIVE_TABLES, EGE_2027_STRUCTURE } from '../data/curriculum';
import { useAppStore } from '../store/useAppStore';
import { isOptionCorrect, isOptionTheCorrectOne } from '../engine/answerCheck';
import { HistoricalMapSVG } from './HistoricalMapSVG';
import { postAiJson } from '../utils/aiApi';

export const EgeView: React.FC = () => {
  const { cards, submitCardAnswer, startCustomSession } = useAppStore();
  const [filterMode, setFilterMode] = useState<'all' | 'part1' | 'part2' | 'maps' | 'sources' | 'culture'>('all');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const [showAll, setShowAll] = useState(false);
  const [orderRefreshTick, setOrderRefreshTick] = useState(0);

  // AI Comparative Table Generator
  const [subjectA, setSubjectA] = useState('Реформы Избранной рады (1550-е)');
  const [subjectB, setSubjectB] = useState('Опричнина Ивана IV (1565–1572)');
  const [aiTable, setAiTable] = useState<{
    title: string;
    rows: Array<{ criterion: string; leftValue: string; rightValue: string }>;
    commonSummary: string;
    differenceSummary: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const matchesFilter = (c: (typeof cards)[number], mode: typeof filterMode): boolean => {
    if (mode === 'maps') return c.cardType === 'map';
    if (mode === 'sources') return c.cardType === 'source_analysis';
    if (mode === 'culture') return c.cardType === 'culture';
    if (mode === 'part2') {
      return (
        c.cardType === 'ege_format' ||
        c.cardType === 'cause_effect' ||
        c.cardType === 'comparison' ||
        c.cardType === 'term'
      );
    }
    if (mode === 'part1') {
      return (
        c.cardType === 'date_to_event' ||
        c.cardType === 'event_to_date' ||
        c.cardType === 'chronology' ||
        c.cardType === 'matching' ||
        c.cardType === 'personality' ||
        c.cardType === 'personality_by_desc'
      );
    }
    return Boolean(c.egeTaskNumber);
  };

  // Snapshot card order per filter tab / manual refresh so answering a card does not jump it mid-review
  const orderedIds = useMemo(() => {
    const now = Date.now();
    return cards
      .filter((c) => matchesFilter(c, filterMode))
      .sort((a, b) => {
        const aUnseen = a.lastReview === null;
        const bUnseen = b.lastReview === null;
        if (aUnseen !== bUnseen) return aUnseen ? -1 : 1;
        const aDue = a.lastReview !== null && a.nextReview <= now;
        const bDue = b.lastReview !== null && b.nextReview <= now;
        if (aDue !== bDue) return aDue ? -1 : 1;
        return (a.lastReview ?? 0) - (b.lastReview ?? 0);
      })
      .map((c) => c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterMode, orderRefreshTick, cards.length]);

  const filteredCards = useMemo(() => {
    const byId = new Map(cards.map((c) => [c.id, c]));
    return orderedIds
      .map((id) => byId.get(id))
      .filter((c): c is (typeof cards)[number] => Boolean(c));
  }, [cards, orderedIds]);

  const handleCheckEgeCard = async (cardId: string) => {
    const card = cards.find((c) => c.id === cardId);
    if (!card || !card.options || card.options.length === 0) return;
    const chosen = answers[cardId] ?? '';
    if (!chosen) return;
    const isOk = isOptionCorrect(card, chosen);

    setChecked((prev) => ({ ...prev, [cardId]: true }));
    await submitCardAnswer({
      cardId: card.id,
      userAnswer: chosen,
      isCorrect: isOk,
      confidence: isOk ? 'confident' : 'mistake',
      responseTimeMs: 4500,
    });
  };

  const handleGenerateAiTable = async () => {
    if (!subjectA.trim() || !subjectB.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await postAiJson<{
        title: string;
        rows: Array<{ criterion: string; leftValue: string; rightValue: string }>;
        commonSummary: string;
        differenceSummary: string;
      }>('/api/ai/compare-table', { subjectA, subjectB });
      if (!result.ok || !result.data) {
        setAiError(result.error ?? 'Не удалось построить таблицу.');
      } else {
        setAiTable(result.data);
      }
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & 2027 Structure */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-slate-900">
            Тренажёр ЕГЭ 2027 по истории (Часть 1 и Часть 2)
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Структура заданий соответствует актуальной модели КИМ ФИПИ: хронология, карты, источники, памятники культуры, термины, причинно-следственные связи и сравнение исторических процессов.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">Часть 1 (краткий ответ, задания 1–12)</h2>
            <div className="divide-y divide-slate-200 text-xs">
              {EGE_2027_STRUCTURE.part1.map((item) => (
                <div key={item.num} className="py-2 flex items-center justify-between gap-3">
                  <span>
                    <strong className="font-mono text-[#1E3A8A]">№ {item.num}:</strong> {item.skill}
                  </span>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                    до {item.maxPoints} б.
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">Часть 2 (развёрнутый ответ, задания 13–21)</h2>
            <div className="divide-y divide-slate-200 text-xs">
              {EGE_2027_STRUCTURE.part2.map((item) => (
                <div key={item.num} className="py-2 flex items-center justify-between gap-3">
                  <span>
                    <strong className="font-mono text-[#1E3A8A]">№ {item.num}:</strong> {item.skill}
                  </span>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                    до {item.maxPoints} б.
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive EGE Task Bank */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Практикум по заданиям экзамена
          </h2>
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100">
            {([
              { id: 'all' as const, label: 'Все задания' },
              { id: 'part1' as const, label: 'Часть 1' },
              { id: 'part2' as const, label: 'Часть 2 (18–21)' },
              { id: 'maps' as const, label: 'Карты (9–12)' },
              { id: 'sources' as const, label: 'Источники' },
              { id: 'culture' as const, label: 'Культура (7)' },
            ]).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterMode(tab.id);
                  setShowAll(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white text-[#1E3A8A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Сначала показываются нерешённые и требующие повторения задания ({filteredCards.length} всего)
          </span>
          <button
            type="button"
            onClick={() => setOrderRefreshTick((t) => t + 1)}
            className="text-xs font-medium text-[#1E3A8A] hover:underline"
          >
            Обновить подборку (сначала нерешённые)
          </button>
        </div>

        <div className="space-y-5">
          {(showAll ? filteredCards : filteredCards.slice(0, 12)).map((card) => {
            const isChecked = checked[card.id];
            const chosen = answers[card.id] ?? '';
            const hasOptions = Boolean(card.options && card.options.length > 0);
            const isOk = hasOptions && chosen.length > 0 && isOptionCorrect(card, chosen);

            return (
              <div key={card.id} className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#1E3A8A]">
                    {card.egeTaskNumber ?? 'Задание ЕГЭ'}
                  </span>
                  <span>
                    {card.verificationStatus === 'fipi' ? 'Материалы ФИПИ' : 'Проверено'}
                  </span>
                </div>

                {card.mapId && <HistoricalMapSVG mapId={card.mapId} />}

                {card.sourceExcerpt && (
                  <blockquote className="rounded border border-slate-200 bg-white p-3 text-xs italic text-slate-800">
                    {card.sourceExcerpt}
                  </blockquote>
                )}

                <div className="text-sm font-semibold text-slate-900">{card.question}</div>

                {hasOptions ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {card.options!.map((opt, optIdx) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={isChecked}
                          onClick={() => setAnswers((prev) => ({ ...prev, [card.id]: opt }))}
                          className={`text-left rounded-lg border px-3.5 py-2.5 text-xs transition-colors ${
                            isChecked
                              ? isOptionTheCorrectOne(card, opt, optIdx)
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-950 font-medium'
                                : chosen === opt
                                  ? 'border-red-300 bg-red-50 text-red-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              : chosen === opt
                                ? 'border-[#1E3A8A] bg-blue-50 text-slate-900 font-medium'
                                : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>

                    {!isChecked ? (
                      <button
                        type="button"
                        disabled={!chosen}
                        onClick={() => handleCheckEgeCard(card.id)}
                        className="rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D6B] disabled:opacity-40 transition-colors"
                      >
                        Проверить ответ
                      </button>
                    ) : (
                      <div className="pt-2 border-t border-slate-200 space-y-1 text-xs">
                        <div className="flex items-center gap-1.5 font-semibold">
                          {isOk ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                              <span className="text-emerald-900">Верно!</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-4 h-4 text-red-700" />
                              <span className="text-red-900">Эталон: {card.answer}</span>
                            </>
                          )}
                        </div>
                        <p className="text-slate-700 leading-relaxed">{card.explanation}</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-slate-600">
                      Интерактивное задание (хронология / соответствие) — решается в тренажёре Лейтнера.
                    </div>
                    <button
                      type="button"
                      onClick={() => startCustomSession(card.topicId, false)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#1E3A8A] hover:bg-slate-50"
                    >
                      Открыть тему в тренажёре →
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {filteredCards.length > 12 && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              {showAll
                ? 'Свернуть до первых 12 заданий'
                : `Показать все задания (${filteredCards.length})`}
            </button>
          </div>
        )}
      </section>

      {/* Comparative Tables + AI Generator for Задание 20 */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div>
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Сравнительные таблицы для Задания 20 ЕГЭ
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Готовые академические таблицы и генератор сравнений через ИИ
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={subjectA}
              onChange={(e) => setSubjectA(e.target.value)}
              placeholder="Первый процесс / правитель"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <input
              type="text"
              value={subjectB}
              onChange={(e) => setSubjectB(e.target.value)}
              placeholder="Второй процесс / правитель"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={handleGenerateAiTable}
            disabled={aiLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D6B]"
          >
            <Bot className="w-4 h-4" />
            {aiLoading ? 'Составляю таблицу...' : 'Составить сравнительную таблицу (ИИ)'}
          </button>
          {aiError && <p className="text-xs text-amber-800">{aiError}</p>}

          {aiTable && (
            <div className="mt-3 space-y-2 rounded-lg border border-blue-200 bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5" />
                {aiTable.title} · Материал требует проверки
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="p-2.5">Критерий</th>
                      <th className="p-2.5">{subjectA}</th>
                      <th className="p-2.5">{subjectB}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {aiTable.rows?.map((r, i) => (
                      <tr key={i}>
                        <td className="p-2.5 font-medium">{r.criterion}</td>
                        <td className="p-2.5 text-slate-700">{r.leftValue}</td>
                        <td className="p-2.5 text-slate-700">{r.rightValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-700">
                <strong>Общее:</strong> {aiTable.commonSummary}
              </p>
              <p className="text-xs text-slate-700">
                <strong>Различие:</strong> {aiTable.differenceSummary}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-5">
          {COMPARATIVE_TABLES.map((tbl) => (
            <div key={tbl.id} className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Table2 className="w-4 h-4 text-[#1E3A8A]" />
                {tbl.title}
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="p-3 font-semibold text-slate-700">Критерий</th>
                      <th className="p-3 font-semibold text-slate-900">{tbl.leftHeader}</th>
                      <th className="p-3 font-semibold text-slate-900">{tbl.rightHeader}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {tbl.rows.map((r, idx) => (
                      <tr key={idx}>
                        <td className="p-3 font-medium text-slate-800">{r.criterion}</td>
                        <td className="p-3 text-slate-600">{r.leftValue}</td>
                        <td className="p-3 text-slate-600">{r.rightValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-600">{tbl.summary}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
