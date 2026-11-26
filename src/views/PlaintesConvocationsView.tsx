import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';
import type { Complaint, Summons } from '../types/pnc';
import { isSafeImageSrc, resizeImageFileToDataUrl } from '../utils/imageResize';

type ComplaintFilter = 'all' | 'instruction' | 'convoquee' | 'traitee';

export const PlaintesConvocationsView: React.FC = () => {
  const {
    complaints,
    summonses,
    createComplaint,
    updateComplaintStatus,
    issueSummons,
    updateSummonsStatus,
  } = usePnc();

  const [filter, setFilter] = useState<ComplaintFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);

  // Complaint intake form
  const [complainant, setComplainant] = useState('');
  const [phone, setPhone] = useState('');
  const [commune, setCommune] = useState('Gombe');
  const [category, setCategory] = useState('Atteinte aux biens');
  const [priority, setPriority] = useState<'Urgente' | 'Normale'>('Normale');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Complaint notes editor
  const [noteDraft, setNoteDraft] = useState('');

  // Summons form
  const [citizenName, setCitizenName] = useState('');
  const [placeAndDate, setPlaceAndDate] = useState('');
  const [linkedComplaintRef, setLinkedComplaintRef] = useState('');
  const [summonsNotes, setSummonsNotes] = useState('');

  const pendingCount = complaints.filter((c) => c.status !== 'traitee').length;

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (filter !== 'all' && c.status !== filter) return false;
      if (!q) return true;
      return (
        c.reference.toLowerCase().includes(q) ||
        c.complainant.toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q) ||
        (c.commune ?? '').toLowerCase().includes(q)
      );
    });
  }, [complaints, filter, searchQuery]);

  const activeComplaint = useMemo(
    () =>
      filteredComplaints.find((c) => c.id === selectedComplaintId) ??
      complaints.find((c) => c.id === selectedComplaintId) ??
      null,
    [filteredComplaints, complaints, selectedComplaintId]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 900, 0.8);
      setAttachmentUrl(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Impossible de joindre l'image.");
    }
    e.target.value = '';
  };

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complainant.trim() || !reason.trim()) return;
    await createComplaint({
      complainant: complainant.trim(),
      reason: reason.trim(),
      phone: phone.trim(),
      commune: commune.trim(),
      category,
      priority,
      details: details.trim(),
      attachmentUrl: isSafeImageSrc(attachmentUrl) ? attachmentUrl : '',
    });
    setComplainant('');
    setPhone('');
    setReason('');
    setDetails('');
    setAttachmentUrl('');
  };

  const handleSummonsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!citizenName.trim() || !placeAndDate.trim()) return;
    await issueSummons(
      citizenName.trim(),
      placeAndDate.trim(),
      linkedComplaintRef.trim() || undefined,
      summonsNotes.trim() || undefined
    );
    if (linkedComplaintRef.trim()) {
      const match = complaints.find((c) => c.reference === linkedComplaintRef.trim());
      if (match && match.status === 'instruction') {
        await updateComplaintStatus(match.id, 'convoquee');
      }
    }
    setCitizenName('');
    setPlaceAndDate('');
    setLinkedComplaintRef('');
    setSummonsNotes('');
  };

  const handlePrepareSummonsFromComplaint = (c: Complaint) => {
    setCitizenName(c.complainant);
    setLinkedComplaintRef(c.reference);
    setSummonsNotes(`Convocation suite au dossier ${c.reference} (${c.reason})`);
  };

  const statusBadgeClass = (status: Complaint['status']) => {
    if (status === 'traitee') return 'bg-success-container text-on-success-container';
    if (status === 'convoquee') return 'bg-info-container text-on-info-container';
    return 'bg-warning-container text-on-warning-container';
  };

  const statusLabel = (status: Complaint['status']) => {
    if (status === 'traitee') return 'Traitée';
    if (status === 'convoquee') return 'Convoquée';
    return 'En instruction';
  };

  const summonsBadgeClass = (status: Summons['status']) => {
    if (status === 'Honorée') return 'bg-success-container text-on-success-container';
    if (status === 'Confirmée') return 'bg-info-container text-on-info-container';
    return 'bg-warning-container text-on-warning-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Plaintes &amp; Convocations
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Enregistrement des plaintes citoyennes, suivi d&apos;instruction et émission des
            convocations officielles
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-md tabular-nums">
            {pendingCount} dossier{pendingCount > 1 ? 's' : ''} actif{pendingCount > 1 ? 's' : ''}
          </span>
          <span className="px-3 py-1.5 rounded-full bg-info-container text-on-info-container font-label text-label-md tabular-nums">
            {summonses.length} convocation{summonses.length > 1 ? 's' : ''}
          </span>
        </div>
      </header>

      <main className="p-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Complaints Creation + Table + Detail Inspector */}
        <section className="xl:col-span-8 flex flex-col gap-5">
          {/* Rich Complaint Form */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Enregistrer une nouvelle plainte
            </h2>
            <form
              onSubmit={(e) => void handleComplaintSubmit(e)}
              className="flex flex-col gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={complainant}
                  onChange={(e) => setComplainant(e.target.value)}
                  placeholder="Nom complet du plaignant"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Téléphone (+243...)"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
                <input
                  type="text"
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  placeholder="Commune / Secteur"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                >
                  <option value="Atteinte aux biens">Atteinte aux biens / Vol</option>
                  <option value="Atteinte aux personnes">Atteinte aux personnes</option>
                  <option value="Conflit de voisinage">Conflit de voisinage</option>
                  <option value="Escroquerie / Abus">Escroquerie / Abus</option>
                  <option value="Autre">Autre motif</option>
                </select>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'Urgente' | 'Normale')}
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                >
                  <option value="Normale">Priorité : Normale</option>
                  <option value="Urgente">Priorité : Urgente</option>
                </select>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Objet / Motif principal"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
              </div>

              <textarea
                rows={2}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Déposition et faits détaillés (lieu, heure, témoins éventuels)..."
                className="w-full p-3 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm resize-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label className="min-h-10 px-3 py-2 rounded-md border border-dashed border-light-primary bg-light-surface-container-low text-light-primary font-label text-label-sm cursor-pointer flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span>{attachmentUrl ? 'Changer pièce jointe' : 'Joindre une photo / pièce'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePhotoUpload(e)}
                      className="sr-only"
                    />
                  </label>
                  {attachmentUrl && (
                    <button
                      type="button"
                      onClick={() => setAttachmentUrl('')}
                      className="font-label text-label-sm text-sos-red"
                    >
                      Retirer
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="min-h-10 px-5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors"
                >
                  Enregistrer la plainte
                </button>
              </div>
              {photoError && <p className="font-body text-body-sm text-sos-red">{photoError}</p>}
            </form>
          </div>

          {/* Complaints Table */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Dossiers de plaintes ({filteredComplaints.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher dossier, nom..."
                  className="min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
                {(
                  [
                    { key: 'all', label: 'Toutes' },
                    { key: 'instruction', label: 'En instruction' },
                    { key: 'convoquee', label: 'Convoquées' },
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
                      Plaignant &amp; Commune
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Motif
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Statut
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Actions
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
                        Aucune plainte enregistrée pour le moment.
                      </td>
                    </tr>
                  ) : (
                    filteredComplaints.map((c) => {
                      const isSelected = activeComplaint?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          className={isSelected ? 'bg-info-container/25' : 'hover:bg-light-surface-container-low/50'}
                        >
                          <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface tabular-nums whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedComplaintId(c.id);
                                setNoteDraft(c.notes ?? '');
                              }}
                              className="text-light-primary hover:underline font-mono"
                            >
                              {c.reference}
                            </button>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-body text-body-md text-light-on-surface">
                              {c.complainant}
                            </p>
                            {(c.commune || c.phone) && (
                              <p className="font-body text-label-sm text-light-on-surface-variant">
                                {[c.commune, c.phone].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-body text-body-sm text-light-on-surface">{c.reason}</p>
                            {c.category && (
                              <span className="font-label text-[11px] text-light-on-surface-variant">
                                {c.category}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${statusBadgeClass(
                                c.status
                              )}`}
                            >
                              {statusLabel(c.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handlePrepareSummonsFromComplaint(c)}
                                className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low"
                              >
                                Convoquer
                              </button>
                              <select
                                aria-label={`Changer le statut de la plainte ${c.reference}`}
                                value={c.status}
                                onChange={(e) =>
                                  void updateComplaintStatus(
                                    c.id,
                                    e.target.value as Complaint['status']
                                  )
                                }
                                className="rounded-md border border-light-outline-variant text-body-sm py-1 px-2 bg-light-surface-container-lowest text-light-on-surface"
                              >
                                <option value="instruction">En instruction</option>
                                <option value="convoquee">Convoquée</option>
                                <option value="traitee">Traitée</option>
                              </select>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Complaint Detail Inspector */}
          {activeComplaint && (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    Dossier {activeComplaint.reference} — {activeComplaint.complainant}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {activeComplaint.category || 'Général'} ·{' '}
                    {activeComplaint.commune || 'Commune non précisée'} · Priorité{' '}
                    {activeComplaint.priority || 'Normale'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedComplaintId(null)}
                  className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
                >
                  Fermer le détail
                </button>
              </div>

              {activeComplaint.details && (
                <p className="font-body text-body-sm text-light-on-surface bg-light-surface-container-low p-3 rounded-md border border-light-outline-variant">
                  {activeComplaint.details}
                </p>
              )}

              {isSafeImageSrc(activeComplaint.attachmentUrl) && (
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block mb-1.5">
                    Pièce / Photo jointe :
                  </span>
                  <img
                    src={activeComplaint.attachmentUrl}
                    alt={`Pièce ${activeComplaint.reference}`}
                    className="max-w-sm rounded-md border border-light-outline-variant object-cover"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label className="font-label text-label-md text-light-on-surface">
                  Notes d&apos;enquête et suivi d&apos;instruction
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Consigner une suite donnée, audition ou observation..."
                    className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void updateComplaintStatus(
                        activeComplaint.id,
                        activeComplaint.status,
                        noteDraft.trim()
                      )
                    }
                    className="px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Enregistrer la note
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: Issue Summons Form + Active Summonses */}
        <section className="xl:col-span-4 flex flex-col gap-5">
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
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Commissariat, Date &amp; Heure
                </span>
                <input
                  type="text"
                  required
                  value={placeAndDate}
                  onChange={(e) => setPlaceAndDate(e.target.value)}
                  placeholder="Commissariat Gombe — 28/11 à 09h30"
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Dossier de plainte associé (optionnel)
                </span>
                <input
                  type="text"
                  value={linkedComplaintRef}
                  onChange={(e) => setLinkedComplaintRef(e.target.value)}
                  placeholder="Ex. PL-2026-..."
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-body-sm text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Motif / Pièces à apporter
                </span>
                <input
                  type="text"
                  value={summonsNotes}
                  onChange={(e) => setSummonsNotes(e.target.value)}
                  placeholder="Ex. Audition et présentation carte d'identité"
                  className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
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
                    className="border border-light-outline-variant rounded-md p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-headline text-title-sm text-light-on-surface">
                          {s.citizen}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {s.placeAndDate}
                        </p>
                        {s.complaintRef && (
                          <p className="font-mono text-[11px] text-light-primary">
                            Dossier : {s.complaintRef}
                          </p>
                        )}
                      </div>
                      <select
                        aria-label={`Statut convocation ${s.citizen}`}
                        value={s.status}
                        onChange={(e) =>
                          void updateSummonsStatus(s.id, e.target.value as Summons['status'])
                        }
                        className={`px-2 py-1 rounded-md border border-light-outline-variant font-label text-label-sm shrink-0 ${summonsBadgeClass(
                          s.status
                        )}`}
                      >
                        <option value="Notifiée">Notifiée</option>
                        <option value="Confirmée">Confirmée</option>
                        <option value="Honorée">Honorée</option>
                      </select>
                    </div>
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
