import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';

function formatFc(amount: number): string {
  return amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FC';
}

export const AmendesStatistiquesView: React.FC = () => {
  const { fines, reports, collectedBaseFc, createFine, markFinePaid } = usePnc();
  const [plate, setPlate] = useState('');
  const [offense, setOffense] = useState('');
  const [amountFc, setAmountFc] = useState('');
  const [saving, setSaving] = useState(false);

  const unpaidCount = fines.filter((f) => !f.paid).length;
  const closedReportsCount = reports.filter((r) => r.statusKey === 'cloturee').length;
  const resolutionRate =
    reports.length > 0 ? Math.round((closedReportsCount / reports.length) * 100) : 0;

  const incidentsByCommune = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rep of reports) {
      const name = rep.commune || 'Non précisée';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const maxCount = sorted[0]?.[1] ?? 1;
    return sorted.map(([name, count]) => ({
      name,
      count,
      percent: Math.round((count / maxCount) * 100),
    }));
  }, [reports]);

  const handleCreateFine = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountFc);
    if (!plate.trim() || !offense.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }
    setSaving(true);
    try {
      await createFine({
        plate: plate.trim(),
        offense: offense.trim(),
        amountFc: numericAmount,
      });
      setPlate('');
      setOffense('');
      setAmountFc('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Amendes &amp; Statistiques
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Contraventions réelles enregistrées dans Firestore et statistiques calculées en direct
          </p>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {/* Summary Metrics */}
        <section
          aria-label="Indicateurs financiers et statistiques"
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Amendes encaissées
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {formatFc(collectedBaseFc)}
            </p>
            <span className="font-body text-body-sm text-success">
              {fines.filter((f) => f.paid).length} amende(s) payée(s)
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Contraventions en attente
            </span>
            <p className="font-display text-display-lg text-sos-red tabular-nums">
              {unpaidCount}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Total enregistré : {fines.length}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Taux de clôture des signalements
            </span>
            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
              {resolutionRate} %
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {closedReportsCount} clôturé(s) sur {reports.length}
            </span>
          </article>
        </section>

        {/* Bottom Grid: Fines Table + Creation & Commune Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Suivi des contraventions
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      N° Amende
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Plaque
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Infraction
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Montant
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Statut
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Validation
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {fines.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        Aucune contravention enregistrée dans Firestore pour le moment.
                      </td>
                    </tr>
                  ) : (
                    fines.map((fine) => (
                      <tr key={fine.id}>
                        <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface tabular-nums">
                          {fine.reference}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface">
                          {fine.plate}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-sm text-light-on-surface-variant">
                          {fine.offense || '—'}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface tabular-nums">
                          {formatFc(fine.amountFc)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${
                              fine.paid
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {fine.statusLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {fine.paid ? (
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              Confirmée
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void markFinePaid(fine.id)}
                              className="whitespace-nowrap px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:bg-light-primary transition-colors"
                            >
                              Marquer payée
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="lg:col-span-4 flex flex-col gap-5">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Émettre une contravention
              </h2>
              <form onSubmit={(e) => void handleCreateFine(e)} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Plaque d&apos;immatriculation
                  </span>
                  <input
                    type="text"
                    required
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    placeholder="Ex. 1234AB01"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-mono text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Motif de l&apos;infraction
                  </span>
                  <input
                    type="text"
                    required
                    value={offense}
                    onChange={(e) => setOffense(e.target.value)}
                    placeholder="Ex. Stationnement gênant"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Montant (FC)
                  </span>
                  <input
                    type="number"
                    min={1000}
                    step={500}
                    required
                    value={amountFc}
                    onChange={(e) => setAmountFc(e.target.value)}
                    placeholder="Ex. 50000"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-mono text-body-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary disabled:opacity-60"
                >
                  {saving ? 'Enregistrement...' : 'Enregistrer la contravention'}
                </button>
              </form>
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Signalements par commune
              </h2>
              {incidentsByCommune.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Aucun signalement enregistré pour calculer la répartition territoriale.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {incidentsByCommune.map((comm) => (
                    <div key={comm.name} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md text-light-on-surface">
                          {comm.name}
                        </span>
                        <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                          {comm.count}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                        <div
                          className="h-full bg-light-primary-container rounded-full"
                          style={{ width: `${comm.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};
