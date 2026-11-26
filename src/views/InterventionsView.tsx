import React, { useState } from 'react';
import { usePnc } from '../context/PncContext';
import { LIFECYCLE_STEPS } from '../data/initialData';

export const InterventionsView: React.FC = () => {
  const {
    missions,
    reports,
    patrolUnits,
    selectedMissionId,
    selectMission,
    advanceMissionStep,
    createMission,
  } = usePnc();

  const activeMission =
    missions.find((m) => m.id === selectedMissionId) ?? missions[0];

  const [alertRef, setAlertRef] = useState('');
  const [team, setTeam] = useState('');
  const [sector, setSector] = useState('');

  const effectiveAlertRef = alertRef || reports[0]?.reference || '';
  const effectiveTeam = team || patrolUnits[0]?.callsign || '';

  const handleCreateMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAlertRef.trim() || !effectiveTeam.trim() || !sector.trim()) return;
    await createMission(effectiveAlertRef.trim(), effectiveTeam.trim(), sector.trim());
    setAlertRef('');
    setSector('');
  };

  const stepBadgeClass = (stepIndex: number) => {
    if (stepIndex >= 8) return 'bg-success-container text-on-success-container';
    if (stepIndex === 6 || stepIndex === 7) return 'bg-warning-container text-on-warning-container';
    return 'bg-info-container text-on-info-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Interventions &amp; Suivi des missions
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Cycle complet d&apos;affectation, suivi terrain et compte rendu de clôture dans
            Firestore
          </p>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {/* 8-Step Lifecycle Bar */}
        {activeMission && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface">
                Cycle de traitement — Mission {activeMission.reference}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Cliquez sur une étape pour mettre à jour l&apos;avancement
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {LIFECYCLE_STEPS.map((step, idx) => {
                const stepNum = idx + 1;
                const isDone = stepNum < activeMission.stepIndex;
                const isCurrent = stepNum === activeMission.stepIndex;

                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => void advanceMissionStep(activeMission.id, stepNum)}
                    className={`px-2 py-1.5 rounded-sm font-label text-label-sm text-center transition-colors ${
                      isCurrent
                        ? 'bg-light-primary-container text-light-on-primary-container'
                        : isDone
                        ? 'bg-success-container text-on-success-container hover:opacity-90'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    {step}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Missions Table */}
          <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Missions enregistrées ({missions.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Mission
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Équipe
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Secteur
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Étape
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {missions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        Aucune mission d&apos;intervention enregistrée dans Firestore pour le moment.
                      </td>
                    </tr>
                  ) : (
                    missions.map((m) => {
                      const isSelected = activeMission?.id === m.id;
                      return (
                        <tr
                          key={m.id}
                          onClick={() => selectMission(m.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-light-surface-container-low'
                              : 'hover:bg-light-surface-container-low/50'
                          }`}
                        >
                          <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface tabular-nums">
                            {m.reference}
                          </td>
                          <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                            {m.team}
                          </td>
                          <td className="px-4 py-3.5 font-body text-body-sm text-light-on-surface-variant">
                            {m.sector}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${stepBadgeClass(
                                m.stepIndex
                              )}`}
                            >
                              {m.stepLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* New Assignment Form */}
          <section className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Nouvelle affectation
            </h2>
            <form onSubmit={(e) => void handleCreateMission(e)} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Référence de l&apos;alerte
                </span>
                {reports.length > 0 ? (
                  <select
                    value={effectiveAlertRef}
                    onChange={(e) => setAlertRef(e.target.value)}
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md text-light-on-surface"
                  >
                    {reports.map((r) => (
                      <option key={r.id} value={r.reference}>
                        {r.reference} — {r.commune}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={alertRef}
                    onChange={(e) => setAlertRef(e.target.value)}
                    placeholder="Référence signalement"
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md text-light-on-surface"
                  />
                )}
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Équipe d&apos;intervention
                </span>
                {patrolUnits.length > 0 ? (
                  <select
                    value={effectiveTeam}
                    onChange={(e) => setTeam(e.target.value)}
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                  >
                    {patrolUnits.map((u) => (
                      <option key={u.id} value={u.callsign}>
                        {u.callsign} — {u.sector}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                    placeholder="Indicatif unité ou chef d'équipe"
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                  />
                )}
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Secteur</span>
                <input
                  type="text"
                  required
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Commune / Axe / Point de repère"
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                />
              </label>

              <button
                type="submit"
                className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors"
              >
                Créer la mission
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
