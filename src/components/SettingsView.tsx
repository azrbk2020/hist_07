import React, { useEffect, useRef, useState } from 'react';
import { Bot, CheckCircle2, Download, RotateCcw, Upload } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEFAULT_BOX_INTERVALS } from '../engine/leitner';
import { PWAInstallButton } from './PWAInstallButton';
import { getApiCandidates } from '../utils/aiApi';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    resetAllProgress,
  } = useAppStore();

  const [intervals, setIntervals] = useState(settings.boxIntervals);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIntervals(settings.boxIntervals);
  }, [settings.boxIntervals]);

  useEffect(() => {
    const checkHealth = async () => {
      for (const url of getApiCandidates('/api/health')) {
        try {
          const r = await fetch(url);
          if (r.ok) {
            const d = await r.json();
            if (typeof d?.aiAvailable === 'boolean') {
              setAiAvailable(Boolean(d.aiAvailable));
              return;
            }
          }
        } catch {
          // try next candidate
        }
      }
      setAiAvailable(false);
    };
    checkHealth();
  }, []);

  const handleSaveIntervals = async () => {
    await updateSettings({ boxIntervals: intervals });
    setSavedNotice('Интервалы повторения сохранены.');
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `history-ege-2027-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await importBackupJson(text);
    if (res.ok) {
      setImportNotice('Резервная копия успешно восстановлена в IndexedDB.');
    } else {
      setImportNotice(res.error ?? 'Ошибка импорта файла.');
    }
    e.target.value = '';
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="font-editorial text-3xl font-bold text-slate-900">
          Настройки метода Лейтнера, PWA и резервные копии
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Все ответы, карточки и история попыток автоматически сохраняются в локальной базе IndexedDB.
        </p>
      </div>

      {/* Leitner Intervals & Rules */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-editorial text-2xl font-bold text-slate-900">
            Интервалы коробок Лейтнера (в днях)
          </h2>
          <button
            type="button"
            onClick={() => setIntervals({ ...DEFAULT_BOX_INTERVALS })}
            className="text-xs font-medium text-[#1E3A8A] hover:underline"
          >
            Сбросить по умолчанию (1, 2, 4, 7, 14)
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {([1, 2, 3, 4, 5] as const).map((box) => (
            <label key={box} className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-3 space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">Коробка {box}</span>
              <input
                type="number"
                min={1}
                max={180}
                value={intervals[box]}
                onChange={(e) =>
                  setIntervals((prev) => ({
                    ...prev,
                    [box]: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <label className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-2">
            <span className="block text-xs font-semibold text-slate-900">
              Правило при оценке «Знаю, но сомневаюсь»
            </span>
            <select
              value={settings.doubtBehavior}
              onChange={(e) =>
                updateSettings({
                  doubtBehavior: e.target.value as 'stay' | 'promote_cautious',
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
            >
              <option value="stay">Оставить на текущем уровне (рекомендуется)</option>
              <option value="promote_cautious">Продвинуть с укороченным интервалом</option>
            </select>
          </label>

          <label className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 space-y-2">
            <span className="block text-xs font-semibold text-slate-900">
              Порог риска забывания (дней просрочки)
            </span>
            <input
              type="number"
              min={1}
              max={30}
              value={settings.forgettingThresholdDays}
              onChange={(e) =>
                updateSettings({
                  forgettingThresholdDays: Math.max(1, Number(e.target.value) || 5),
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums"
            />
          </label>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 text-xs text-slate-700 space-y-1.5 leading-relaxed">
          <div className="font-semibold text-slate-900">Правила переходов системы Лейтнера:</div>
          <p>1. Верный ответ с отметкой «Знаю уверенно» переводит карточку на следующий уровень (до 5-й коробки).</p>
          <p>2. Любая ошибка, отметка «Допустил ошибку» или «Не знаю ответа» возвращает карточку в 1-ю коробку и фиксируется в статистике затруднений.</p>
          <p>3. Карточка 5-го уровня при верном ответе остаётся в 5-й коробке и назначается через установленный интервал.</p>
          <p>4. При пропуске нескольких дней алгоритм сглаживает очередь, не перегружая дневную сессию сотнями карточек.</p>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleSaveIntervals}
            className="rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172D6B]"
          >
            Сохранить настройки
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              {savedNotice}
            </span>
          )}
        </div>
      </section>

      {/* PWA & AI Status */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-editorial text-2xl font-bold text-slate-900">
          Установка PWA и интеллектуальный помощник
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
          <div className="text-xs text-slate-700 space-y-1">
            <div className="font-semibold text-slate-900">Автономная работа (Android и ПК)</div>
            <div>Установите приложение на главный экран для мгновенного запуска без интернета.</div>
          </div>
          <PWAInstallButton variant="panel" />
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-[#FBFBF9] p-4 text-xs text-slate-700">
          <Bot className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-slate-900">
              Серверный ИИ-помощник (Gemini):{' '}
              {aiAvailable === null
                ? 'проверка...'
                : aiAvailable
                  ? 'подключён и готов к разбору ошибок'
                  : 'работает в автономном режиме без ИИ (ключ не задан на сервере)'}
            </div>
            <p className="mt-1 text-slate-600">
              Все задания и карточки, сгенерированные ИИ, автоматически получают отметку «Материал требует проверки». Основные функции курса и метод Лейтнера полностью работают и без ИИ.
            </p>
          </div>
        </div>
      </section>

      {/* JSON Backup Export & Import */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-editorial text-2xl font-bold text-slate-900">
          Резервное копирование данных (JSON)
        </h2>
        <p className="text-xs text-slate-600">
          Экспортируйте весь прогресс (коробки Лейтнера, историю попыток, статистику тем и настройки) в файл JSON или восстановите его на другом устройстве.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Экспортировать JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Upload className="w-4 h-4" />
            Импортировать JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              <RotateCcw className="w-4 h-4" />
              Сбросить весь прогресс
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await resetAllProgress();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-red-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-800"
              >
                Подтвердить сброс
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs text-slate-700"
              >
                Отмена
              </button>
            </div>
          )}
        </div>

        {importNotice && (
          <p className="text-xs font-medium text-[#1E3A8A]">{importNotice}</p>
        )}
      </section>
    </div>
  );
};
