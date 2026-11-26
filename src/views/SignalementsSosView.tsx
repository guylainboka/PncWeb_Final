import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';
import { DRC_26_PROVINCES } from '../data/drcGeoCatalog';
import type { ReportStatusKey } from '../types/pnc';

type FilterTab = 'all' | ReportStatusKey;

export const SignalementsSosView: React.FC = () => {
  const { reports, navigate, updateReportStatus, createReport, commissariats } = usePnc();
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [typeLabel, setTypeLabel] = useState('Alerte SOS');
  const [isSos, setIsSos] = useState(true);
  const [provinceCode, setProvinceCode] = useState('CD10');
  const [commune, setCommune] = useState('');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState<'Critique' | 'Élevée' | 'Normale'>('Critique');
  const [reporter, setReporter] = useState('');
  const [gps, setGps] = useState('');
  const [nearestStation, setNearestStation] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredReports = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return reports.filter((r) => {
      const matchesStatus = activeTab === 'all' || r.statusKey === activeTab;
      const matchesQuery =
        !q ||
        r.reference.toLowerCase().includes(q) ||
        r.typeLabel.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        r.statusLabel.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [reports, activeTab, searchQuery]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commune.trim() || !location.trim() || !description.trim()) return;
    setSaving(true);
    try {
      await createReport({
        typeLabel: typeLabel.trim(),
        isSos,
        provinceCode,
        commune: commune.trim(),
        location: location.trim(),
        priority,
        reporter: reporter.trim() || 'Signalement citoyen',
        gps: gps.trim(),
        nearestStation:
          nearestStation.trim() || commissariats[0]?.name || 'Commissariat territorial compétent',
        description: description.trim(),
      });
      setCommune('');
      setLocation('');
      setReporter('');
      setGps('');
      setNearestStation('');
      setDescription('');
      setShowCreateForm(false);
    } finally {
      setSaving(false);
    }
  };

  const badgeClassFor = (statusKey: ReportStatusKey, label: string) => {
    if (statusKey === 'attente') return 'bg-sos-container text-on-sos-container';
    if (statusKey === 'cloturee') return 'bg-success-container text-on-success-container';
    if (label.includes('Patrouille') || label.includes('Équipe')) {
      return 'bg-warning-container text-on-warning-container';
    }
    return 'bg-info-container text-on-info-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Gestion des Signalements &amp; SOS
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Enregistrement Firestore en temps réel, qualification et affectation des patrouilles
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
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
              placeholder="Rechercher N°, lieu, type..."
              className="w-64 min-h-10 pl-9 pr-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showCreateForm ? 'close' : 'add'}
            </span>
            <span>{showCreateForm ? 'Fermer le formulaire' : 'Nouveau signalement'}</span>
          </button>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-5">
        {showCreateForm && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Enregistrer un signalement réel
            </h2>
            <form
              onSubmit={(e) => void handleCreateSubmit(e)}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Type d&apos;incident
                </span>
                <input
                  type="text"
                  required
                  value={typeLabel}
                  onChange={(e) => setTypeLabel(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Province</span>
                <select
                  value={provinceCode}
                  onChange={(e) => setProvinceCode(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                >
                  {DRC_26_PROVINCES.map((p) => (
                    <option key={p.pcode} value={p.pcode}>
                      {p.pcode} — {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Commune / Territoire
                </span>
                <input
                  type="text"
                  required
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  placeholder="Ex. Gombe"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Adresse / Lieu précis
                </span>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ex. Avenue Colonel Ebeya"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Coordonnées GPS (optionnel)
                </span>
                <input
                  type="text"
                  value={gps}
                  onChange={(e) => setGps(e.target.value)}
                  placeholder="-4.3039, 15.3081"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-mono text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Priorité</span>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as 'Critique' | 'Élevée' | 'Normale')
                  }
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                >
                  <option value="Critique">Critique</option>
                  <option value="Élevée">Élevée</option>
                  <option value="Normale">Normale</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Déclarant</span>
                <input
                  type="text"
                  value={reporter}
                  onChange={(e) => setReporter(e.target.value)}
                  placeholder="Identité ou canal d'alerte"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Commissariat de rattachement
                </span>
                <input
                  type="text"
                  value={nearestStation}
                  onChange={(e) => setNearestStation(e.target.value)}
                  placeholder={commissariats[0]?.name || 'Commissariat territorial'}
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>

              <label className="flex items-center gap-2 pt-6 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSos}
                  onChange={(e) => setIsSos(e.target.checked)}
                />
                <span className="font-label text-label-md text-sos-red">
                  Marquer comme alerte SOS urgente
                </span>
              </label>

              <label className="flex flex-col gap-1 md:col-span-2 lg:col-span-3">
                <span className="font-label text-label-sm text-light-on-surface">
                  Description factuelle
                </span>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Décrivez les faits signalés..."
                  className="p-3 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </label>

              <div className="md:col-span-2 lg:col-span-3 flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-10 px-5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary disabled:opacity-60"
                >
                  {saving ? 'Enregistrement...' : 'Enregistrer dans Firestore'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtrer par statut">
          {(
            [
              { key: 'all', label: `Tous (${reports.length})` },
              { key: 'attente', label: 'En attente' },
              { key: 'encours', label: 'En cours' },
              { key: 'cloturee', label: 'Clôturés' },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 rounded-full font-label text-label-md transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Data Table */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Référence
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Type d&apos;incident
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Commune / Lieu
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Date &amp; Heure
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Statut
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                    Contrôle
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredReports.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                    >
                      Aucun signalement enregistré pour le moment. Utilisez « Nouveau signalement »
                      pour enregistrer une alerte réelle dans Firestore.
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((row) => (
                    <tr key={row.id} className="hover:bg-light-surface-container-low/50">
                      <td className="px-4 py-3.5 font-mono text-mono-md tabular-nums">
                        <button
                          type="button"
                          onClick={() => navigate('alert-detail', { alertRef: row.reference })}
                          className="text-light-primary underline hover:text-light-primary-container"
                        >
                          {row.reference}
                        </button>
                      </td>
                      <td
                        className={`px-4 py-3.5 font-body text-body-md ${
                          row.isSos && row.statusKey === 'attente'
                            ? 'text-sos-red font-semibold'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {row.typeLabel}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                        {row.location}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {row.dateTime}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${badgeClassFor(
                            row.statusKey,
                            row.statusLabel
                          )}`}
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <select
                          aria-label={`Changer le statut de ${row.reference}`}
                          value={row.statusKey}
                          onChange={(e) =>
                            void updateReportStatus(
                              row.reference,
                              e.target.value as ReportStatusKey
                            )
                          }
                          className="rounded-md border border-light-outline-variant text-body-sm py-1.5 px-2.5 bg-light-surface-container-lowest text-light-on-surface"
                        >
                          <option value="attente">En attente</option>
                          <option value="encours">
                            {row.statusKey === 'encours' && row.statusLabel !== 'Patrouille en route'
                              ? row.statusLabel
                              : 'Patrouille en route'}
                          </option>
                          <option value="cloturee">Clôturée</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
