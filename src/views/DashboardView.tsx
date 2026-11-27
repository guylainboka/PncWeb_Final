import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';
import type { SnicsTabId } from '../types/pnc';
import { runSmartSearch } from '../utils/smartSearch';

export const DashboardView: React.FC = () => {
  const {
    portalMode,
    reports,
    officialAlerts,
    agents,
    patrolUnits,
    commissariats,
    activities,
    geoFacilities,
    missingPersons,
    vehicles,
    complaints,
    snicsDossiers,
    snicsInvestigations,
    snicsWarrants,
    snicsConvictions,
    snicsUnconfirmedIntel,
    snicsBorderChecks,
    snicsExchanges,
    snicsSpecializedRecords,
    snicsAccessAudits,
    managedAccounts,
    connectionLogs,
    anrSecureNotes,
    suspectTracks,
    registeredCitizensCount,
    navigate,
    dispatchPatrolFromDashboard,
  } = usePnc();

  const [searchQuery, setSearchQuery] = useState('');
  const isSuperAdmin = portalMode === 'super_admin';

  const dgmPendingCount = snicsExchanges.filter(
    (e) => e.toInstitution === 'DGM' && (e.status === 'Transmis' || e.status === 'Validation requise')
  ).length;
  const anrPendingCount = snicsExchanges.filter(
    (e) => e.toInstitution === 'ANR' && (e.status === 'Transmis' || e.status === 'Validation requise')
  ).length;
  const failedLoginsCount = connectionLogs.filter((l) => !l.success).length;

  const totalAlertsCount = reports.length;
  const sosPendingCount = reports.filter((r) => r.statusKey === 'attente').length;
  const activeAlertsCount = reports.filter((r) => r.statusKey !== 'cloturee').length;
  const inProgressCount = reports.filter((r) => r.statusKey === 'encours').length;
  const completedCount = reports.filter((r) => r.statusKey === 'cloturee').length;
  const activeAgentsCount = agents.filter((a) => a.active).length;
  const activePatrolsCount = patrolUnits.filter((u) => u.status !== 'pause').length;

  const activeWarrantsCount = snicsWarrants.filter((w) => w.status === 'Actif').length;
  const activeInvestigationsCount = snicsInvestigations.filter(
    (i) => i.status !== 'Clôturée'
  ).length;
  const pendingExchangesCount = snicsExchanges.filter(
    (e) => e.status === 'Validation requise' || e.status === 'Transmis'
  ).length;
  const activeMissingCount = missingPersons.filter((m) => !m.found).length;

  const resolutionRate =
    totalAlertsCount > 0 ? Math.round((completedCount / totalAlertsCount) * 100) : 0;

  const statusDistribution = useMemo(() => {
    const total = reports.length;
    const rows = [
      {
        label: 'En attente de triage',
        count: sosPendingCount,
        colorClass: 'bg-sos-red',
      },
      {
        label: 'En cours / Patrouille',
        count: inProgressCount,
        colorClass: 'bg-light-primary-container',
      },
      {
        label: 'Clôturées',
        count: completedCount,
        colorClass: 'bg-success',
      },
    ];
    return rows.map((r) => ({
      ...r,
      percent: total > 0 ? Math.round((r.count / total) * 100) : 0,
    }));
  }, [reports.length, sosPendingCount, inProgressCount, completedCount]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reports) {
      const key = r.typeLabel || 'Autre';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const entries = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const total = reports.length || 1;
    const colors = ['bg-sos-red', 'bg-light-primary-container', 'bg-warning', 'bg-info'];
    return entries.map(([label, count], idx) => ({
      label,
      count,
      percent: Math.round((count / total) * 100),
      colorClass: colors[idx % colors.length],
    }));
  }, [reports]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return runSmartSearch(searchQuery, {
      portalMode,
      reports,
      officialAlerts,
      missingPersons,
      vehicles,
      complaints,
      agents,
      geoFacilities,
      snicsDossiers,
      snicsInvestigations,
      snicsWarrants,
      snicsBorderChecks,
      snicsExchanges,
      anrSecureNotes,
      suspectTracks,
      managedAccounts,
    });
  }, [
    searchQuery,
    portalMode,
    reports,
    officialAlerts,
    missingPersons,
    vehicles,
    complaints,
    agents,
    geoFacilities,
    snicsDossiers,
    snicsInvestigations,
    snicsWarrants,
    snicsBorderChecks,
    snicsExchanges,
    anrSecureNotes,
    suspectTracks,
    managedAccounts,
  ]);

  const queueItems = reports.slice(0, 4);
  const availableUnit = patrolUnits.find((u) => u.status === 'dispo') ?? patrolUnits[0];

  const getStatusColor = (statusLabel: string, statusKey: string) => {
    if (statusKey === 'attente') return 'text-sos-red';
    if (statusLabel.includes('Patrouille')) return 'text-warning';
    if (statusKey === 'cloturee') return 'text-success';
    return 'text-info';
  };

  const superAdminModulesGrid: Array<{
    tab: SnicsTabId;
    title: string;
    metric: string;
    subtext: string;
    icon: string;
    toneClass: string;
  }> = [
    {
      tab: 'dossiers',
      title: 'Base Dossiers Criminels',
      metric: `${snicsDossiers.length}`,
      subtext: 'Fiches, statuts, preuves & scellés',
      icon: 'folder_shared',
      toneClass: 'text-light-primary bg-light-secondary-container',
    },
    {
      tab: 'investigations',
      title: 'Enquêtes Nationales',
      metric: `${activeInvestigationsCount} / ${snicsInvestigations.length}`,
      subtext: 'OPJ, chronologie, demandes DGM/ANR',
      icon: 'policy',
      toneClass: 'text-info bg-info-container',
    },
    {
      tab: 'registries',
      title: 'Mandats, Condamnés & DGM',
      metric: `${activeWarrantsCount} actif(s)`,
      subtext: `${snicsConvictions.length} condamnation(s) · ${snicsBorderChecks.length} contrôle(s)`,
      icon: 'gavel',
      toneClass: 'text-sos-red bg-sos-container',
    },
    {
      tab: 'exchanges',
      title: 'Échanges PNC–DGM–ANR',
      metric: `${snicsExchanges.length}`,
      subtext: `${pendingExchangesCount} en attente · ${snicsUnconfirmedIntel.length} isolés`,
      icon: 'swap_horiz',
      toneClass: 'text-warning bg-warning-container',
    },
    {
      tab: 'ai_center',
      title: 'Assistant IA',
      metric: 'Actif',
      subtext: 'Chat Gemini & analyse PV/CSV/JSON',
      icon: 'auto_awesome',
      toneClass: 'text-light-primary bg-light-secondary-container',
    },
    {
      tab: 'specialized_security',
      title: 'Registres & Sécurité',
      metric: `${snicsSpecializedRecords.length}`,
      subtext: `${snicsAccessAudits.length} traces · 7 registres`,
      icon: 'shield_lock',
      toneClass: 'text-success bg-success-container',
    },
  ];

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      {/* Top Bar */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          {isSuperAdmin ? 'SICS ADMIN — Vue Globale' : 'PNC COMMAND'}
        </h1>

        <div className="flex items-center gap-3">
          <div className="relative">
            <label className="relative flex items-center">
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher partout (mots, plaques, lieux, IA, chat...)"
                className="w-72 min-h-10 pl-9 pr-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>
            {searchQuery.trim().length > 0 && (
              <div className="absolute right-0 mt-1.5 w-96 bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-lg z-30 overflow-hidden max-h-96 overflow-y-auto">
                {searchResults.length > 0 ? (
                  <ul className="divide-y divide-light-outline-variant">
                    {searchResults.map((res) => (
                      <li key={res.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            navigate(res.targetScreen, res.opts);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-light-surface-container-low transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-headline text-title-sm text-light-on-surface truncate">
                              {res.title}
                            </p>
                            <span className="font-label text-[11px] text-light-primary shrink-0">
                              {res.category}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                            {res.subtitle}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-3.5 py-3 font-body text-body-sm text-light-on-surface-variant">
                    Aucun résultat pour « {searchQuery} »
                  </p>
                )}
              </div>
            )}
          </div>

          {!isSuperAdmin && (
            <button
              type="button"
              onClick={() => navigate('pnc-liaison')}
              className="min-h-10 px-4 py-2 rounded-md border border-light-primary text-light-primary font-headline text-label-md hover:bg-light-secondary-container transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                policy
              </span>
              <span>Enquêtes &amp; DGM/ANR</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('broadcast')}
            className="min-h-10 px-4 py-2 rounded-md bg-sos-red text-on-sos-red font-headline text-label-md hover:bg-light-error transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              campaign
            </span>
            <span>Diffuser une alerte</span>
          </button>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {/* Global KPI Row */}
        <section
          aria-label="Indicateurs opérationnels"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Citoyens inscrits (App Mobile)
            </span>
            <p className="font-display text-display-lg text-light-primary tabular-nums">
              {registeredCitizensCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Application PNC Citoyen
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Signalements enregistrés
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {totalAlertsCount}
            </p>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Alertes actives
            </span>
            <p className="font-display text-display-lg text-sos-red tabular-nums">
              {activeAlertsCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {sosPendingCount} en attente
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Interventions &amp; Résolution
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {inProgressCount} <span className="text-title-sm text-success">({resolutionRate}%)</span>
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {completedCount} clôturés · {complaints.length} plaintes
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Disparitions &amp; Véhicules
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {activeMissingCount} / {vehicles.length}
            </p>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Opérateurs &amp; Patrouilles
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {activeAgentsCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {activePatrolsCount} patrouilles · {commissariats.length} postes
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Couverture SIG
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {geoFacilities.length}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {new Set(geoFacilities.map((f) => f.provinceCode)).size} / 26 provinces RDC
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Plaintes &amp; Avis publiés
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {complaints.length} / {officialAlerts.length}
            </p>
          </article>
        </section>

        {/* SUPER-ADMIN 4-PLATFORM GLOBAL SUPERVISION + 6 SNICS MODULES */}
        {isSuperAdmin && (
          <>
            <section
              aria-label="Vue globale des 4 plateformes"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Supervision des 4 Plateformes
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('sics-accounts')}
                    className="min-h-9 px-3.5 py-1.5 rounded-md bg-brand-navy text-on-brand-navy font-label text-label-md hover:opacity-95 whitespace-nowrap"
                  >
                    Comptes
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('sics-logs')}
                    className="min-h-9 px-3.5 py-1.5 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap tabular-nums"
                  >
                    Journaux ({connectionLogs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('sics-mobile-hub')}
                    className="min-h-9 px-3.5 py-1.5 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                  >
                    Hub Mobile
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-title-sm text-light-on-surface">
                      1. PNC COMMAND
                    </span>
                    <p className="font-display text-headline-md text-light-on-surface tabular-nums">
                      {activeInvestigationsCount} enquête(s) · {activeAlertsCount} SOS
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('pnc-liaison')}
                    className="w-fit px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Ouvrir PNC Enquêtes
                  </button>
                </div>

                <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-title-sm text-light-on-surface">
                      2. DGM CONNECT
                    </span>
                    <p className="font-display text-headline-md text-light-on-surface tabular-nums">
                      {dgmPendingCount} req. · {snicsBorderChecks.length} contrôle(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('dgm-dashboard')}
                    className="w-fit px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Superviser DGM
                  </button>
                </div>

                <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-title-sm text-light-on-surface">
                      3. ANR CONNECT
                    </span>
                    <p className="font-display text-headline-md text-light-on-surface tabular-nums">
                      {anrPendingCount} demande(s) · {anrSecureNotes.length} note(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('anr-dashboard')}
                    className="w-fit px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Superviser ANR
                  </button>
                </div>

                <div className="rounded-md border border-brand-navy bg-brand-navy text-on-brand-navy p-4 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-title-sm">4. SICS ADMIN</span>
                    <p className="font-display text-headline-md tabular-nums">
                      {managedAccounts.length} compte(s) · {failedLoginsCount} alerte(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('sics-accounts')}
                    className="w-fit px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Gérer les accès
                  </button>
                </div>
              </div>
            </section>

            <section
              aria-label="Modules Super-Admin"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Modules Nationaux SNICS
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('snics', { snicsTab: 'overview' })}
                  className="min-h-9 px-3.5 py-1.5 rounded-md bg-brand-navy text-on-brand-navy font-label text-label-md hover:opacity-95"
                >
                  Vue SNICS
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {superAdminModulesGrid.map((mod) => (
                  <button
                    key={mod.tab}
                    type="button"
                    onClick={() => navigate('snics', { snicsTab: mod.tab })}
                    className="text-left rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 hover:border-light-primary hover:bg-light-surface-container-lowest transition-colors flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-title-sm text-light-on-surface">
                        {mod.title}
                      </span>
                      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                        {mod.icon}
                      </span>
                    </div>
                    <p className="font-display text-headline-md text-light-on-surface tabular-nums">
                      {mod.metric}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {mod.subtext}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {/* Live Operations Summary + Priority Queue */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Situation SIG (26 Provinces)
              </h2>
              <button
                type="button"
                onClick={() => navigate('map')}
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  map
                </span>
                <span>Carte nationale</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Sites vérifiés
                </span>
                <span className="font-display text-headline-md text-success tabular-nums">
                  {geoFacilities.filter((f) => f.verificationStatus === 'verifie').length}
                </span>
              </div>
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  À vérifier
                </span>
                <span className="font-display text-headline-md text-warning tabular-nums">
                  {geoFacilities.filter((f) => f.verificationStatus === 'a_verifier').length}
                </span>
              </div>
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Provinces couvertes
                </span>
                <span className="font-display text-headline-md text-light-primary tabular-nums">
                  {new Set(geoFacilities.map((f) => f.provinceCode)).size} / 26
                </span>
              </div>
            </div>

            {reports.length === 0 ? (
              <div className="rounded-md border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Aucun signalement SOS.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('reports')}
                  className="px-4 py-2 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container"
                >
                  Ouvrir Signalements
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <h3 className="font-label text-label-md text-light-on-surface-variant">
                  Derniers points GPS
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {reports.slice(0, 4).map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => navigate('alert-detail', { alertRef: rep.reference })}
                      className="text-left rounded-md border border-light-outline-variant p-3 hover:bg-light-surface-container-low transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-mono-md text-light-primary">
                          {rep.reference}
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          {rep.provinceCode}
                        </span>
                      </div>
                      <p className="font-headline text-title-sm text-light-on-surface truncate">
                        {rep.typeLabel} — {rep.commune}
                      </p>
                      <p className="font-mono text-label-sm text-light-on-surface-variant truncate">
                        {rep.gps || rep.location}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Priority Dispatch Queue */}
          <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                File prioritaire
              </h2>
              <button
                type="button"
                onClick={() => navigate('reports')}
                className="font-label text-label-md text-light-primary-container hover:underline whitespace-nowrap"
              >
                Tout voir
              </button>
            </div>

            {queueItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center border border-dashed border-light-outline-variant rounded-md">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  File vide.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {queueItems.map((item) => {
                  const isAlreadyDispatched =
                    item.statusKey === 'encours' || item.statusKey === 'cloturee';
                  const targetUnitName = availableUnit?.callsign ?? 'Unité de permanence';

                  return (
                    <article
                      key={item.id}
                      className={`rounded-md p-3.5 flex flex-col gap-2.5 border ${
                        item.statusKey === 'attente'
                          ? 'border-sos-red bg-sos-container/30'
                          : 'border-light-outline-variant'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => navigate('alert-detail', { alertRef: item.reference })}
                            className="font-mono text-mono-md text-light-on-surface hover:text-light-primary-container hover:underline tabular-nums text-left"
                          >
                            {item.reference}
                          </button>
                          <h3 className="font-headline text-title-sm text-light-on-surface">
                            {item.typeLabel} — {item.commune}
                          </h3>
                        </div>
                        <span
                          className={`font-label text-label-sm shrink-0 ${getStatusColor(
                            item.statusLabel,
                            item.statusKey
                          )}`}
                        >
                          {item.statusLabel}
                        </span>
                      </div>

                      <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {item.location} · {item.dateTime}
                      </p>

                      <button
                        type="button"
                        disabled={isAlreadyDispatched}
                        onClick={() =>
                          void dispatchPatrolFromDashboard(item.reference, targetUnitName)
                        }
                        className={`w-full min-h-10 px-4 py-2 rounded-md font-headline text-label-md transition-colors ${
                          isAlreadyDispatched
                            ? 'bg-success-container text-on-success-container cursor-default'
                            : 'bg-light-primary-container text-light-on-primary-container hover:bg-light-primary'
                        }`}
                      >
                        {isAlreadyDispatched
                          ? item.assignedUnit
                            ? `Assignée : ${item.assignedUnit}`
                            : 'Patrouille assignée'
                          : `Assigner ${targetUnitName}`}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Analytics & Operator Activity */}
        <section
          aria-label="Analyses et activité récente"
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          <article className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Répartition des états
              </h2>
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {totalAlertsCount} dossier(s)
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {statusDistribution.map((row) => (
                <div key={row.label} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-light-on-surface">{row.label}</span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                      {row.count} ({row.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
                    <div
                      className={`h-full ${row.colorClass} rounded-full transition-all`}
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="lg:col-span-3 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-light-on-surface">Par catégorie</h2>
            {categoryBreakdown.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Aucune donnée.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {categoryBreakdown.map((cat) => (
                  <div key={cat.label} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-body text-body-sm text-light-on-surface truncate">
                        {cat.label}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                        {cat.percent}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                      <div
                        className={`h-full ${cat.colorClass} rounded-full`}
                        style={{ width: `${cat.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>

          <article className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                {isSuperAdmin ? 'Journal unifié' : 'Activité récente'}
              </h2>
              <button
                type="button"
                onClick={() =>
                  navigate(isSuperAdmin ? 'sics-logs' : 'settings', {
                    snicsTab: 'specialized_security',
                  })
                }
                className="font-label text-label-sm text-light-primary-container hover:underline"
              >
                Journal
              </button>
            </div>
            {activities.length === 0 && (!isSuperAdmin || snicsAccessAudits.length === 0) ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Aucune écriture enregistrée.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {isSuperAdmin &&
                  snicsAccessAudits.slice(0, 2).map((aud) => (
                    <div key={aud.id} className="border-b border-light-outline-variant pb-2">
                      <p className="font-body text-body-sm text-light-on-surface">
                        [{aud.institution}] {aud.action} {aud.targetRef ? `(${aud.targetRef})` : ''}
                      </p>
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                        {aud.timestamp}
                      </span>
                    </div>
                  ))}
                {activities.slice(0, isSuperAdmin ? 3 : 4).map((act) => (
                  <div key={act.id} className="border-b border-light-outline-variant pb-2 last:border-b-0">
                    <p className="font-body text-body-sm text-light-on-surface">{act.text}</p>
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      {act.timeLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      </main>
    </div>
  );
};
