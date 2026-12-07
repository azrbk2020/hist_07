/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { useAppStore } from './store/useAppStore';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { CourseView } from './components/CourseView';
import { WarsView } from './components/WarsView';
import { LeitnerTrainerView } from './components/LeitnerTrainerView';
import { EgeView } from './components/EgeView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const { isInitialized, isLoading, currentView, init } = useAppStore();

  useEffect(() => {
    void init();
  }, [init]);

  if (!isInitialized && isLoading) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-6 text-center space-y-2">
          <div className="font-editorial text-2xl font-bold text-slate-900">
            История России · ЕГЭ 2027
          </div>
          <p className="text-sm text-slate-600">
            Загрузка учебного курса и базы карточек Лейтнера...
          </p>
        </div>
      </div>
    );
  }

  return (
    <Layout>
      {currentView === 'dashboard' && <DashboardView />}
      {currentView === 'course' && <CourseView />}
      {currentView === 'wars' && <WarsView />}
      {currentView === 'leitner' && <LeitnerTrainerView />}
      {currentView === 'ege' && <EgeView />}
      {currentView === 'analytics' && <AnalyticsView />}
      {currentView === 'settings' && <SettingsView />}
    </Layout>
  );
}
