import React, { useState } from 'react';
import { usePnc } from '../context/PncContext';

export const AlertDetailView: React.FC = () => {
  const {
    reports,
    patrolUnits,
    selectedAlertRef,
    navigate,
    qualifyAlert,
    addAlertObservation,
    createMission,
  } = usePnc();

  const alert =
    reports.find((r) => r.reference === selectedAlertRef) ?? reports[0];

  const [selectedTeam, setSelectedTeam] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [obsInput, setObsInput] = useState('');

  if (!alert) {
    return (
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Dossier d&apos;alerte
          </h1>
          <button
            type="button"
            onClick={() => navigate('reports')}
            className="min-h-10 px-4 py-2 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
          >
            Retour aux signalements
          </button>
        </header>
        <main className="p-6">
          <div className="bg-light-surface-container-lowest border border-dashed border-light-outline-variant rounded-md p-8 text-center flex flex-col items-center gap-3">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Aucun signalement sélectionné ou enregistré dans Firestore.
            </p>
            <button
              type="button"
              onClick={() => navigate('reports')}
              className="px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md"
            >
              Ouvrir les signalements
            </button>
          </div>
        </main>
      </div>
    );
  }

  const effectiveTeam = selectedTeam || patrolUnits[0]?.callsign || '';

  const statusBadgeStyle = () => {
    if (alert.statusKey === 'cloturee') return 'bg-success-container text-on-success-container';
    if (alert.statusLabel.includes('Confirmée')) return 'bg-sos-container text-on-sos-container';
    if (alert.statusLabel.includes('Vérifiée')) return 'bg-info-container text-on-info-container';
    if (alert.statusLabel.includes('Rejetée')) {
      return 'bg-light-surface-container-high text-light-on-surface-variant';
    }
    return 'bg-warning-container text-on-warning-container';
  };

  const handleObsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsInput.trim()) return;
    addAlertObservation(alert.reference, obsInput.trim());
    setObsInput('');
  };

  const handleDispatchTeam = async () => {
    if (!effectiveTeam.trim()) return;
    await qualifyAlert(
      alert.reference,
      'Équipe affectée',
      'encours',
      `Mission assignée à : ${effectiveTeam}`
    );
    await createMission(alert.reference, effectiveTeam, alert.location);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      {/* Contextual Detail Header */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('reports')}
            className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low flex items-center gap-1.5 font-label text-label-md whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Centre des alertes</span>
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-headline text-headline-md text-light-on-surface font-mono tabular-nums">
                {alert.reference}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-sos-red text-on-sos-red font-label text-label-sm">
                Priorité {alert.priority}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusBadgeStyle()}`}>
                {alert.statusLabel === 'En attente'
                  ? 'En attente de vérification'
                  : alert.statusLabel}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Reçue le {alert.dateTime.replace(' - ', ' à ')} — {alert.location}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            void qualifyAlert(
              alert.reference,
              'Dossier clôturé',
              'cloturee',
              'Dossier clôturé par le centre de contrôle.'
            )
          }
          className="min-h-10 px-4 py-2 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
        >
          Clôturer le dossier
        </button>
      </header>

      <main className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Alert Metadata, Description & Evidence */}
        <section className="lg:col-span-7 flex flex-col gap-5">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Informations de l&apos;alerte
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-light-surface-container-low rounded-md p-3">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Catégorie
                </span>
                <span className="font-headline text-title-sm text-sos-red">
                  {alert.typeLabel}
                </span>
              </div>
              <div className="bg-light-surface-container-low rounded-md p-3">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Déclarant &amp; Confidentialité
                </span>
                <span className="font-headline text-title-sm text-light-on-surface">
                  {alert.reporter}
                </span>
              </div>
              <div className="bg-light-surface-container-low rounded-md p-3">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Coordonnées GPS
                </span>
                <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                  {alert.gps || 'Non transmises'}
                </span>
              </div>
              <div className="bg-light-surface-container-low rounded-md p-3">
                <span className="font-label text-label-sm text-light-on-surface-variant block">
                  Commissariat le plus proche
                </span>
                <span className="font-headline text-title-sm text-light-on-surface">
                  {alert.nearestStation || 'Non déterminé'}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Description de la situation
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {alert.description}
              </p>
            </div>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Pièces jointes &amp; Télémétrie
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border border-light-outline-variant rounded-md p-3.5 flex items-center gap-3">
                <span className="w-10 h-10 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    mic
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="font-headline text-title-sm text-light-on-surface">
                    Capture audio ambiante
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {alert.audioDuration ?? 'Aucune piste jointe'}
                  </p>
                </div>
              </div>
              <div className="border border-light-outline-variant rounded-md p-3.5 flex items-center gap-3">
                <span className="w-10 h-10 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    location_on
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="font-headline text-title-sm text-light-on-surface">
                    Coordonnées GPS
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {alert.gps ? 'Position enregistrée' : 'Saisie manuelle uniquement'}
                  </p>
                </div>
              </div>
            </div>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Journal d&apos;observations opérateur
            </h2>
            <div className="flex flex-col gap-2">
              {alert.observations.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Aucune observation saisie pour ce dossier.
                </p>
              ) : (
                alert.observations.map((obs) => (
                  <div key={obs.id} className="bg-light-surface-container-low rounded-md p-3">
                    <p className="font-body text-body-sm text-light-on-surface">{obs.text}</p>
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      {obs.timestamp} — {obs.author}
                    </span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleObsSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                required
                value={obsInput}
                onChange={(e) => setObsInput(e.target.value)}
                placeholder="Ajouter une observation au dossier..."
                className="flex-1 min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary transition-colors whitespace-nowrap"
              >
                Ajouter
              </button>
            </form>
          </article>
        </section>

        {/* Right: Operator Decision & Dispatch Actions */}
        <section className="lg:col-span-5 flex flex-col gap-5">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Qualification &amp; Traitement
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  void qualifyAlert(
                    alert.reference,
                    'Vérifiée par opérateur',
                    'encours',
                    'Alerte vérifiée par le centre de contrôle.'
                  )
                }
                className="min-h-10 px-4 py-2 rounded-md bg-info-container text-on-info-container font-headline text-label-md hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  fact_check
                </span>
                <span>Vérifier</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void qualifyAlert(
                    alert.reference,
                    'Confirmée — Intervention requise',
                    'encours',
                    'Incident confirmé comme prioritaire.'
                  )
                }
                className="min-h-10 px-4 py-2 rounded-md bg-success-container text-on-success-container font-headline text-label-md hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  check_circle
                </span>
                <span>Confirmer</span>
              </button>
            </div>

            <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Affecter une équipe d&apos;intervention
                </span>
                {patrolUnits.length > 0 ? (
                  <select
                    value={effectiveTeam}
                    onChange={(e) => setSelectedTeam(e.target.value)}
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                  >
                    {patrolUnits.map((u) => (
                      <option key={u.id} value={u.callsign}>
                        {u.callsign} — {u.sector} ({u.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={selectedTeam}
                    onChange={(e) => setSelectedTeam(e.target.value)}
                    placeholder="Indicatif unité ou patrouille"
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                  />
                )}
              </label>
              <button
                type="button"
                disabled={!effectiveTeam.trim()}
                onClick={() => void handleDispatchTeam()}
                className="w-full min-h-12 px-4 py-2.5 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-lg hover:bg-light-primary transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  local_police
                </span>
                <span>Affecter l&apos;équipe sélectionnée</span>
              </button>
            </div>

            <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-2.5">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Rejeter l&apos;alerte avec motif
                </span>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Motif de rejet ou fausse alerte..."
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const reason = rejectReason.trim() || 'Motif non précisé';
                  void qualifyAlert(
                    alert.reference,
                    'Rejetée',
                    'cloturee',
                    `Alerte rejetée : ${reason}`
                  );
                  setRejectReason('');
                }}
                className="w-full min-h-10 px-4 py-2 rounded-md bg-sos-container text-on-sos-container font-headline text-label-md hover:opacity-90 transition-opacity"
              >
                Rejeter le signalement
              </button>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
};
