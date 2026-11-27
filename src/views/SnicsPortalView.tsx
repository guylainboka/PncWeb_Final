import React from 'react';
import { SnicsAiCenterTab } from '../components/snics/SnicsAiCenterTab';
import { SnicsCriminalDossiersTab } from '../components/snics/SnicsCriminalDossiersTab';
import { SnicsExchangesTab } from '../components/snics/SnicsExchangesTab';
import { SnicsInvestigationsTab } from '../components/snics/SnicsInvestigationsTab';
import { SnicsOverviewTab } from '../components/snics/SnicsOverviewTab';
import { SnicsRegistriesTab } from '../components/snics/SnicsRegistriesTab';
import { SnicsSpecializedAndSecurityTab } from '../components/snics/SnicsSpecializedAndSecurityTab';
import { usePnc } from '../context/PncContext';
import type { SnicsAccessLevel, SnicsInstitution, SnicsTabId } from '../types/pnc';

const TABS: Array<{ id: SnicsTabId; label: string; icon: string }> = [
  { id: 'overview', label: 'Vue Globale SNICS', icon: 'hub' },
  { id: 'dossiers', label: 'Base Criminelle', icon: 'folder_shared' },
  { id: 'investigations', label: 'Enquêtes Nationales', icon: 'policy' },
  { id: 'registries', label: 'Mandats & Frontières', icon: 'gavel' },
  { id: 'exchanges', label: 'Échanges PNC–DGM–ANR', icon: 'swap_horiz' },
  { id: 'ai_center', label: 'IA Analyse & Conversion', icon: 'auto_awesome' },
  { id: 'specialized_security', label: 'Registres & Sécurité', icon: 'shield_lock' },
];

export const SnicsPortalView: React.FC = () => {
  const {
    portalMode,
    activeSnicsTab,
    activeClearance,
    snicsInstitution,
    snicsAccessLevel,
    setSnicsInstitution,
    setSnicsAccessLevel,
    navigate,
  } = usePnc();

  const handleSelectTab = (tab: SnicsTabId) => {
    navigate('snics', { snicsTab: tab });
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      {/* Top Bar */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-light-primary block">
            {portalMode === 'super_admin' ? 'Super-Admin SNICS' : 'Espace SNICS'} · {activeClearance.label}
          </span>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            SNICS — Pôle National PNC · DGM · ANR · Justice
          </h1>
        </div>

        {/* Institution & Clearance Level Switcher for Supervision */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-light-surface-container-low border border-light-outline-variant rounded-md px-2.5 py-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Système actif :
            </span>
            <select
              aria-label="Institution SNICS active"
              value={snicsInstitution}
              onChange={(e) => setSnicsInstitution(e.target.value as SnicsInstitution)}
              className="bg-transparent font-headline text-label-md text-light-primary focus:outline-none"
            >
              <option value="PNC">PNC</option>
              <option value="DGM">DGM</option>
              <option value="ANR">ANR</option>
              <option value="Justice">Justice</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-light-surface-container-low border border-light-outline-variant rounded-md px-2.5 py-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Habilitation :
            </span>
            <select
              aria-label="Niveau d'accès SNICS"
              value={snicsAccessLevel}
              onChange={(e) => setSnicsAccessLevel(Number(e.target.value) as SnicsAccessLevel)}
              className="bg-transparent font-headline text-label-md text-light-on-surface focus:outline-none"
            >
              <option value={1}>Niveau 1 — Local</option>
              <option value={2}>Niveau 2 — Enquêteur</option>
              <option value={3}>Niveau 3 — Responsable</option>
              <option value={4}>Niveau 4 — Autorité nationale</option>
              <option value={5}>Niveau 5 — Admin technique</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
          >
            ← Tableau Global
          </button>
        </div>
      </header>

      {/* Aligned Side-by-Side Super-Admin Modules Bar */}
      <div className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
        {TABS.map((tab) => {
          const active = activeSnicsTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`px-3 py-2 rounded-md font-label text-label-md flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <main className="p-6 flex flex-col gap-5">
        {activeSnicsTab === 'overview' && <SnicsOverviewTab onSelectTab={handleSelectTab} />}
        {activeSnicsTab === 'dossiers' && <SnicsCriminalDossiersTab />}
        {activeSnicsTab === 'investigations' && <SnicsInvestigationsTab />}
        {activeSnicsTab === 'registries' && <SnicsRegistriesTab />}
        {activeSnicsTab === 'exchanges' && <SnicsExchangesTab />}
        {activeSnicsTab === 'ai_center' && <SnicsAiCenterTab />}
        {activeSnicsTab === 'specialized_security' && <SnicsSpecializedAndSecurityTab />}
      </main>
    </div>
  );
};
