import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Play,
  Search,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import { WAR_CAMPAIGNS } from '../data/curriculum';
import { useAppStore } from '../store/useAppStore';
import { isOptionCorrect, isOptionTheCorrectOne } from '../engine/answerCheck';
import { HistoricalMapSVG } from './HistoricalMapSVG';
import type { WarCampaign } from '../types/models';

type EraFilter = 'all' | WarCampaign['era'];
type WarWorkspaceTab = 'atlas' | 'quiz';
type QuizSubFilter = 'all' | 'maps' | 'commanders' | 'dates';

const ERA_LABELS: Record<EraFilter, string> = {
  all: 'Все эпохи',
  early: 'Русь и XVI–XVII вв.',
  empire: 'Российская империя',
  modern: 'XX век (ПМВ, ВОВ)',
};

const MILITARY_CARD_ID_PREFIXES = ['c_we_', 'c_wm_'];
const MILITARY_KEYWORDS_RE =
  /войн|сражен|битв|мирн|перемири|договор|крепост|флот|фронт|операци|полковод|осад|штурм|переправ|река|озер|дуга|манёвр|поход|плацдарм|оборон/i;

export const WarsView: React.FC = () => {
  const { cards, startCampaignSession, submitCardAnswer } = useAppStore();

  const [workspaceTab, setWorkspaceTab] = useState<WarWorkspaceTab>('atlas');
  const [eraFilter, setEraFilter] = useState<EraFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarId, setSelectedWarId] = useState<string>(WAR_CAMPAIGNS[0]?.id ?? '');

  // Quiz state
  const [quizFilter, setQuizFilter] = useState<QuizSubFilter>('all');
  const [quizEra, setQuizEra] = useState<EraFilter>('all');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [showAllQuiz, setShowAllQuiz] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const filteredWars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WAR_CAMPAIGNS.filter((w) => {
      if (eraFilter !== 'all' && w.era !== eraFilter) return false;
      if (!q) return true;
      const haystack = [
        w.title,
        w.years,
        w.opponents,
        w.treatyOrResult,
        ...w.commanders.map((c) => `${c.name} ${c.role}`),
        ...w.geographyPoints.map((g) => `${g.place} ${g.significance}`),
        ...w.keyBattles.map((b) => `${b.year} ${b.title} ${b.outcome}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [eraFilter, searchQuery]);

  const selectedWar = useMemo(
    () => filteredWars.find((w) => w.id === selectedWarId) ?? filteredWars[0] ?? WAR_CAMPAIGNS[0],
    [filteredWars, selectedWarId],
  );

  // Military cards across the whole base
  const allMilitaryCards = useMemo(() => {
    return cards.filter((c) => {
      if (!c.options || c.options.length === 0) return false;
      if (MILITARY_CARD_ID_PREFIXES.some((prefix) => c.id.startsWith(prefix))) return true;
      if (c.cardType === 'map') return true;
      return MILITARY_KEYWORDS_RE.test(`${c.question} ${c.explanation}`);
    });
  }, [cards]);

  const warTopicsByEra = useMemo(() => {
    const map: Record<WarCampaign['era'], Set<string>> = {
      early: new Set(),
      empire: new Set(),
      modern: new Set(),
    };
    for (const w of WAR_CAMPAIGNS) {
      for (const tid of w.topicIds) map[w.era].add(tid);
    }
    return map;
  }, []);

  const orderedQuizIds = useMemo(() => {
    const now = Date.now();
    return allMilitaryCards
      .filter((c) => {
        if (quizEra !== 'all' && !warTopicsByEra[quizEra].has(c.topicId)) return false;
        if (quizFilter === 'maps') {
          return c.cardType === 'map' || Boolean(c.mapId) || /карт|река|озер|крепост|город|пролив|перевал|дуга/i.test(c.question);
        }
        if (quizFilter === 'commanders') {
          return (
            c.cardType === 'personality' ||
            c.cardType === 'personality_by_desc' ||
            /полковод|адмирал|команду|генерал|воевод|кто|руководил/i.test(c.question)
          );
        }
        if (quizFilter === 'dates') {
          return (
            c.cardType === 'date_to_event' ||
            c.cardType === 'event_to_date' ||
            /мир|перемири|договор|году|дат|подписан/i.test(c.question)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aUnseen = a.lastReview === null;
        const bUnseen = b.lastReview === null;
        if (aUnseen !== bUnseen) return aUnseen ? -1 : 1;
        const aDue = a.lastReview !== null && a.nextReview <= now;
        const bDue = b.lastReview !== null && b.nextReview <= now;
        if (aDue !== bDue) return aDue ? -1 : 1;
        return b.difficulty - a.difficulty || (a.lastReview ?? 0) - (b.lastReview ?? 0);
      })
      .map((c) => c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMilitaryCards, quizFilter, quizEra, refreshTick, warTopicsByEra]);

  const quizCards = useMemo(() => {
    const byId = new Map(cards.map((c) => [c.id, c]));
    return orderedQuizIds
      .map((id) => byId.get(id))
      .filter((c): c is (typeof cards)[number] => Boolean(c));
  }, [cards, orderedQuizIds]);

  const selectedWarCardsCount = useMemo(() => {
    if (!selectedWar) return 0;
    const set = new Set(selectedWar.topicIds);
    return cards.filter((c) => set.has(c.topicId)).length;
  }, [cards, selectedWar]);

  const masteredMilitaryCount = useMemo(
    () => allMilitaryCards.filter((c) => c.box >= 4).length,
    [allMilitaryCards],
  );

  const handleCheckAnswer = async (cardId: string) => {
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
      responseTimeMs: 5000,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-editorial text-3xl font-bold text-slate-900">
              Войны России, полководцы и военная география
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl">
              Системный справочник и тренажёр по ключевым войнам России для заданий ЕГЭ 1, 3, 5, 8 и 9–12:
              театры военных действий, реки, крепости, схемы сражений, командующие и условия мирных договоров.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 shrink-0 self-start">
            <button
              type="button"
              onClick={() => setWorkspaceTab('atlas')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                workspaceTab === 'atlas'
                  ? 'bg-white text-[#1E3A8A] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Атлас и досье войн
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('quiz')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                workspaceTab === 'quiz'
                  ? 'bg-white text-[#1E3A8A] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Военный практикум ({allMilitaryCards.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-2 border-t border-slate-200 text-xs text-slate-600 tabular-nums">
          <span>
            Кампаний в атласе: <strong className="text-slate-900">{WAR_CAMPAIGNS.length}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Военных вопросов и карт: <strong className="text-slate-900">{allMilitaryCards.length}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Освоено на уровне 4–5 коробки: <strong className="text-slate-900">{masteredMilitaryCount}</strong>
          </span>
        </div>
      </section>

      {workspaceTab === 'atlas' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Selector Rail */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск: река, крепость, полководец..."
                className="w-full rounded-lg border border-slate-300 bg-[#FBFBF9] pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
              {(['all', 'early', 'empire', 'modern'] as const).map((era) => (
                <button
                  key={era}
                  type="button"
                  onClick={() => setEraFilter(era)}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors text-center ${
                    eraFilter === era
                      ? 'bg-white text-[#1E3A8A] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ERA_LABELS[era]}
                </button>
              ))}
            </div>

            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {filteredWars.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  По вашему запросу кампании не найдены.
                </p>
              ) : (
                filteredWars.map((war) => {
                  const isActive = selectedWar?.id === war.id;
                  return (
                    <button
                      key={war.id}
                      type="button"
                      onClick={() => setSelectedWarId(war.id)}
                      className={`w-full text-left py-3 px-2.5 transition-colors ${
                        isActive
                          ? 'bg-blue-50/70 text-[#1E3A8A]'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {war.years}
                        {war.mapId ? ' · с картой' : ''}
                      </div>
                      <div className={`text-sm mt-0.5 leading-snug ${isActive ? 'font-semibold' : 'font-medium'}`}>
                        {war.title}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Dossier */}
          {selectedWar && (
            <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="space-y-1.5">
                  <div className="text-xs font-mono text-[#1E3A8A] tabular-nums">
                    {ERA_LABELS[selectedWar.era]} · {selectedWar.years}
                  </div>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900">
                    {selectedWar.title}
                  </h2>
                  <p className="text-xs text-slate-600">
                    <strong className="text-slate-800">Противники:</strong> {selectedWar.opponents}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => startCampaignSession(selectedWar.topicIds)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#172D6B] transition-colors shrink-0 self-start"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Тренировать вопросы ({selectedWarCardsCount})
                </button>
              </div>

              <p className="text-sm text-slate-800 leading-relaxed">{selectedWar.summary}</p>

              {selectedWar.mapId && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Compass className="w-4 h-4 text-[#1E3A8A]" />
                    Интерактивная схема театра военных действий
                  </div>
                  <HistoricalMapSVG mapId={selectedWar.mapId} />
                </div>
              )}

              {/* Military Geography */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Compass className="w-4 h-4 text-[#1E3A8A]" />
                  Военная география: реки, крепости и рубежи
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="p-3 font-semibold text-slate-700 w-1/4">Объект</th>
                        <th className="p-3 font-semibold text-slate-700 w-1/5">Тип</th>
                        <th className="p-3 font-semibold text-slate-700">Значение на карте ЕГЭ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedWar.geographyPoints.map((geo, idx) => (
                        <tr key={idx}>
                          <td className="p-3 font-semibold text-slate-900 align-top">{geo.place}</td>
                          <td className="p-3 text-slate-500 align-top">{geo.type}</td>
                          <td className="p-3 text-slate-700 leading-relaxed">{geo.significance}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Commanders */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Users className="w-4 h-4 text-[#1E3A8A]" />
                  Полководцы, флотоводцы и дипломаты
                </div>
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-[#FBFBF9]">
                  {selectedWar.commanders.map((cmd, idx) => (
                    <div key={idx} className="p-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs">
                      <div className="font-semibold text-slate-900">
                        {cmd.name}{' '}
                        <span className="font-normal text-slate-500">
                          ({cmd.side === 'russia' ? 'Россия / СССР' : 'Противник'})
                        </span>
                      </div>
                      <div className="text-slate-700 sm:text-right max-w-md">{cmd.role}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Battles */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Shield className="w-4 h-4 text-[#1E3A8A]" />
                  Ключевые сражения и этапы
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {selectedWar.keyBattles.map((b, idx) => (
                    <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-baseline gap-2">
                      <span className="font-mono font-semibold text-[#1E3A8A] shrink-0 sm:w-36 tabular-nums">
                        {b.year}
                      </span>
                      <div>
                        <div className="font-semibold text-slate-900">{b.title}</div>
                        <div className="text-slate-600 mt-0.5">{b.outcome}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Treaty & EGE Focus */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-xs">
                <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-1">
                  <div className="font-semibold text-slate-900">Итоги и мирный договор</div>
                  <p className="text-slate-700 leading-relaxed">{selectedWar.treatyOrResult}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-1">
                  <div className="font-semibold text-[#1E3A8A]">Ловушки и акценты ЕГЭ 2027</div>
                  <p className="text-slate-700 leading-relaxed">{selectedWar.egeFocus}</p>
                </div>
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Military Blitz Practice Quiz */
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-slate-900">
                Практикум: военная география, карты, полководцы и даты войн
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Все ответы сразу учитываются в системе интервального повторения Лейтнера.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100">
                {([
                  { id: 'all' as const, label: 'Все военные' },
                  { id: 'maps' as const, label: 'География и карты' },
                  { id: 'commanders' as const, label: 'Полководцы' },
                  { id: 'dates' as const, label: 'Даты и договоры' },
                ]).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setQuizFilter(t.id);
                      setShowAllQuiz(false);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      quizFilter === t.id
                        ? 'bg-white text-[#1E3A8A] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <select
                value={quizEra}
                onChange={(e) => {
                  setQuizEra(e.target.value as EraFilter);
                  setShowAllQuiz(false);
                }}
                aria-label="Фильтр по эпохе"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
              >
                <option value="all">Все эпохи</option>
                <option value="early">Русь и XVI–XVII вв.</option>
                <option value="empire">Российская империя</option>
                <option value="modern">XX век (ПМВ, ВОВ)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Показаны сначала нерешённые и сложные вопросы ({quizCards.length} всего)
            </span>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              Перемешать и поднять нерешённые
            </button>
          </div>

          <div className="space-y-5">
            {(showAllQuiz ? quizCards : quizCards.slice(0, 12)).map((card) => {
              const isChecked = checked[card.id];
              const chosen = answers[card.id] ?? '';
              const isOk = chosen.length > 0 && isOptionCorrect(card, chosen);

              return (
                <div key={card.id} className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#1E3A8A]">
                      {card.egeTaskNumber ?? 'Военная история'}
                    </span>
                    <span className="tabular-nums">
                      Сложность: {card.difficulty}/3
                    </span>
                  </div>

                  {card.mapId && <HistoricalMapSVG mapId={card.mapId} />}

                  {card.sourceExcerpt && (
                    <blockquote className="rounded border border-slate-200 bg-white p-3 text-xs italic text-slate-800">
                      {card.sourceExcerpt}
                    </blockquote>
                  )}

                  <div className="text-sm font-semibold text-slate-900">{card.question}</div>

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
                      onClick={() => handleCheckAnswer(card.id)}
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
                </div>
              );
            })}
          </div>

          {quizCards.length > 12 && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllQuiz((prev) => !prev)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {showAllQuiz
                  ? 'Свернуть до первых 12 вопросов'
                  : `Показать все вопросы (${quizCards.length})`}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
