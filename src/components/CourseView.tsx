import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  ChevronRight,
  Layers,
  Table2,
  XCircle,
} from 'lucide-react';
import { COMPARATIVE_TABLES, HISTORICAL_MODULES } from '../data/curriculum';
import {
  isChronologyCorrect,
  isMatchingCorrect,
  isOptionCorrect,
  isOptionTheCorrectOne,
} from '../engine/answerCheck';
import { useAppStore } from '../store/useAppStore';
import { postAiJson } from '../utils/aiApi';

type LessonPart = 1 | 2 | 3 | 4 | 5;

export const CourseView: React.FC = () => {
  const {
    topics,
    cards,
    progressMap,
    selectedTopicId,
    selectTopic,
    markLessonPart,
    submitCardAnswer,
    addAiGeneratedCards,
    settings,
  } = useAppStore();

  const [activePart, setActivePart] = useState<LessonPart>(1);
  const [compAnswers, setCompAnswers] = useState<Record<string, number>>({});
  const [compSubmitted, setCompSubmitted] = useState(false);

  // Part 3 inline Leitner flashcards state
  const [part3Idx, setPart3Idx] = useState(0);
  const [part3Selected, setPart3Selected] = useState<string | null>(null);
  const [part3Sequence, setPart3Sequence] = useState<string[]>([]);
  const [part3Matching, setPart3Matching] = useState<Record<number, string>>({});
  const [part3Revealed, setPart3Revealed] = useState(false);
  const [part3WasCorrect, setPart3WasCorrect] = useState<boolean | null>(null);

  // Part 4 control test state (up to 10 questions)
  const [testAnswers, setTestAnswers] = useState<Record<string, string>>({});
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [testScore, setTestScore] = useState<number | null>(null);

  // AI Tutor panel inside Lesson
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const selectedTopic = topics.find((t) => t.id === selectedTopicId) ?? topics[0];
  const topicProgress = selectedTopic ? progressMap[selectedTopic.id] : undefined;

  const lessonCards = useMemo(
    () => cards.filter((c) => c.topicId === selectedTopic?.id),
    [cards, selectedTopic?.id],
  );

  // 10-question control test: lesson cards + rotated module/adjacent cards up to 10 (stable while taking test)
  const controlTestIds = useMemo(() => {
    if (!selectedTopic) return [];
    const ownWithOptions = lessonCards.filter((c) => c.options && c.options.length > 0);
    const topicOrderMap = new Map(topics.map((t) => [t.id, t.order]));
    const targetOrder = selectedTopic.order;

    const sortSupplement = (pool: typeof cards) => {
      const len = pool.length;
      if (len === 0) return pool;
      const offset = (targetOrder * 7) % len;
      const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
      return rotated.sort((a, b) => {
        const aUnseen = a.lastReview === null ? 0 : 1;
        const bUnseen = b.lastReview === null ? 0 : 1;
        if (aUnseen !== bUnseen) return aUnseen - bUnseen;
        const aDist = Math.abs((topicOrderMap.get(a.topicId) ?? targetOrder) - targetOrder);
        const bDist = Math.abs((topicOrderMap.get(b.topicId) ?? targetOrder) - targetOrder);
        return aDist - bDist;
      });
    };

    const moduleExtras = sortSupplement(
      cards.filter(
        (c) =>
          c.moduleId === selectedTopic.moduleId &&
          c.topicId !== selectedTopic.id &&
          c.options &&
          c.options.length > 0,
      ),
    );
    const otherExtras = sortSupplement(
      cards.filter(
        (c) => c.moduleId !== selectedTopic.moduleId && c.options && c.options.length > 0,
      ),
    );
    return [...ownWithOptions, ...moduleExtras, ...otherExtras].slice(0, 10).map((c) => c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTopic?.id, cards.length]);

  const controlTestQuestions = useMemo(() => {
    const byId = new Map(cards.map((c) => [c.id, c]));
    return controlTestIds
      .map((id) => byId.get(id))
      .filter((c): c is (typeof cards)[number] => Boolean(c));
  }, [cards, controlTestIds]);

  const relatedTables = useMemo(
    () => COMPARATIVE_TABLES.filter((tbl) => selectedTopic && tbl.topicIds.includes(selectedTopic.id)),
    [selectedTopic],
  );

  const handleSelectTopic = (id: string) => {
    selectTopic(id);
    setActivePart(1);
    setCompAnswers({});
    setCompSubmitted(false);
    setPart3Idx(0);
    setPart3Selected(null);
    setPart3Sequence([]);
    setPart3Matching({});
    setPart3Revealed(false);
    setPart3WasCorrect(null);
    setTestAnswers({});
    setTestSubmitted(false);
    setTestScore(null);
    setAiResponse(null);
    setAiError(null);
  };

  const handleAskAi = async (mode: 'explain_topic' | 'cause_effect' | 'mnemonic') => {
    if (!selectedTopic) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await postAiJson<{ text: string }>('/api/ai/explain', {
        topicTitle: selectedTopic.title,
        codifierCode: selectedTopic.codifierCode,
        mode,
      });
      if (!result.ok || !result.data) {
        setAiError(result.error ?? 'Ошибка обращения к ИИ-помощнику.');
      } else {
        setAiResponse(result.data.text);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateAiCards = async () => {
    if (!selectedTopic) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await postAiJson<{
        cards: Array<{
          question: string;
          answer: string;
          options: string[];
          correctOptionIndex?: number;
          explanation: string;
          cardType: string;
        }>;
      }>('/api/ai/generate-cards', {
        topicId: selectedTopic.id,
        topicTitle: selectedTopic.title,
        weakAreas: topicProgress?.weakAreas ?? [],
        count: 2,
      });
      if (!result.ok || !result.data) {
        setAiError(result.error ?? 'Не удалось сгенерировать дополнительные карточки.');
      } else if (Array.isArray(result.data.cards)) {
        await addAiGeneratedCards(selectedTopic.id, selectedTopic.moduleId, result.data.cards);
        setAiResponse('Добавлены 2 новые тренировочные карточки с пометкой «Материал требует проверки».');
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitControlTest = async () => {
    if (!selectedTopic || controlTestQuestions.length === 0) return;
    let correct = 0;
    for (const q of controlTestQuestions) {
      const chosen = testAnswers[q.id] ?? '';
      const isOk = chosen.length > 0 && isOptionCorrect(q, chosen);
      if (isOk) correct += 1;

      await submitCardAnswer({
        cardId: q.id,
        userAnswer: chosen || 'Нет ответа',
        isCorrect: isOk,
        confidence: isOk ? 'confident' : 'mistake',
        responseTimeMs: 4000,
      });
    }
    const pct = Math.round((correct / controlTestQuestions.length) * 100);
    setTestScore(pct);
    setTestSubmitted(true);
    await markLessonPart(selectedTopic.id, 'controlTest', pct);
  };

  const activePart3Card = lessonCards[part3Idx];

  useEffect(() => {
    if (!activePart3Card) return;
    setPart3Selected(null);
    setPart3Matching({});
    setPart3Revealed(false);
    setPart3WasCorrect(null);

    if (activePart3Card.cardType === 'chronology' && activePart3Card.sequenceItems) {
      const items = [...activePart3Card.sequenceItems];
      if (items.length >= 2) {
        let scrambled = [...items.slice(1), items[0]].reverse();
        if (scrambled.every((v, idx) => v === items[idx])) {
          scrambled = [...items.slice(1), items[0]];
        }
        setPart3Sequence(scrambled);
      } else {
        setPart3Sequence(items);
      }
    } else {
      setPart3Sequence([]);
    }
  }, [activePart3Card?.id]);

  if (!selectedTopic) return null;

  const movePart3SeqItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= part3Sequence.length) return;
    const copy = [...part3Sequence];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    setPart3Sequence(copy);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Sidebar: 11 Modules & Sequential Lessons */}
      <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-4 lg:sticky lg:top-20 max-h-[78vh] overflow-y-auto">
        <div>
          <h2 className="font-editorial text-xl font-bold text-slate-900">
            Программа курса (11 модулей)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Последовательное прохождение по кодификатору ФИПИ</p>
        </div>

        <div className="space-y-4">
          {HISTORICAL_MODULES.map((mod) => {
            const modTopics = topics.filter((t) => t.moduleId === mod.id);
            return (
              <div key={mod.id} className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800 px-2 pt-1">
                  {mod.title} <span className="font-mono font-normal text-slate-500">({mod.period})</span>
                </div>
                <div className="space-y-1">
                  {modTopics.map((t) => {
                    const p = progressMap[t.id];
                    const mastery = p?.masteryPercent ?? 0;
                    const active = t.id === selectedTopic.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTopic(t.id)}
                        className={`w-full text-left rounded-lg px-3 py-2.5 text-xs transition-colors flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-[#1E3A8A] text-white font-medium'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="line-clamp-2">{t.title}</span>
                        <span
                          className={`font-mono shrink-0 tabular-nums ${
                            active ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {mastery}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main 5-Part Lesson Stage */}
      <div className="lg:col-span-8 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          {/* Unboxed Metadata */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono">Код ФИПИ {selectedTopic.codifierCode}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedTopic.period}</span>
            <span aria-hidden="true">·</span>
            <span>
              {selectedTopic.verificationStatus === 'fipi'
                ? 'Материалы ФИПИ'
                : selectedTopic.verificationStatus === 'verified'
                  ? 'Проверено'
                  : 'Материал требует проверки'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#1E3A8A] tabular-nums">
              Усвоение темы: {topicProgress?.masteryPercent ?? 0}%
            </span>
          </div>

          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900">
            {selectedTopic.title}
          </h1>

          {/* 5-Part Lesson Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-100">
            {([
              { num: 1 as const, label: '1. Изучение' },
              { num: 2 as const, label: '2. Понимание' },
              { num: 3 as const, label: '3. Карточки' },
              { num: 4 as const, label: '4. Тест (10)' },
              { num: 5 as const, label: '5. Анализ' },
            ]).map((tab) => (
              <button
                key={tab.num}
                type="button"
                onClick={() => setActivePart(tab.num)}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activePart === tab.num
                    ? 'bg-white text-[#1E3A8A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* PART 1: Study Material */}
        {activePart === 1 && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Хронологические рамки и контекст</h3>
                <p className="mt-1 font-mono text-xs text-[#1E3A8A]">
                  {selectedTopic.content.chronologicalFrame}
                </p>
                <p className="mt-2">{selectedTopic.content.historicalContext}</p>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Ключевые события и ход процесса</h3>
                <ul className="list-disc list-inside space-y-1.5 mb-3">
                  {selectedTopic.content.mainEvents.map((ev, i) => (
                    <li key={i}>{ev}</li>
                  ))}
                </ul>
                <p>{selectedTopic.content.courseOfEvents}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">Причины и предпосылки</h4>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                    {selectedTopic.causes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">Итоги и последствия</h4>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                    {[...selectedTopic.content.outcomes, ...selectedTopic.consequences].map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Key Dates & Personalities & Terms */}
              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Даты для запоминания</h3>
                  <dl className="space-y-2 text-xs">
                    {selectedTopic.keyDates.map((d, i) => (
                      <div key={i} className="flex gap-2">
                        <dt className="font-mono font-semibold text-[#1E3A8A] shrink-0">{d.year}</dt>
                        <dd className="text-slate-700">{d.event}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Исторические личности</h3>
                  <dl className="space-y-2 text-xs">
                    {selectedTopic.personalities.map((p, i) => (
                      <div key={i}>
                        <dt className="font-semibold text-slate-900">
                          {p.name} <span className="font-normal text-slate-500">· {p.role}</span>
                        </dt>
                        <dd className="text-slate-600">{p.contribution}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Понятия и термины (Задание 19 ЕГЭ)</h3>
                <div className="space-y-2 text-xs">
                  {selectedTopic.concepts.map((c, i) => (
                    <div key={i} className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-3">
                      <span className="font-semibold text-slate-900">{c.term} — </span>
                      <span className="text-slate-700">{c.definition}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* EGE 2027 Tie-In */}
              <div className="pt-4 border-t border-slate-100 rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-[#1E3A8A]">
                  Навигатор ЕГЭ 2027 по данной теме
                </h3>
                <div className="text-xs text-slate-700">
                  <strong>Задания КИМ:</strong> {selectedTopic.egeGuidance.tasks.join(' · ')}
                </div>
                <div className="text-xs text-slate-700">
                  <strong>Типичные ловушки:</strong> {selectedTopic.egeGuidance.commonTraps.join('; ')}
                </div>
                <div className="text-xs text-slate-700">
                  <strong>Обязательные факты:</strong> {selectedTopic.egeGuidance.mustMemorizeFacts.join(' · ')}
                </div>
              </div>

              {/* Related Comparative Tables */}
              {relatedTables.map((tbl) => (
                <div key={tbl.id} className="pt-4 border-t border-slate-100 space-y-3">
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
                            <td className="p-3 font-medium text-slate-700">{r.criterion}</td>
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

            {/* AI Tutor Controls */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAskAi('explain_topic')}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Bot className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  {aiLoading ? 'Запрос к ИИ...' : 'Объяснить тему проще (ИИ)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleAskAi('cause_effect')}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Цепочки причин и следствий (ИИ)
                </button>
                <button
                  type="button"
                  onClick={() => handleAskAi('mnemonic')}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Мнемоника для дат (ИИ)
                </button>
              </div>
              {aiError && <p className="text-xs text-amber-800">{aiError}</p>}
              {aiResponse && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Ответ ИИ-помощника · Материал требует проверки
                  </div>
                  {aiResponse}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={async () => {
                  await markLessonPart(selectedTopic.id, 'study');
                  setActivePart(2);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B]"
              >
                Материал изучен — к проверке понимания
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* PART 2: Comprehension Check */}
        {activePart === 2 && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            <h2 className="font-editorial text-2xl font-bold text-slate-900">
              Часть 2. Проверка понимания процессов
            </h2>

            {selectedTopic.comprehensionQuestions.map((q, qIdx) => (
              <div key={q.id} className="space-y-3 pb-5 border-b border-slate-100 last:border-0">
                <div className="text-sm font-semibold text-slate-900">
                  {qIdx + 1}. {q.question}
                </div>
                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = compAnswers[q.id] === optIdx;
                    const isCorrectOpt = optIdx === q.correctIndex;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={compSubmitted}
                        onClick={() => setCompAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`w-full text-left rounded-lg border px-4 py-3 text-sm transition-colors ${
                          compSubmitted
                            ? isCorrectOpt
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium'
                              : selected
                                ? 'border-red-300 bg-red-50 text-red-950'
                                : 'border-slate-200 bg-white text-slate-600'
                            : selected
                              ? 'border-[#1E3A8A] bg-blue-50/70 text-slate-900 font-medium'
                              : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {compSubmitted && (
                  <p className="text-xs text-slate-700 bg-[#FBFBF9] border border-slate-200 rounded-lg p-3">
                    <strong>Пояснение:</strong> {q.explanation}
                  </p>
                )}
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {!compSubmitted ? (
                <button
                  type="button"
                  onClick={async () => {
                    setCompSubmitted(true);
                    await markLessonPart(selectedTopic.id, 'understanding');
                  }}
                  className="rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B]"
                >
                  Проверить понимание
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActivePart(3)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B]"
                >
                  Перейти к карточкам Лейтнера
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* PART 3: Topic Leitner Flashcards */}
        {activePart === 3 && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-2xl font-bold text-slate-900">
                  Часть 3. Карточки Лейтнера по уроку
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Всего карточек по теме: {lessonCards.length}
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateAiCards}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Bot className="w-3.5 h-3.5 text-[#1E3A8A]" />
                {aiLoading ? 'Генерация...' : 'Создать доп. карточки (ИИ)'}
              </button>
            </div>

            {aiError && <p className="text-xs text-amber-800">{aiError}</p>}

            {activePart3Card ? (
              <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-5 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono">
                    Карточка {part3Idx + 1} / {lessonCards.length} · Коробка {activePart3Card.box}/5
                  </span>
                  {activePart3Card.verificationStatus === 'needs_review' && (
                    <span className="text-amber-700 font-medium">Материал требует проверки</span>
                  )}
                </div>

                <div className="text-base font-semibold text-slate-900">
                  {activePart3Card.question}
                </div>

                {activePart3Card.cardType === 'chronology' &&
                  activePart3Card.sequenceItems &&
                  !part3Revealed && (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">
                        Расставьте события сверху вниз от раннего к позднему:
                      </p>
                      {part3Sequence.map((item, idx) => (
                        <div
                          key={item}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5"
                        >
                          <span className="text-sm text-slate-800">
                            <span className="font-mono text-xs text-slate-500 mr-2">{idx + 1}.</span>
                            {item}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => movePart3SeqItem(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Переместить вверх"
                              className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => movePart3SeqItem(idx, 1)}
                              disabled={idx === part3Sequence.length - 1}
                              aria-label="Переместить вниз"
                              className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                {activePart3Card.cardType === 'matching' &&
                  activePart3Card.matchingLeft &&
                  activePart3Card.matchingRight &&
                  !part3Revealed && (
                    <div className="space-y-2.5">
                      {activePart3Card.matchingLeft.map((leftItem, idx) => (
                        <div
                          key={leftItem}
                          className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5"
                        >
                          <div className="text-xs font-medium text-slate-900">{leftItem}</div>
                          <select
                            value={part3Matching[idx] ?? ''}
                            onChange={(e) =>
                              setPart3Matching((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                          >
                            <option value="">Выберите соответствие...</option>
                            {[...activePart3Card.matchingRight!].reverse().map((rightOpt) => (
                              <option key={rightOpt} value={rightOpt}>
                                {rightOpt}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                {activePart3Card.options && activePart3Card.options.length > 0 && !part3Revealed && (
                  <div className="space-y-2">
                    {activePart3Card.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPart3Selected(opt)}
                        className={`w-full text-left rounded-lg border px-4 py-2.5 text-sm ${
                          part3Selected === opt
                            ? 'border-[#1E3A8A] bg-blue-50 text-slate-900 font-medium'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                {!part3Revealed ? (
                  <button
                    type="button"
                    disabled={
                      Boolean(activePart3Card.options?.length && !part3Selected) ||
                      Boolean(
                        activePart3Card.cardType === 'matching' &&
                          activePart3Card.matchingLeft &&
                          Object.keys(part3Matching).length < activePart3Card.matchingLeft.length,
                      )
                    }
                    onClick={async () => {
                      let isOk = true;
                      let summary = 'Самопроверка';
                      if (
                        activePart3Card.cardType === 'chronology' &&
                        activePart3Card.sequenceItems
                      ) {
                        isOk = isChronologyCorrect(activePart3Card, part3Sequence);
                        summary = part3Sequence.join(' → ');
                      } else if (
                        activePart3Card.cardType === 'matching' &&
                        activePart3Card.matchingLeft &&
                        activePart3Card.matchingRight
                      ) {
                        isOk = isMatchingCorrect(activePart3Card, part3Matching);
                        summary = activePart3Card.matchingLeft
                          .map((l, idx) => `${l}: ${part3Matching[idx] ?? '—'}`)
                          .join('; ');
                      } else if (activePart3Card.options?.length) {
                        if (!part3Selected) return;
                        isOk = isOptionCorrect(activePart3Card, part3Selected);
                        summary = part3Selected;
                      }

                      await submitCardAnswer({
                        cardId: activePart3Card.id,
                        userAnswer: summary,
                        isCorrect: isOk,
                        confidence: isOk ? 'confident' : 'mistake',
                        responseTimeMs: 3000,
                      });
                      await markLessonPart(selectedTopic.id, 'flashcards');
                      setPart3WasCorrect(isOk);
                      setPart3Revealed(true);
                    }}
                    className="rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D6B] disabled:opacity-40"
                  >
                    Проверить и записать в Лейтнер
                  </button>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    {part3WasCorrect !== null && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {part3WasCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                            <span className="text-emerald-900">Ответ верный!</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-red-700" />
                            <span className="text-red-900">Допущена ошибка — изучите разбор</span>
                          </>
                        )}
                      </div>
                    )}
                    <div className="text-sm text-slate-900">
                      <strong>Эталонный ответ:</strong> {activePart3Card.answer}
                    </div>
                    <div className="text-xs text-slate-700 leading-relaxed">
                      {activePart3Card.explanation}
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPart3Revealed(false);
                          setPart3Selected(null);
                          setPart3WasCorrect(null);
                          setPart3Idx((prev) => (prev + 1) % lessonCards.length);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        {part3Idx + 1 >= lessonCards.length
                          ? 'Пройти карточки урока заново'
                          : 'Следующая карточка урока'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePart(4)}
                        className="rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D6B]"
                      >
                        Перейти к контрольному тесту (10 вопросов) →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* PART 4: 10-Question Control Test */}
        {activePart === 4 && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-slate-900">
                Часть 4. Контрольный тест ({controlTestQuestions.length} вопросов)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Включает задания по текущей теме и проверочные вопросы модуля
              </p>
            </div>

            <div className="space-y-6">
              {controlTestQuestions.map((q, idx) => {
                const chosen = testAnswers[q.id] ?? '';
                const isOk = chosen.length > 0 && isOptionCorrect(q, chosen);

                return (
                  <div key={q.id} className="space-y-2.5 pb-5 border-b border-slate-100 last:border-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">Вопрос {idx + 1}</span>
                      {q.egeTaskNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{q.egeTaskNumber}</span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{q.question}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options?.map((opt, optIdx) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={testSubmitted}
                          onClick={() => setTestAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`text-left rounded-lg border px-3.5 py-2.5 text-xs transition-colors ${
                            testSubmitted
                              ? isOptionTheCorrectOne(q, opt, optIdx)
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-950 font-medium'
                                : chosen === opt
                                  ? 'border-red-300 bg-red-50 text-red-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              : chosen === opt
                                ? 'border-[#1E3A8A] bg-blue-50 text-slate-900 font-medium'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {testSubmitted && (
                      <div className="flex items-start gap-2 text-xs text-slate-700 pt-1">
                        {isOk ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                        )}
                        <span>{q.explanation}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!testSubmitted ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  Выбрано ответов: {controlTestQuestions.filter((q) => Boolean(testAnswers[q.id])).length} из{' '}
                  {controlTestQuestions.length}
                </span>
                <button
                  type="button"
                  disabled={controlTestQuestions.some((q) => !testAnswers[q.id])}
                  onClick={handleSubmitControlTest}
                  className="rounded-lg bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#172D6B] disabled:opacity-40"
                >
                  Завершить контрольный тест
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
                <div className="text-sm font-semibold text-slate-900">
                  Результат теста: <span className="font-mono text-[#1E3A8A]">{testScore}%</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePart(5)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B]"
                >
                  Перейти к анализу результата
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* PART 5: Lesson Result Analysis */}
        {activePart === 5 && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="font-editorial text-2xl font-bold text-slate-900">
              Часть 5. Анализ усвоения урока
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
                <div className="text-xs text-slate-500">Общее усвоение темы</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {topicProgress?.masteryPercent ?? 0}%
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  Устойчиво: {topicProgress?.stablePercent ?? 0}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
                <div className="text-xs text-slate-500">Лучший контрольный тест</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {topicProgress?.controlTestBestScore !== null &&
                  topicProgress?.controlTestBestScore !== undefined
                    ? `${topicProgress.controlTestBestScore}%`
                    : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
                <div className="text-xs text-slate-500">Возвращено в 1-ю коробку</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                  {lessonCards.filter((c) => c.box === 1 && c.incorrectCount > 0).length}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  Повтор через {settings.boxIntervals[1]} дн.
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Статус карточек урока в системе Лейтнера
              </h3>
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {lessonCards.map((c) => (
                  <div key={c.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{c.question}</div>
                      <div className="text-slate-500 mt-0.5">
                        Верно: {c.correctCount} · Ошибок: {c.incorrectCount}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono">
                      <Layers className="w-3.5 h-3.5 text-slate-400" />
                      <span
                        className={`font-semibold ${
                          c.box === 1 && c.incorrectCount > 0
                            ? 'text-red-700'
                            : c.box >= 4
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                        }`}
                      >
                        Коробка {c.box}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
