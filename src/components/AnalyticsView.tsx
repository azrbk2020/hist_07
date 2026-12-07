import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { HISTORICAL_MODULES } from '../data/curriculum';
import { buildAdaptiveDiagnosis, WEAK_AREA_LABELS } from '../engine/adaptive';
import { useAppStore } from '../store/useAppStore';
import type { WeakAreaCategory } from '../types/models';

export const AnalyticsView: React.FC = () => {
  const { topics, cards, attempts, progressMap, selectTopic, setView } = useAppStore();

  const diagnosis = useMemo(
    () => buildAdaptiveDiagnosis({ topics, progressMap, attempts }),
    [topics, progressMap, attempts],
  );

  const moduleStats = useMemo(() => {
    return HISTORICAL_MODULES.map((mod) => {
      const modTopics = topics.filter((t) => t.moduleId === mod.id);
      const avgMastery =
        modTopics.length > 0
          ? Math.round(
              modTopics.reduce((sum, t) => sum + (progressMap[t.id]?.masteryPercent ?? 0), 0) /
                modTopics.length,
            )
          : 0;
      const modCards = cards.filter((c) => c.moduleId === mod.id);
      return {
        module: mod,
        mastery: avgMastery,
        topicCount: modTopics.length,
        cardCount: modCards.length,
      };
    });
  }, [topics, cards, progressMap]);

  const dailyDynamics = useMemo(() => {
    const byDate: Record<string, { date: string; correct: number; incorrect: number }> = {};
    for (const att of attempts) {
      const dateStr = new Date(att.timestamp).toISOString().slice(0, 10);
      if (!byDate[dateStr]) {
        byDate[dateStr] = { date: dateStr, correct: 0, incorrect: 0 };
      }
      if (att.isCorrect) byDate[dateStr].correct += 1;
      else byDate[dateStr].incorrect += 1;
    }
    return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  }, [attempts]);

  const boxDistribution = useMemo(() => {
    const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const c of cards) counts[c.box] += 1;
    return counts;
  }, [cards]);

  const overallMastery = useMemo(() => {
    const list = Object.values(progressMap);
    if (list.length === 0) return 0;
    return Math.round(list.reduce((s, p) => s + p.masteryPercent, 0) / list.length);
  }, [progressMap]);

  const categoriesOrder: WeakAreaCategory[] = [
    'dates',
    'personalities',
    'concepts',
    'causes',
    'culture_maps',
    'ege',
  ];

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-bold text-slate-900">
              Аналитика прогресса и тепловая карта знаний
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Учитывает устойчивость знаний, возвраты в 1-ю коробку и риск забывания материала.
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Общий индекс освоения</div>
            <div className="font-mono text-3xl font-bold text-[#1E3A8A] tabular-nums">
              {overallMastery}%
            </div>
          </div>
        </div>
      </div>

      {/* Skill Category Accuracy Breakdown */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-editorial text-2xl font-bold text-slate-900 mb-4">
          Усвоение по типам исторических знаний
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categoriesOrder.map((cat) => {
            const st = diagnosis.categoryAccuracy[cat];
            return (
              <div key={cat} className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">{WEAK_AREA_LABELS[cat]}</span>
                  <span className="font-mono tabular-nums">{st.total} отв.</span>
                </div>
                <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {st.total > 0 ? `${st.accuracy}%` : '—'}
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full ${
                      st.total === 0
                        ? 'bg-slate-300'
                        : st.accuracy >= 75
                          ? 'bg-emerald-700'
                          : st.accuracy >= 50
                            ? 'bg-amber-600'
                            : 'bg-red-700'
                    }`}
                    style={{ width: `${st.accuracy}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Knowledge Heatmap across all 25 topics */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl font-bold text-slate-900">
              Тепловая карта знаний по всем темам курса
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Нажмите на любую тему для перехода к её изучению или повторению
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-red-100 border border-red-300" />
              Требует внимания
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-slate-100 border border-slate-300" />
              В процессе
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-emerald-100 border border-emerald-300" />
              Усвоено (≥ 75%)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {topics.map((topic) => {
            const p = progressMap[topic.id];
            const m = p?.masteryPercent ?? 0;
            const hasErrors = (p?.systematicErrorCount ?? 0) > 0 || (p?.totalAttempts ?? 0) > 0 && m < 40;
            const isMastered = m >= 75 && (p?.systematicErrorCount ?? 0) === 0;

            let toneClass = 'border-slate-200 bg-slate-50 text-slate-900';
            let statusLabel = 'В процессе';
            if (hasErrors) {
              toneClass = 'border-red-300 bg-red-50/80 text-red-950';
              statusLabel = 'Требует внимания';
            } else if (isMastered) {
              toneClass = 'border-emerald-300 bg-emerald-50/80 text-emerald-950';
              statusLabel = 'Усвоено';
            } else if ((p?.totalAttempts ?? 0) === 0) {
              statusLabel = 'Не начата';
            }

            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  selectTopic(topic.id);
                  setView('course');
                }}
                className={`text-left rounded-lg border p-3.5 transition-colors hover:brightness-95 ${toneClass}`}
              >
                <div className="flex items-center justify-between text-[11px] opacity-80">
                  <span className="font-mono">ФИПИ {topic.codifierCode}</span>
                  <span className="font-medium">{statusLabel}</span>
                </div>
                <div className="mt-1 text-xs font-semibold line-clamp-2">{topic.title}</div>
                <div className="mt-2 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span>{m}%</span>
                  {(p?.staleCardCount ?? 0) > 0 && (
                    <span className="text-[11px] font-sans text-amber-800">
                      Давно не повторялась
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Progress by 11 Historical Periods + Answer Dynamics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-editorial text-2xl font-bold text-slate-900 mb-4">
            Прогресс по историческим периодам
          </h2>
          <div className="space-y-3">
            {moduleStats.map(({ module, mastery, cardCount }) => (
              <div key={module.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 truncate pr-4">
                    {module.title}
                  </span>
                  <span className="font-mono text-slate-700 shrink-0 tabular-nums">
                    {mastery}% · {cardCount} карт.
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#1E3A8A]"
                    style={{ width: `${mastery}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Динамика ответов и коробки
          </h2>

          {dailyDynamics.length === 0 ? (
            <p className="text-sm text-slate-600">
              После первых ответов здесь появится посуточная динамика правильных ответов и ошибок.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dailyDynamics.map((day) => {
                const total = day.correct + day.incorrect;
                const okPct = total > 0 ? Math.round((day.correct / total) * 100) : 0;
                return (
                  <div key={day.date} className="space-y-1 text-xs">
                    <div className="flex justify-between font-mono tabular-nums text-slate-600">
                      <span>{day.date}</span>
                      <span>
                        +{day.correct} / -{day.incorrect} ({okPct}%)
                      </span>
                    </div>
                    <div className="flex h-2 w-full rounded-full overflow-hidden bg-red-200">
                      <div className="bg-emerald-700" style={{ width: `${okPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Распределение по коробкам Лейтнера
            </div>
            <div className="grid grid-cols-5 gap-2 text-center font-mono text-xs tabular-nums">
              {([1, 2, 3, 4, 5] as const).map((b) => (
                <div key={b} className="rounded-lg border border-slate-200 bg-[#FBFBF9] py-2">
                  <div className="text-[10px] text-slate-500">К{b}</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{boxDistribution[b]}</div>
                </div>
              ))}
            </div>
          </div>

          {diagnosis.weakTopics.length > 0 && (
            <button
              type="button"
              onClick={() => {
                selectTopic(diagnosis.weakTopics[0].topic.id);
                setView('course');
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Перейти к самой сложной теме
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </section>
      </div>
    </div>
  );
};
