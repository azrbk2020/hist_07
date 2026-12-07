import React from 'react';
import { BarChart3, BookOpen, GraduationCap, Layers, LayoutDashboard, Play, Settings, Shield } from 'lucide-react';
import { useAppStore, type AppView } from '../store/useAppStore';
import { OfflineIndicator } from './OfflineIndicator';

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'dashboard', label: 'Обзор' },
  { id: 'course', label: 'Курс' },
  { id: 'wars', label: 'Войны' },
  { id: 'leitner', label: 'Лейтнер' },
  { id: 'ege', label: 'ЕГЭ 2027' },
  { id: 'analytics', label: 'Аналитика' },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentView, setView, startDailySession } = useAppStore();

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-slate-900">
      {/* 3-Zone Top Bar Contract: [Brand title] — [nav links] — [1 primary action] */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 lg:gap-8 px-4 sm:px-6 lg:px-8 h-14 md:h-16">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="font-editorial text-xl md:text-2xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            История ЕГЭ 2027
          </button>

          <nav className="hidden md:flex items-center gap-4 lg:gap-7" aria-label="Основная навигация">
            {NAV_ITEMS.map((item) => {
              const active = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#1E3A8A] text-[#1E3A8A]'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={startDailySession}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#172D6B] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              НАЧАТЬ ЗАНЯТИЕ
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12">
        {children}
      </main>

      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-8 py-4 text-xs text-slate-500">
          <span>Персональный курс истории России · Кодификатор ФИПИ 2027 · Метод Лейтнера</span>
          <button
            type="button"
            onClick={() => setView('settings')}
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-[#1E3A8A] transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
            Настройки, ИИ и резервная копия
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (under 15% mobile viewport height) */}
      <nav
        aria-label="Мобильная навигация"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md"
      >
        <div className="grid grid-cols-6 h-14">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              currentView === 'dashboard' ? 'text-[#1E3A8A]' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Обзор</span>
          </button>
          <button
            type="button"
            onClick={() => setView('course')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              currentView === 'course' ? 'text-[#1E3A8A]' : 'text-slate-500'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Курс</span>
          </button>
          <button
            type="button"
            onClick={() => setView('wars')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              currentView === 'wars' ? 'text-[#1E3A8A]' : 'text-slate-500'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Войны</span>
          </button>
          <button
            type="button"
            onClick={() => setView('leitner')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              currentView === 'leitner' ? 'text-[#1E3A8A]' : 'text-slate-500'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Лейтнер</span>
          </button>
          <button
            type="button"
            onClick={() => setView('ege')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              currentView === 'ege' ? 'text-[#1E3A8A]' : 'text-slate-500'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>ЕГЭ</span>
          </button>
          <button
            type="button"
            onClick={() => setView(currentView === 'analytics' ? 'settings' : 'analytics')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              currentView === 'analytics' || currentView === 'settings' ? 'text-[#1E3A8A]' : 'text-slate-500'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Итоги</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};
