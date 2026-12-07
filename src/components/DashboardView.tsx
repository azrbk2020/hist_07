import React, { useMemo } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock, Flame, Layers, Play, Settings, XCircle } from 'lucide-react';
import { HISTORICAL_MODULES } from '../data/curriculum';
import { buildAdaptiveDiagnosis } from '../engine/adaptive';
import { getCardUrgency } from '../engine/leitner';
import { useAppStore } from '../store/useAppStore';
import { PWAInstallButton } from './PWAInstallButton';

const DURATION_OPTIONS: Array<10 | 20 | 30 | 45 | 60> = [10, 20, 30, 45, 60];

export const DashboardView: React.FC = () => {
  const {
    topics,
    cards,
    attempts,
    progressMap,
    settings,
    startDailySession,
    selectTopic,
    setView,
    updateSettings,
  } = useAppStore();

  const stats = useMemo(() => {
    const now = Date.now();
    const boxCounts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let dueToday = 0;

    for (const c of cards) {
      boxCounts[c.box] += 1;
      const u = getCardUrgency(c, settings.forgettingThresholdDays, now);
      if (c.lastReview !== null && (u.isDue || c.box === 1)) {
        dueToday += 1;
      }
    }

    const totalCorrect = attempts.filter((a) => a.isCorrect).length;
    const totalIncorrect = attempts.filter((a) => !a.isCorrect).length;

    const progressList = Object.values(progressMap);
    const completedTopicsCount = progressList.filter(
      (p) => p.lessonPartCompleted.study && p.masteryPercent >= 50,
    ).length;
    const courseProgressPercent =
      topics.length > 0 ? Math.round((completedTopicsCount / topics.length) * 100) : 0;

    const overallMasteryPercent =
      progressList.length > 0
        ? Math.round(progressList.reduce((sum, p) => sum + p.masteryPercent, 0) / progressList.length)
        : 0;

    return {
      boxCounts,
      dueToday,
      totalCorrect,
      totalIncorrect,
      completedTopicsCount,
      courseProgressPercent,
      overallMasteryPercent,
    };
  }, [cards, attempts, progressMap, topics.length, settings.forgettingThresholdDays]);

  const diagnosis = useMemo(
    () => buildAdaptiveDiagnosis({ topics, progressMap, attempts }),
    [topics, progressMap, attempts],
  );

  const activeModule =
    HISTORICAL_MODULES.find((m) => m.id === settings.activeModuleId) ?? HISTORICAL_MODULES[0];
  const activeTopic =
    topics.find((t) => t.id === settings.activeTopicId) ?? topics[0];

  return (
    <div className="space-y-8">
      {/* Primary Hero Anchor: Current Module + Main Daily CTA */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{activeModule.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{activeModule.period}</span>
              <span aria-hidden="true">·</span>
              <span>Кодификатор ФИПИ {activeModule.codifierRange}</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-slate-900 leading-tight">
              Персональный курс подготовки к ЕГЭ по истории 2027
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              {activeTopic
                ? `Текущий урок: «${activeTopic.title}». Система Лейтнера автоматически подбирает карточки на повторение, проблемные темы и задания формата ЕГЭ.`
                : 'Последовательное изучение истории России с интервальным повторением и диагностикой ошибок.'}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startDailySession}
                className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white hover:bg-[#172D6B] transition-colors min-h-[48px] whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                НАЧАТЬ ЗАНЯТИЕ
              </button>

              {activeTopic && (
                <button
                  type="button"
                  onClick={() => {
                    selectTopic(activeTopic.id);
                    setView('course');
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors min-h-[48px] whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-4 h-4 text-[#1E3A8A]" />
                  Открыть текущий урок
                </button>
              )}

              <PWAInstallButton variant="compact" />
            </div>
          </div>

          {/* Right Panel: Session Duration & Today Queue */}
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-[#FBFBF9] p-5 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">План занятия на сегодня</span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                К повторению: {stats.dueToday} карт.
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  Продолжительность сессии
                </span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {settings.dailyDurationMinutes} мин
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 p-1 rounded-lg bg-slate-200/70">
                {DURATION_OPTIONS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => updateSettings({ dailyDurationMinutes: min })}
                    className={`py-2 text-xs font-mono font-medium rounded-md transition-colors tabular-nums ${
                      settings.dailyDurationMinutes === min
                        ? 'bg-white text-[#1E3A8A] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {min} м
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-sm">
              <div>
                <div className="text-xs text-slate-500">Серия занятий</div>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                  <Flame className="w-4 h-4 text-amber-600" />
                  {settings.streakDays} дн.
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Ожидает повторения</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#1E3A8A] tabular-nums">
                  {stats.dueToday} карт.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Row */}
      <section aria-label="Ключевые показатели обучения" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Прогресс курса</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.courseProgressPercent}%
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {stats.completedTopicsCount} / {topics.length} тем
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#1E3A8A] transition-all"
              style={{ width: `${stats.courseProgressPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Общее усвоение материала</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.overallMasteryPercent}%
            </span>
            <span className="text-xs text-slate-500">по всем темам</span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-700 transition-all"
              style={{ width: `${stats.overallMasteryPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Правильные ответы</div>
          <div className="mt-2 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.totalCorrect}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">зафиксировано в базе</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Ошибки и возвраты</div>
          <div className="mt-2 flex items-center gap-2">
            <XCircle className="w-5 h-5 text-red-700 shrink-0" />
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.totalIncorrect}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">требуют отработки</div>
        </div>
      </section>

      {/* Leitner 5 Boxes Overview */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-editorial text-2xl font-bold text-slate-900">
              Коробки Лейтнера
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Интервальное распределение всех {cards.length} карточек курса
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('leitner')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A8A] hover:underline"
          >
            <Layers className="w-4 h-4" />
            Перейти в тренажёр
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {([1, 2, 3, 4, 5] as const).map((box) => {
            const interval = settings.boxIntervals[box];
            const count = stats.boxCounts[box];
            return (
              <div
                key={box}
                className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-slate-800">Коробка {box}</span>
                  <span className="font-mono tabular-nums">
                    {interval === 1 ? 'каждый день' : `раз в ${interval} дн.`}
                  </span>
                </div>
                <div className="mt-3 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {count}
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full ${
                      box === 1
                        ? 'bg-red-600'
                        : box <= 3
                          ? 'bg-amber-600'
                          : 'bg-emerald-700'
                    }`}
                    style={{ width: `${cards.length > 0 ? Math.round((count / cards.length) * 100) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Weak Topics + System Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-editorial text-2xl font-bold text-slate-900">
              Слабые исторические темы
            </h2>
            <button
              type="button"
              onClick={() => setView('analytics')}
              className="text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              Тепловая карта знаний
            </button>
          </div>

          {diagnosis.weakTopics.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-5 text-sm text-slate-600">
              Пока недостаточно данных об ошибках или проблемные темы не выявлены. Начните ежедневное занятие или откройте первый урок курса — система автоматически отследит сложные даты и понятия.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {diagnosis.weakTopics.map(({ topic, progress, reason }) => (
                <div
                  key={topic.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs text-slate-500">
                      ФИПИ {topic.codifierCode} · {topic.period}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {topic.title}
                    </div>
                    <div className="text-xs text-red-700 mt-1">{reason}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {progress.masteryPercent}%
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        selectTopic(topic.id);
                        setView('course');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Повторить
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="font-editorial text-2xl font-bold text-slate-900 mb-3">
              Рекомендации преподавателя
            </h2>
            <ul className="space-y-3">
              {diagnosis.recommendations.map((rec, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-3.5 text-sm text-slate-700 leading-relaxed"
                >
                  {rec}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setView('settings')}
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-[#1E3A8A]"
            >
              <Settings className="w-4 h-4" />
              Настройки интервалов и JSON-бэкап
            </button>
            <button
              type="button"
              onClick={() => setView('ege')}
              className="text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              Задания ЕГЭ 2027 →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
