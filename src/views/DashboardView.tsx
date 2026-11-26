import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';

export const DashboardView: React.FC = () => {
  const {
    reports,
    agents,
    patrolUnits,
    commissariats,
    activities,
    geoFacilities,
    activeClearance,
    navigate,
    dispatchPatrolFromDashboard,
  } = usePnc();

  const [searchQuery, setSearchQuery] = useState('');

  const totalAlertsCount = reports.length;
  const sosPendingCount = reports.filter((r) => r.statusKey === 'attente').length;
  const activeAlertsCount = reports.filter((r) => r.statusKey !== 'cloturee').length;
  const inProgressCount = reports.filter((r) => r.statusKey === 'encours').length;
  const completedCount = reports.filter((r) => r.statusKey === 'cloturee').length;
  const activeAgentsCount = agents.filter((a) => a.active).length;
  const activePatrolsCount = patrolUnits.filter((u) => u.status !== 'pause').length;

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
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matchingReports = reports
      .filter(
        (r) =>
          r.reference.toLowerCase().includes(q) ||
          r.typeLabel.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q)
      )
      .map((r) => ({
        id: r.id,
        title: `${r.reference} — ${r.typeLabel}`,
        subtitle: r.location,
        action: () => navigate('alert-detail', { alertRef: r.reference }),
      }));
    const matchingAgents = agents
      .filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.matricule.toLowerCase().includes(q) ||
          a.stationAndRole.toLowerCase().includes(q)
      )
      .map((a) => ({
        id: a.id,
        title: `${a.matricule} — ${a.name}`,
        subtitle: a.stationAndRole,
        action: () => navigate('agents'),
      }));
    return [...matchingReports, ...matchingAgents].slice(0, 6);
  }, [searchQuery, reports, agents, navigate]);

  const queueItems = reports.slice(0, 4);
  const availableUnit = patrolUnits.find((u) => u.status === 'dispo') ?? patrolUnits[0];

  const getBadgeStyle = (statusLabel: string, statusKey: string) => {
    if (statusKey === 'attente') return 'bg-sos-container text-on-sos-container';
    if (statusLabel.includes('Patrouille')) return 'bg-warning-container text-on-warning-container';
    if (statusKey === 'cloturee') return 'bg-success-container text-on-success-container';
    return 'bg-info-container text-on-info-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      {/* Top Bar */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Tableau de bord &amp; Dispatching
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Données temps réel Firestore — {activeClearance.label}
          </p>
        </div>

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
                placeholder="Rechercher alerte, opérateur..."
                className="w-60 min-h-10 pl-9 pr-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>
            {searchQuery.trim().length > 0 && (
              <div className="absolute right-0 mt-1.5 w-80 bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-lg z-30 overflow-hidden">
                {searchResults.length > 0 ? (
                  <ul className="divide-y divide-light-outline-variant">
                    {searchResults.map((res) => (
                      <li key={res.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            res.action();
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-light-surface-container-low transition-colors"
                        >
                          <p className="font-headline text-title-sm text-light-on-surface truncate">
                            {res.title}
                          </p>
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

          <button
            type="button"
            onClick={() => navigate('reports')}
            aria-label="Notifications"
            className="relative min-h-10 w-10 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              notifications
            </span>
            {sosPendingCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-sos-red" />
            )}
          </button>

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
        {/* KPI Row — Strictly computed from real Firestore collections */}
        <section aria-label="Indicateurs clés" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Total des signalements enregistrés
              </span>
              <span className="w-8 h-8 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  report
                </span>
              </span>
            </div>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {totalAlertsCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Synchronisé avec Firestore
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Alertes actives non clôturées
              </span>
              <span className="w-8 h-8 rounded-full bg-sos-container text-sos-red flex items-center justify-center">
                <span
                  className="material-symbols-outlined material-symbols-filled text-[18px]"
                  aria-hidden="true"
                >
                  sos
                </span>
              </span>
            </div>
            <p className="font-display text-display-lg text-sos-red tabular-nums">
              {activeAlertsCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Signalements ouverts
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant">
                En attente de triage
              </span>
              <span className="w-8 h-8 rounded-full bg-warning-container text-warning flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  pending_actions
                </span>
              </span>
            </div>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {sosPendingCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Qualification opérateur requise
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Interventions en cours
              </span>
              <span className="w-8 h-8 rounded-full bg-info-container text-info flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  directions_car
                </span>
              </span>
            </div>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {inProgressCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Équipes engagées
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Dossiers clôturés
              </span>
              <span className="w-8 h-8 rounded-full bg-success-container text-success flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  task_alt
                </span>
              </span>
            </div>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {completedCount}
            </p>
            <span className="font-body text-body-sm text-success">
              {resolutionRate}% de résolution
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Opérateurs &amp; Dispositif réel
              </span>
              <span className="w-8 h-8 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  local_police
                </span>
              </span>
            </div>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {activeAgentsCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {activePatrolsCount} patrouilles · {commissariats.length} postes vérifiés ·{' '}
              {geoFacilities.length} lieux SIG
            </span>
          </article>
        </section>

        {/* Live Operations Summary + Priority Queue */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Real Geospatial & Operational Overview */}
          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Situation opérationnelle &amp; Référentiel SIG
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Accès direct à la carte nationale Leaflet des 26 provinces et aux infrastructures
                  importées
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('map')}
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  map
                </span>
                <span>Ouvrir la carte nationale</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Infrastructures vérifiées
                </span>
                <span className="font-display text-headline-md text-success tabular-nums">
                  {geoFacilities.filter((f) => f.verificationStatus === 'verifie').length}
                </span>
              </div>
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Lieux à vérifier
                </span>
                <span className="font-display text-headline-md text-warning tabular-nums">
                  {geoFacilities.filter((f) => f.verificationStatus === 'a_verifier').length}
                </span>
              </div>
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Provinces couvertes (SIG)
                </span>
                <span className="font-display text-headline-md text-light-primary tabular-nums">
                  {new Set(geoFacilities.map((f) => f.provinceCode)).size} / 26
                </span>
              </div>
            </div>

            {reports.length === 0 ? (
              <div className="rounded-md border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Aucun signalement SOS enregistré dans Firestore pour le moment.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('reports')}
                  className="px-4 py-2 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container"
                >
                  Enregistrer un signalement réel
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <h3 className="font-label text-label-md text-light-on-surface-variant">
                  Derniers points GPS signalés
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
                File d&apos;intervention prioritaire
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
                  La file d&apos;intervention est vide. Les nouveaux signalements enregistrés
                  apparaîtront ici en temps réel.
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
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${getBadgeStyle(
                            item.statusLabel,
                            item.statusKey
                          )}`}
                        >
                          {item.statusLabel}
                        </span>
                      </div>

                      <p className="font-body text-body-sm text-light-on-surface-variant">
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
          {/* Real Status Distribution */}
          <article className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Répartition des états (Temps réel)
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

          {/* Breakdown by Category */}
          <article className="lg:col-span-3 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-light-on-surface">Par catégorie</h2>
            {categoryBreakdown.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Aucune donnée enregistrée.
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

          {/* Recent Operator Activity */}
          <article className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Activité des opérateurs
              </h2>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="font-label text-label-sm text-light-primary-container hover:underline"
              >
                Journal
              </button>
            </div>
            {activities.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Aucune écriture d&apos;audit enregistrée pour le moment.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {activities.slice(0, 4).map((act) => (
                  <div key={act.id} className="border-l-2 border-light-primary-container pl-3">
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
