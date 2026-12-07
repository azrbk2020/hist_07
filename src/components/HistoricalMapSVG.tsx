import React from 'react';
import type { LearningCard } from '../types/models';

export const HistoricalMapSVG: React.FC<{ mapId: NonNullable<LearningCard['mapId']> }> = ({ mapId }) => {
  if (mapId === 'kievan_rus') {
    return (
      <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium text-slate-800">Схема торгового пути IX–XI вв.</span>
          <span className="font-mono">ЕГЭ · Задания 9–12</span>
        </div>
        <svg viewBox="0 0 560 280" className="w-full h-auto max-h-60" aria-label="Схема пути из варяг в греки">
          <rect width="560" height="280" rx="6" fill="#F3F4F6" />
          {/* Seas */}
          <path d="M20 20 Q120 10 170 60 Q110 85 30 70 Z" fill="#DBEAFE" stroke="#93C5FD" />
          <text x="58" y="48" fontSize="11" fill="#1E3A8A" fontWeight="600">Балтийское море</text>
          <path d="M180 230 Q300 200 440 245 L440 275 L180 275 Z" fill="#DBEAFE" stroke="#93C5FD" />
          <text x="275" y="262" fontSize="11" fill="#1E3A8A" fontWeight="600">Чёрное (Русское) море</text>

          {/* Route arrows */}
          <path
            d="M135 55 L195 85 L220 125 L265 170 L285 225 L240 258"
            fill="none"
            stroke="#B91C1C"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
          {/* Volga branch */}
          <path
            d="M210 95 L340 115 L450 175 L495 235"
            fill="none"
            stroke="#64748B"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <text x="360" y="110" fontSize="10" fill="#475569">Волжский путь → Хазария</text>

          {/* Cities */}
          <circle cx="195" cy="85" r="5" fill="#1E3A8A" />
          <text x="205" y="84" fontSize="12" fontWeight="700" fill="#0F172A">Новгород</text>

          <circle cx="220" cy="125" r="4.5" fill="#1E3A8A" />
          <text x="230" y="128" fontSize="11" fill="#0F172A">Смоленск</text>

          <circle cx="265" cy="170" r="6" fill="#B91C1C" />
          <text x="276" y="173" fontSize="12" fontWeight="700" fill="#0F172A">Киев</text>

          <circle cx="240" cy="258" r="5" fill="#1E3A8A" />
          <text x="125" y="256" fontSize="11" fontWeight="600" fill="#0F172A">Константинополь (Царьград)</text>
        </svg>
      </div>
    );
  }

  if (mapId === 'kulikovo') {
    return (
      <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium text-slate-800">Схема сражения 8 сентября 1380 г.</span>
          <span className="font-mono">ЕГЭ · Задания 9–12</span>
        </div>
        <svg viewBox="0 0 560 260" className="w-full h-auto max-h-56" aria-label="Схема Куликовской битвы">
          <rect width="560" height="260" rx="6" fill="#F3F4F6" />
          {/* Rivers */}
          <path d="M40 70 Q220 95 490 65" fill="none" stroke="#3B82F6" strokeWidth="5" />
          <text x="80" y="58" fontSize="12" fontWeight="700" fill="#1D4ED8">р. Дон</text>
          <path d="M310 78 Q370 140 440 230" fill="none" stroke="#3B82F6" strokeWidth="4" />
          <text x="385" y="155" fontSize="12" fontWeight="700" fill="#1D4ED8">р. Непрядва</text>

          {/* Russian lines */}
          <rect x="200" y="110" width="90" height="16" rx="3" fill="#1E3A8A" />
          <text x="200" y="102" fontSize="10" fontWeight="600" fill="#1E3A8A">Русские полки (Большой полк)</text>

          {/* Ambush Regiment */}
          <rect x="330" y="118" width="58" height="16" rx="3" fill="#047857" />
          <path d="M330 134 L275 168" stroke="#047857" strokeWidth="2.5" strokeDasharray="4 3" />
          <text x="334" y="112" fontSize="10" fontWeight="700" fill="#047857">Засадный полк (дубрава)</text>

          {/* Mamai forces */}
          <rect x="200" y="185" width="95" height="16" rx="3" fill="#B91C1C" />
          <path d="M247 182 L247 132" stroke="#B91C1C" strokeWidth="2.5" />
          <text x="200" y="218" fontSize="10" fontWeight="600" fill="#B91C1C">Войско Мамая</text>
        </svg>
      </div>
    );
  }

  if (mapId === 'war_1812') {
    return (
      <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium text-slate-800">Схема кампании осени 1812 г.</span>
          <span className="font-mono">ЕГЭ · Задания 9–12</span>
        </div>
        <svg viewBox="0 0 560 260" className="w-full h-auto max-h-56" aria-label="Схема Отечественной войны 1812 г.">
          <rect width="560" height="260" rx="6" fill="#F3F4F6" />
          {/* Napoleon advance */}
          <path d="M50 105 L160 110 L260 100 L355 95" fill="none" stroke="#B91C1C" strokeWidth="3" />
          <text x="70" y="92" fontSize="10" fill="#B91C1C">Наступление Наполеона →</text>

          {/* Tarutino maneuver */}
          <path d="M355 95 L415 135 L360 175 L300 185" fill="none" stroke="#1E3A8A" strokeWidth="3.5" />
          <path d="M300 185 L220 155 L155 135" fill="none" stroke="#1E3A8A" strokeWidth="2.5" strokeDasharray="5 4" />

          <circle cx="160" cy="110" r="5" fill="#0F172A" />
          <text x="142" y="128" fontSize="11" fontWeight="600" fill="#0F172A">Смоленск</text>

          <circle cx="275" cy="100" r="4.5" fill="#0F172A" />
          <text x="252" y="86" fontSize="11" fontWeight="600" fill="#0F172A">Бородино</text>

          <circle cx="355" cy="95" r="6" fill="#B91C1C" />
          <text x="366" y="95" fontSize="12" fontWeight="700" fill="#0F172A">Москва</text>

          <circle cx="330" cy="178" r="5.5" fill="#1E3A8A" />
          <text x="340" y="182" fontSize="11" fontWeight="700" fill="#1E3A8A">Тарутино</text>

          <circle cx="285" cy="195" r="4.5" fill="#1E3A8A" />
          <text x="255" y="214" fontSize="11" fontWeight="600" fill="#0F172A">Малоярославец</text>

          <circle cx="355" cy="230" r="4.5" fill="#475569" />
          <text x="365" y="234" fontSize="11" fill="#475569">Тула (оружейный завод)</text>
        </svg>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-[#FBFBF9] p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
        <span className="font-medium text-slate-800">Схема операции Красной Армии (ноябрь 1942 – февраль 1943)</span>
        <span className="font-mono">ЕГЭ · Задания 8, 9–12</span>
      </div>
      <svg viewBox="0 0 560 260" className="w-full h-auto max-h-56" aria-label="Схема Сталинградской битвы">
        <rect width="560" height="260" rx="6" fill="#F3F4F6" />
        {/* Rivers */}
        <path d="M400 20 Q410 130 445 245" fill="none" stroke="#3B82F6" strokeWidth="5" />
        <text x="452" y="130" fontSize="12" fontWeight="700" fill="#1D4ED8">р. Волга</text>
        <path d="M90 50 Q210 120 170 245" fill="none" stroke="#60A5FA" strokeWidth="4" />
        <text x="95" y="160" fontSize="11" fontWeight="600" fill="#1D4ED8">р. Дон</text>

        {/* Encirclement arrows */}
        <path d="M235 55 Q210 115 245 142" fill="none" stroke="#B91C1C" strokeWidth="3.5" />
        <path d="M355 215 Q295 180 245 142" fill="none" stroke="#B91C1C" strokeWidth="3.5" />

        {/* Pocket */}
        <ellipse cx="325" cy="130" rx="45" ry="28" fill="#FEE2E2" stroke="#B91C1C" strokeWidth="2" strokeDasharray="5 3" />
        <text x="290" y="134" fontSize="10" fontWeight="700" fill="#991B1B">6-я армия Паулюса</text>

        <circle cx="405" cy="128" r="6" fill="#1E3A8A" />
        <text x="415" y="122" fontSize="12" fontWeight="700" fill="#0F172A">Сталинград</text>

        <circle cx="245" cy="142" r="5" fill="#B91C1C" />
        <text x="155" y="138" fontSize="11" fontWeight="600" fill="#0F172A">Калач-на-Дону</text>
      </svg>
    </div>
  );
};
