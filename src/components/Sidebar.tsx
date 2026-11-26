import React from 'react';
import { usePnc } from '../context/PncContext';
import { STITCH_IMAGES } from '../data/initialData';
import type { ScreenId } from '../types/pnc';
import { ResilientImage } from './ResilientImage';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: string;
  showSosBadge?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: "Vue d'ensemble", icon: 'dashboard' },
  { id: 'reports', label: 'Signalements & SOS', icon: 'report', showSosBadge: true },
  { id: 'broadcast', label: "Diffusion d'alertes", icon: 'campaign' },
  { id: 'verifications', label: 'Vérifications & Disparus', icon: 'verified_user' },
  { id: 'patrols', label: 'Patrouilles & Postes', icon: 'local_police' },
  { id: 'complaints', label: 'Plaintes & Convocations', icon: 'description' },
  { id: 'messaging', label: 'Messagerie & Avis', icon: 'forum' },
  { id: 'fines', label: 'Amendes & Statistiques', icon: 'receipt_long' },
  { id: 'map', label: 'Cartographie', icon: 'map' },
  { id: 'referentiel', label: 'Référentiel & Import', icon: 'database' },
  { id: 'interventions', label: 'Interventions', icon: 'directions_car' },
  { id: 'agents', label: 'Gestion des agents', icon: 'badge' },
  { id: 'settings', label: 'Sécurité & Paramètres', icon: 'admin_panel_settings' },
];

export const Sidebar: React.FC = () => {
  const { activeScreen, navigate, reports, logout, currentUser, activeClearance } = usePnc();

  const activeSosCount = reports.filter((r) => r.statusKey !== 'cloturee').length;
  const displayName = currentUser?.displayName || currentUser?.email || 'Opérateur PNC';
  const initials = displayName
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase() ?? '')
    .join('') || 'OP';

  return (
    <aside className="w-64 min-h-screen bg-brand-navy text-on-brand-navy flex flex-col justify-between shrink-0 p-4 select-none">
      <div className="flex flex-col gap-6">
        {/* Brand Lockup */}
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="flex items-center gap-3 px-2 pt-2 text-left rounded-md hover:opacity-95 transition-opacity"
        >
          <ResilientImage
            src={STITCH_IMAGES.pncCrest}
            alt="Emblème PNC"
            fallbackIcon="shield"
            className="h-11 w-auto object-contain shrink-0"
          />
          <div>
            <span className="font-headline text-title-md text-on-brand-navy block leading-tight">
              PNC Alerte
            </span>
            <span className="font-label text-label-sm text-light-inverse-primary">
              Centre de Contrôle
            </span>
          </div>
        </button>

        {/* Navigation Links */}
        <nav aria-label="Navigation administration" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeScreen === item.id ||
              (activeScreen === 'alert-detail' && item.id === 'reports');

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-md transition-colors flex items-center justify-between gap-2 whitespace-nowrap ${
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
                  <span className="px-2 py-0.5 rounded-full bg-sos-red text-on-sos-red font-label text-label-sm tabular-nums shrink-0">
                    {activeSosCount}
                  </span>
                )}
              </button>
            );
          })}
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
              {activeClearance.label}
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
