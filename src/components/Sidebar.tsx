import React from 'react';
import { usePnc } from '../context/PncContext';
import { STITCH_IMAGES } from '../data/initialData';
import type { PortalAccessMode, ScreenId } from '../types/pnc';
import { ResilientImage } from './ResilientImage';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: string;
  showSosBadge?: boolean;
}

const PNC_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: "Vue d'ensemble PNC", icon: 'dashboard' },
  { id: 'reports', label: 'Signalements & SOS', icon: 'report', showSosBadge: true },
  { id: 'pnc-liaison', label: 'Enquêtes & DGM/ANR', icon: 'policy' },
  { id: 'live-chat', label: 'Chat en direct', icon: 'forum' },
  { id: 'ai-assistant', label: 'Assistant IA', icon: 'auto_awesome' },
  { id: 'broadcast', label: "Diffusion d'alertes", icon: 'campaign' },
  { id: 'verifications', label: 'Vérifications & Disparus', icon: 'verified_user' },
  { id: 'patrols', label: 'Patrouilles & Postes', icon: 'local_police' },
  { id: 'complaints', label: 'Plaintes & Convocations', icon: 'description' },
  { id: 'messaging', label: 'Messagerie & Avis', icon: 'chat' },
  { id: 'fines', label: 'Amendes & Statistiques', icon: 'receipt_long' },
  { id: 'map', label: 'Cartographie', icon: 'map' },
  { id: 'referentiel', label: 'Référentiel & Import', icon: 'database' },
  { id: 'interventions', label: 'Interventions', icon: 'directions_car' },
  { id: 'agents', label: 'Gestion des agents', icon: 'badge' },
  { id: 'settings', label: 'Sécurité & Paramètres', icon: 'admin_panel_settings' },
];

const DGM_NAV_ITEMS: NavItem[] = [
  { id: 'dgm-dashboard', label: 'Tableau DGM & Suivi', icon: 'flight_takeoff' },
  { id: 'dgm-requisitions', label: 'Réquisitions PNC', icon: 'inbox' },
  { id: 'dgm-verification', label: 'Vérification Migratoire', icon: 'badge' },
  { id: 'dgm-anomalies', label: 'Anomalies & Traite', icon: 'gpp_maybe' },
  { id: 'live-chat', label: 'Chat en direct', icon: 'forum' },
  { id: 'ai-assistant', label: 'Assistant IA', icon: 'auto_awesome' },
  { id: 'dgm-audit', label: 'Journal strict DGM', icon: 'history' },
  { id: 'settings', label: 'Mon Compte', icon: 'manage_accounts' },
];

const ANR_NAV_ITEMS: NavItem[] = [
  { id: 'anr-dashboard', label: 'Sas ANR & Suivi', icon: 'shield_lock' },
  { id: 'anr-declassify', label: 'Déclassification ciblée', icon: 'enhanced_encryption' },
  { id: 'anr-preventive', label: 'Alertes préventives', icon: 'notification_important' },
  { id: 'anr-crosscheck', label: 'Recoupement 26 Prov.', icon: 'hub' },
  { id: 'live-chat', label: 'Chat en direct', icon: 'forum' },
  { id: 'ai-assistant', label: 'Assistant IA', icon: 'auto_awesome' },
  { id: 'anr-liaison', label: 'Audit ANR', icon: 'history' },
  { id: 'settings', label: 'Mon Compte', icon: 'manage_accounts' },
];

const SICS_MASTER_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Vue Globale 4 Portails', icon: 'hub' },
  { id: 'sics-accounts', label: 'Comptes PNC/DGM/ANR', icon: 'manage_accounts' },
  { id: 'sics-logs', label: 'Journaux & Audits', icon: 'fact_check' },
  { id: 'sics-mobile-hub', label: 'App Mobile Citoyenne', icon: 'smartphone' },
  { id: 'live-chat', label: 'Chat en direct', icon: 'forum' },
  { id: 'ai-assistant', label: 'Assistant IA', icon: 'auto_awesome' },
];

const SICS_PORTAL_SHORTCUTS: Array<{
  id: ScreenId;
  label: string;
  icon: string;
}> = [
  { id: 'snics', label: 'Pôle SNICS & Base Crim.', icon: 'folder_shared' },
  { id: 'pnc-liaison', label: 'PNC Enquêtes & Liaisons', icon: 'local_police' },
  { id: 'dgm-dashboard', label: 'DGM Connect', icon: 'flight_takeoff' },
  { id: 'anr-dashboard', label: 'ANR Connect', icon: 'shield_lock' },
];

const PORTAL_META: Record<PortalAccessMode, { title: string; home: ScreenId }> = {
  pnc: { title: 'PNC COMMAND', home: 'dashboard' },
  dgm: { title: 'DGM CONNECT', home: 'dgm-dashboard' },
  anr: { title: 'ANR CONNECT', home: 'anr-dashboard' },
  super_admin: { title: 'SICS ADMIN', home: 'dashboard' },
};

export const Sidebar: React.FC = () => {
  const {
    activeScreen,
    portalMode,
    navigate,
    reports,
    logout,
    currentUser,
    activeClearance,
  } = usePnc();

  const activeSosCount = reports.filter((r) => r.statusKey !== 'cloturee').length;
  const displayName = currentUser?.displayName || currentUser?.email || 'Opérateur';
  const initials =
    displayName
      .split(/\s+|@/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p: string) => p[0]?.toUpperCase() ?? '')
      .join('') || 'OP';

  const meta = PORTAL_META[portalMode] ?? PORTAL_META.pnc;

  const renderNavButton = (item: NavItem) => {
    const isActive =
      activeScreen === item.id ||
      (activeScreen === 'alert-detail' && item.id === 'reports') ||
      (item.id === 'dgm-dashboard' && activeScreen.startsWith('dgm-') && portalMode === 'super_admin') ||
      (item.id === 'anr-dashboard' && activeScreen.startsWith('anr-') && portalMode === 'super_admin');

    return (
      <button
        key={item.id}
        type="button"
        onClick={() =>
          navigate(item.id, item.id === 'snics' ? { snicsTab: 'overview' } : undefined)
        }
        className={`w-full text-left px-3 py-2 rounded-md transition-colors flex items-center justify-between gap-2 whitespace-nowrap shrink-0 ${
          isActive
            ? 'bg-light-primary-container text-light-on-primary-container'
            : 'text-light-inverse-primary hover:bg-light-primary hover:text-on-brand-navy'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <span
            className={`material-symbols-outlined text-[20px] shrink-0 ${
              isActive ? 'material-symbols-filled' : ''
            }`}
            aria-hidden="true"
          >
            {item.icon}
          </span>
          <span className="font-label text-label-md truncate">{item.label}</span>
        </span>
        {item.showSosBadge && (
          <span className="px-2 py-0.5 rounded bg-sos-red text-on-sos-red font-label text-label-sm tabular-nums shrink-0">
            {activeSosCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="w-64 min-h-screen bg-brand-navy text-on-brand-navy flex flex-col justify-between shrink-0 p-4 select-none">
      <div className="flex flex-col gap-5">
        {/* Brand Lockup — DGM uses uploaded logo, ANR uses text only, PNC/SICS use crest */}
        <button
          type="button"
          onClick={() => navigate(meta.home)}
          className="flex items-center gap-3 px-2 pt-2 text-left rounded-md hover:opacity-95 transition-opacity"
        >
          {portalMode === 'dgm' ? (
            <img
              src="/assets/aistudio/dgm-logo_4de68148.png"
              alt="DGM"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain shrink-0 rounded bg-white p-0.5"
            />
          ) : portalMode === 'anr' ? null : (
            <ResilientImage
              src={STITCH_IMAGES.pncCrest}
              alt="Emblème officiel"
              fallbackIcon="shield"
              className="h-11 w-auto object-contain shrink-0"
            />
          )}
          <div className="min-w-0">
            <span className="font-headline text-title-md text-on-brand-navy block leading-tight truncate">
              {meta.title}
            </span>
          </div>
        </button>

        {/* Strict Portal-Isolated Navigation */}
        <nav aria-label={`Navigation ${meta.title}`} className="flex flex-col gap-1">
          {portalMode === 'dgm' && DGM_NAV_ITEMS.map(renderNavButton)}
          {portalMode === 'anr' && ANR_NAV_ITEMS.map(renderNavButton)}
          {portalMode === 'pnc' && PNC_NAV_ITEMS.map(renderNavButton)}

          {portalMode === 'super_admin' && (
            <>
              <span className="px-3 pb-1 block font-label text-label-sm uppercase tracking-wider text-light-inverse-primary/80">
                Supervision SICS Admin
              </span>
              {SICS_MASTER_ITEMS.map(renderNavButton)}

              <div className="mt-3 pt-3 border-t border-light-primary/60 flex flex-col gap-1">
                <span className="px-3 pb-1 block font-label text-label-sm uppercase tracking-wider text-light-inverse-primary/80">
                  Espaces Séparés
                </span>
                {SICS_PORTAL_SHORTCUTS.map((sc) =>
                  renderNavButton({ id: sc.id, label: sc.label, icon: sc.icon })
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-light-primary/60 flex flex-col gap-1">
                <span className="px-3 pb-1 block font-label text-label-sm uppercase tracking-wider text-light-inverse-primary/80">
                  Commandement PNC
                </span>
                {PNC_NAV_ITEMS.filter(
                  (i) =>
                    i.id !== 'dashboard' &&
                    i.id !== 'pnc-liaison' &&
                    i.id !== 'live-chat' &&
                    i.id !== 'ai-assistant'
                ).map(renderNavButton)}
              </div>
            </>
          )}
        </nav>
      </div>

      {/* Operator Profile & Logout */}
      <div className="border-t border-light-primary pt-4 px-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <ResilientImage
            src=""
            alt={displayName}
            fallbackText={initials}
            className="w-9 h-9 rounded-full object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="font-headline text-title-sm text-on-brand-navy truncate">{displayName}</p>
            <p className="font-body text-body-sm text-light-inverse-primary truncate">
              {meta.title} · {activeClearance.label}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          title="Déconnexion"
          aria-label="Déconnexion"
          className="p-1.5 rounded-md text-light-inverse-primary hover:bg-light-primary hover:text-on-brand-navy transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            logout
          </span>
        </button>
      </div>
    </aside>
  );
};
