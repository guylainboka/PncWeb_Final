import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';

type ComplaintFilter = 'all' | 'instruction' | 'traitee';

export const PlaintesConvocationsView: React.FC = () => {
  const { complaints, summonses, createComplaint, updateComplaintStatus, issueSummons } = usePnc();
  const [filter, setFilter] = useState<ComplaintFilter>('all');
  const [complainant, setComplainant] = useState('');
  const [reason, setReason] = useState('');
  const [citizenName, setCitizenName] = useState('');
  const [placeAndDate, setPlaceAndDate] = useState('');

  const pendingCount = complaints.filter((c) => c.status === 'instruction').length;

  const filteredComplaints = useMemo(() => {
    if (filter === 'all') return complaints;
    return complaints.filter((c) => c.status === filter);
  }, [complaints, filter]);

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complainant.trim() || !reason.trim()) return;
    await createComplaint(complainant.trim(), reason.trim());
    setComplainant('');
    setReason('');
  };

  const handleSummonsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!citizenName.trim() || !placeAndDate.trim()) return;
    await issueSummons(citizenName.trim(), placeAndDate.trim());
    setCitizenName('');
    setPlaceAndDate('');
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Plaintes &amp; Convocations
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Instruction des plaintes citoyennes et émission des convocations dans Cloud Firestore
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-md tabular-nums">
            {pendingCount} dossier{pendingCount > 1 ? 's' : ''} à instruire
          </span>
        </div>
      </header>

      <main className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Complaints Creation + Table */}
        <section className="lg:col-span-8 flex flex-col gap-5">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
            <h2 className="font-headline text-title-sm text-light-on-surface mb-3">
              Enregistrer une plainte
            </h2>
            <form
              onSubmit={(e) => void handleComplaintSubmit(e)}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="text"
                required
                value={complainant}
                onChange={(e) => setComplainant(e.target.value)}
                placeholder="Nom du plaignant"
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Motif de la plainte"
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors"
              >
                Enregistrer la plainte
              </button>
            </form>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Plaintes enregistrées
              </h2>
              <div className="flex items-center gap-2">
                {(
                  [
                    { key: 'all', label: 'Toutes' },
                    { key: 'instruction', label: 'En instruction' },
                    { key: 'traitee', label: 'Traitées' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setFilter(btn.key)}
                    className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors whitespace-nowrap ${
                      filter === btn.key
                        ? 'bg-light-primary-container text-light-on-primary-container'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Dossier
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Plaignant
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Motif
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Statut
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Décision
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredComplaints.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        Aucune plainte enregistrée dans Firestore pour le moment.
                      </td>
                    </tr>
                  ) : (
                    filteredComplaints.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface tabular-nums">
                          {c.reference}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                          {c.complainant}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-sm text-light-on-surface-variant">
                          {c.reason}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${
                              c.status === 'traitee'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {c.status === 'traitee' ? 'Traitée' : 'En instruction'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <select
                            aria-label={`Changer le statut de la plainte ${c.reference}`}
                            value={c.status}
                            onChange={(e) =>
                              void updateComplaintStatus(
                                c.id,
                                e.target.value as 'instruction' | 'traitee'
                              )
                            }
                            className="rounded-md border border-light-outline-variant text-body-sm py-1.5 px-2.5 bg-light-surface-container-lowest text-light-on-surface"
                          >
                            <option value="instruction">En instruction</option>
                            <option value="traitee">Traitée</option>
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Right: Issue Summons Form + Active Summonses */}
        <section className="lg:col-span-4 flex flex-col gap-5">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Émettre une convocation
            </h2>
            <form onSubmit={(e) => void handleSummonsSubmit(e)} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Citoyen convoqué
                </span>
                <input
                  type="text"
                  required
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="Nom complet du citoyen"
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Commissariat &amp; Date
                </span>
                <input
                  type="text"
                  required
                  value={placeAndDate}
                  onChange={(e) => setPlaceAndDate(e.target.value)}
                  placeholder="Commissariat — JJ/MM à HHhMM"
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <button
                type="submit"
                className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  send
                </span>
                <span>Envoyer la convocation</span>
              </button>
            </form>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h3 className="font-headline text-title-sm text-light-on-surface">
              Convocations récentes ({summonses.length})
            </h3>
            {summonses.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Aucune convocation émise pour le moment.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {summonses.map((s) => (
                  <article
                    key={s.id}
                    className="border border-light-outline-variant rounded-md p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-headline text-title-sm text-light-on-surface">{s.citizen}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {s.placeAndDate}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                        s.status === 'Confirmée'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-info-container text-on-info-container'
                      }`}
                    >
                      {s.status}
                    </span>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
