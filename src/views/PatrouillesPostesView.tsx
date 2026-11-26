import React, { useState } from 'react';
import { usePnc } from '../context/PncContext';
import type { UnitStatus } from '../types/pnc';

export const PatrouillesPostesView: React.FC = () => {
  const { commissariats, patrolUnits, createPatrolUnit, updatePatrolUnitStatus, navigate } =
    usePnc();
  const [callsign, setCallsign] = useState('');
  const [leader, setLeader] = useState('');
  const [sector, setSector] = useState('');
  const [saving, setSaving] = useState(false);

  const getActivePatrolsCount = (sec: string) => {
    return patrolUnits.filter(
      (u) => u.sector.toLowerCase() === sec.toLowerCase() && u.status !== 'pause'
    ).length;
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callsign.trim() || !leader.trim() || !sector.trim()) return;
    setSaving(true);
    try {
      await createPatrolUnit(callsign.trim(), leader.trim(), sector.trim());
      setCallsign('');
      setLeader('');
      setSector('');
    } finally {
      setSaving(false);
    }
  };

  const unitBadgeStyle = (status: UnitStatus) => {
    if (status === 'dispo') return 'bg-success-container text-on-success-container';
    if (status === 'inter') return 'bg-warning-container text-on-warning-container';
    return 'bg-light-surface-container text-light-on-surface-variant';
  };

  const unitBadgeLabel = (status: UnitStatus) => {
    if (status === 'dispo') return 'Disponible';
    if (status === 'inter') return 'En intervention';
    return 'Hors service';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Patrouilles &amp; Commissariats
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Postes vérifiés issus du référentiel Firestore et unités mobiles actives
          </p>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {/* Verified Commissariats Grid */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Commissariats officiellement vérifiés ({commissariats.length})
            </h2>
            <button
              type="button"
              onClick={() => navigate('referentiel')}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              Valider dans le référentiel
            </button>
          </div>
          {commissariats.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-dashed border-light-outline-variant rounded-md p-6 text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Aucun commissariat vérifié dans Firestore pour le moment. Importez et validez des
                commissariats dans l&apos;onglet « Référentiel &amp; Import ».
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {commissariats.map((com) => (
                <article
                  key={com.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-9 h-9 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center">
                      <span
                        className="material-symbols-outlined material-symbols-filled text-[18px]"
                        aria-hidden="true"
                      >
                        location_on
                      </span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                      Vérifié
                    </span>
                  </div>
                  <h3 className="font-headline text-title-sm text-light-on-surface">{com.name}</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {com.address || com.sector}
                  </p>
                  <p className="font-label text-label-md text-light-primary-container tabular-nums">
                    {getActivePatrolsCount(com.sector)} patrouille(s) active(s)
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Patrol Units Table + Create Unit Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Unités de patrouille enregistrées
              </h2>
              <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                {patrolUnits.length} unité(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Unité
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Chef de bord
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Secteur
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Intervention liée
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      État
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {patrolUnits.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        Aucune unité de patrouille enregistrée dans Firestore.
                      </td>
                    </tr>
                  ) : (
                    patrolUnits.map((unit) => (
                      <tr key={unit.id}>
                        <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface">
                          {unit.callsign}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                          {unit.leader}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface-variant">
                          {unit.sector}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-body-sm tabular-nums text-light-on-surface-variant">
                          {unit.linkedIntervention}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${unitBadgeStyle(
                              unit.status
                            )}`}
                          >
                            {unitBadgeLabel(unit.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <select
                            aria-label={`Changer l'état de l'unité ${unit.callsign}`}
                            value={unit.status}
                            onChange={(e) =>
                              void updatePatrolUnitStatus(unit.id, e.target.value as UnitStatus)
                            }
                            className="rounded-md border border-light-outline-variant text-body-sm py-1.5 px-2.5 bg-light-surface-container-lowest text-light-on-surface"
                          >
                            <option value="dispo">Disponible</option>
                            <option value="inter">En intervention</option>
                            <option value="pause">Hors service</option>
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Enregistrer une unité de patrouille
            </h2>
            <form onSubmit={(e) => void handleCreateUnit(e)} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Indicatif</span>
                <input
                  type="text"
                  required
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="Ex. ALPHA-01"
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-mono text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Chef de bord
                </span>
                <input
                  type="text"
                  required
                  value={leader}
                  onChange={(e) => setLeader(e.target.value)}
                  placeholder="Nom et grade"
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Commune / Secteur
                </span>
                <input
                  type="text"
                  required
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Ex. Gombe"
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary disabled:opacity-60"
              >
                {saving ? 'Enregistrement...' : "Créer l'unité"}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
