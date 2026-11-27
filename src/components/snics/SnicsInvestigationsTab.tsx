import React, { useState } from 'react';
import { usePnc } from '../../context/PncContext';
import type {
  DossierEvidenceItem,
  InvestigationPartnerRequest,
  InvestigationTimelineEvent,
  SnicsInstitution,
  SnicsInvestigation,
} from '../../types/pnc';
import { resizeImageFileToDataUrl } from '../../utils/imageResize';

const ALL_INSTITUTIONS: SnicsInstitution[] = ['PNC', 'DGM', 'ANR', 'Justice'];

export const SnicsInvestigationsTab: React.FC = () => {
  const {
    snicsInvestigations,
    snicsInstitution,
    snicsAccessLevel,
    currentUser,
    createSnicsInvestigation,
    addInvestigationEvidence,
    updateSnicsInvestigationStatus,
    addInvestigationTimelineEvent,
    addInvestigationPartnerRequest,
    respondInvestigationPartnerRequest,
  } = usePnc();

  const isTechAdmin = snicsAccessLevel === 5;
  const [selectedId, setSelectedId] = useState('');

  // Create Investigation
  const [title, setTitle] = useState('');
  const [opjName, setOpjName] = useState('');
  const [investigatorsText, setInvestigatorsText] = useState('');
  const [leadInstitution, setLeadInstitution] = useState<SnicsInstitution>(snicsInstitution);
  const [partners, setPartners] = useState<SnicsInstitution[]>(['DGM']);
  const [deadline, setDeadline] = useState('');

  // Initial Proof / Evidence
  const [initEvType, setInitEvType] = useState<DossierEvidenceItem['type']>('PDF');
  const [initEvTitle, setInitEvTitle] = useState('');
  const [initEvSeal, setInitEvSeal] = useState('');
  const [initEvPhoto, setInitEvPhoto] = useState('');

  // Add Evidence to existing investigation
  const [evType, setEvType] = useState<DossierEvidenceItem['type']>('Photo');
  const [evTitle, setEvTitle] = useState('');
  const [evSeal, setEvSeal] = useState('');
  const [evInventory, setEvInventory] = useState('');
  const [evPhoto, setEvPhoto] = useState('');

  // Timeline event
  const [tlKind, setTlKind] = useState<InvestigationTimelineEvent['kind']>('Audition');
  const [tlDate, setTlDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tlSummary, setTlSummary] = useState('');

  // Partner request
  const [reqTarget, setReqTarget] = useState<SnicsInstitution>('DGM');
  const [reqType, setReqType] = useState<InvestigationPartnerRequest['requestType']>('Demande DGM');
  const [reqSubject, setReqSubject] = useState('');
  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({});

  const activeInv =
    snicsInvestigations.find((i) => i.id === selectedId) ?? snicsInvestigations[0] ?? null;

  const isOwnerInstitution = activeInv ? activeInv.leadInstitution === snicsInstitution : false;

  const togglePartner = (inst: SnicsInstitution) => {
    setPartners((prev) =>
      prev.includes(inst) ? prev.filter((p) => p !== inst) : [...prev, inst]
    );
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 900, 0.8);
      setter(dataUrl);
    } catch {
      // ignore invalid file
    }
    e.target.value = '';
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !opjName.trim() || isTechAdmin) return;
    await createSnicsInvestigation({
      title,
      opjName,
      assignedInvestigators: investigatorsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      leadInstitution,
      partnerInstitutions: partners.filter((p) => p !== leadInstitution),
      judicialDeadline: deadline,
      initialEvidence: initEvTitle.trim()
        ? {
            type: initEvType,
            title: initEvTitle.trim(),
            sealNumber: initEvSeal.trim() || `SCL-${String(Date.now()).slice(-4)}`,
            inventoryRef: `INV-${String(Date.now()).slice(-4)}`,
            electronicSignature: `SIG-${(currentUser?.displayName || opjName).replace(/\s+/g, '').slice(0, 8)}`,
            custodyHistory: [`Saisie initiale ${leadInstitution} (${opjName.trim()})`],
            addedByInstitution: leadInstitution,
            previewDataUrl: initEvPhoto || undefined,
          }
        : undefined,
    });
    setTitle('');
    setOpjName('');
    setInvestigatorsText('');
    setDeadline('');
    setInitEvTitle('');
    setInitEvSeal('');
    setInitEvPhoto('');
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInv || !evTitle.trim() || isTechAdmin) return;
    await addInvestigationEvidence(activeInv.id, {
      type: evType,
      title: evTitle.trim(),
      sealNumber: evSeal.trim() || `SCL-${String(Date.now()).slice(-4)}`,
      inventoryRef: evInventory.trim() || `INV-${String(Date.now()).slice(-4)}`,
      electronicSignature: `SIG-${snicsInstitution}-${(currentUser?.displayName || activeInv.opjName).replace(/\s+/g, '').slice(0, 8)}`,
      custodyHistory: [`Ajouté par ${snicsInstitution} (${currentUser?.displayName || activeInv.opjName})`],
      addedByInstitution: snicsInstitution,
      previewDataUrl: evPhoto || undefined,
    });
    setEvTitle('');
    setEvSeal('');
    setEvInventory('');
    setEvPhoto('');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 flex flex-col gap-4">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3"
          >
            <h3 className="font-headline text-title-md text-light-on-surface">
              Ouvrir une enquête nationale
            </h3>
            <input
              type="text"
              required
              disabled={isTechAdmin}
              placeholder="Intitulé de l'enquête *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                disabled={isTechAdmin}
                placeholder="OPJ responsable *"
                value={opjName}
                onChange={(e) => setOpjName(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="date"
                disabled={isTechAdmin}
                title="Échéance judiciaire"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>
            <input
              type="text"
              disabled={isTechAdmin}
              placeholder="Enquêteurs affectés (séparés par virgule)"
              value={investigatorsText}
              onChange={(e) => setInvestigatorsText(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Pilote &amp; services associés
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  disabled={isTechAdmin}
                  value={leadInstitution}
                  onChange={(e) => setLeadInstitution(e.target.value as SnicsInstitution)}
                  className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                >
                  {ALL_INSTITUTIONS.map((inst) => (
                    <option key={inst} value={inst}>
                      Pilote : {inst}
                    </option>
                  ))}
                </select>
                {ALL_INSTITUTIONS.filter((i) => i !== leadInstitution).map((inst) => (
                  <label key={inst} className="flex items-center gap-1.5 text-body-sm cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isTechAdmin}
                      checked={partners.includes(inst)}
                      onChange={() => togglePartner(inst)}
                    />
                    <span>{inst}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Initial Evidence */}
            <div className="border border-light-outline-variant rounded-md p-3 bg-light-surface-container-low flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface">
                Pièce / Preuve initiale (optionnel)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  disabled={isTechAdmin}
                  value={initEvType}
                  onChange={(e) => setInitEvType(e.target.value as DossierEvidenceItem['type'])}
                  className="min-h-9 px-2 py-1 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="PDF">PDF</option>
                  <option value="Photo">Photo</option>
                  <option value="Vidéo">Vidéo</option>
                  <option value="Audio">Audio</option>
                  <option value="Rapport expertise">Rapport</option>
                </select>
                <input
                  type="text"
                  disabled={isTechAdmin}
                  value={initEvTitle}
                  onChange={(e) => setInitEvTitle(e.target.value)}
                  placeholder="Titre de la pièce"
                  className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
                <input
                  type="text"
                  disabled={isTechAdmin}
                  value={initEvSeal}
                  onChange={(e) => setInitEvSeal(e.target.value)}
                  placeholder="N° scellé"
                  className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </div>
              <label className="w-fit px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface text-label-sm font-label cursor-pointer">
                Joindre image preuve
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload(e, setInitEvPhoto)}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isTechAdmin}
              className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary disabled:opacity-50"
            >
              Créer l&apos;enquête
            </button>
          </form>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-2">
            <h3 className="font-headline text-title-sm text-light-on-surface">
              Enquêtes ({snicsInvestigations.length})
            </h3>
            {snicsInvestigations.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-3 text-center">
                Aucune enquête créée.
              </p>
            ) : (
              snicsInvestigations.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => setSelectedId(inv.id)}
                  className={`text-left rounded-md border p-3 transition-colors ${
                    activeInv?.id === inv.id
                      ? 'border-light-primary bg-light-secondary-container/40'
                      : 'border-light-outline-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-light-primary">
                      {inv.dossierNumber}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {inv.status}
                    </span>
                  </div>
                  <p className="font-headline text-title-sm text-light-on-surface mt-1">
                    {isTechAdmin ? 'Titre masqué (Niveau 5)' : inv.title}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {inv.leadInstitution} · {inv.opjName} · {(inv.evidences ?? []).length} preuve(s)
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right: Active Investigation Workspace */}
        <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-5">
          {!activeInv ? (
            <p className="py-12 text-center font-body text-body-md text-light-on-surface-variant">
              Sélectionnez ou ouvrez une enquête.
            </p>
          ) : isTechAdmin ? (
            <p className="py-8 text-center font-body text-body-sm text-sos-red">
              Accès bloqué (Niveau 5).
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-outline-variant pb-4">
                <div>
                  <span className="font-mono text-label-md text-light-primary">
                    {activeInv.dossierNumber}
                  </span>
                  <h3 className="font-headline text-headline-md text-light-on-surface">
                    {activeInv.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    OPJ : {activeInv.opjName} · Enquêteurs :{' '}
                    {activeInv.assignedInvestigators.join(', ') || 'À affecter'} · Échéance :{' '}
                    {activeInv.judicialDeadline || 'Non fixée'}
                  </p>
                  <p className="font-label text-label-sm text-light-primary mt-1">
                    Pilote : {activeInv.leadInstitution} · Partenaires :{' '}
                    {activeInv.partnerInstitutions.join(', ') || 'Aucun'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    disabled={!isOwnerInstitution && snicsAccessLevel < 4}
                    value={activeInv.status}
                    onChange={(e) =>
                      void updateSnicsInvestigationStatus(
                        activeInv.id,
                        e.target.value as SnicsInvestigation['status']
                      )
                    }
                    className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-label-md disabled:opacity-60"
                  >
                    <option value="Ouverte">Ouverte</option>
                    <option value="En instruction">En instruction</option>
                    <option value="Suspendue">Suspendue</option>
                    <option value="Transmise Parquet">Transmise Parquet</option>
                    <option value="Clôturée">Clôturée</option>
                  </select>
                </div>
              </div>

              {/* Pièces & Preuves */}
              <div className="flex flex-col gap-3">
                <h4 className="font-headline text-title-sm text-light-on-surface">
                  Pièces &amp; Preuves ({(activeInv.evidences ?? []).length})
                </h4>
                <form
                  onSubmit={(e) => void handleAddEvidence(e)}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as DossierEvidenceItem['type'])}
                    className="sm:col-span-2 min-h-9 px-2 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="Photo">Photo</option>
                    <option value="PDF">PDF</option>
                    <option value="Vidéo">Vidéo</option>
                    <option value="Audio">Audio</option>
                    <option value="Rapport expertise">Rapport</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Intitulé de la preuve *"
                    className="sm:col-span-4 min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    value={evSeal}
                    onChange={(e) => setEvSeal(e.target.value)}
                    placeholder="N° scellé"
                    className="sm:col-span-2 min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm font-mono"
                  />
                  <label className="sm:col-span-2 min-h-9 px-2 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm flex items-center justify-center cursor-pointer">
                    {evPhoto ? 'Image OK' : 'Fichier'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePhotoUpload(e, setEvPhoto)}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="submit"
                    className="sm:col-span-2 min-h-9 px-3 py-1 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    + Preuve
                  </button>
                </form>

                {(activeInv.evidences ?? []).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(activeInv.evidences ?? []).map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex items-start gap-2.5"
                      >
                        {ev.previewDataUrl && (
                          <img
                            src={ev.previewDataUrl}
                            alt={ev.title}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded object-cover border border-light-outline-variant shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <span className="font-mono text-label-sm text-light-primary block">
                            {ev.type} · {ev.sealNumber}
                          </span>
                          <p className="font-headline text-title-sm text-light-on-surface truncate">
                            {ev.title}
                          </p>
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            {ev.addedByInstitution} · {ev.addedAt}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Chronologie */}
              <div className="flex flex-col gap-3 border-t border-light-outline-variant pt-4">
                <h4 className="font-headline text-title-sm text-light-on-surface">
                  Chronologie ({activeInv.timeline.length})
                </h4>
                {isOwnerInstitution && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={tlKind}
                      onChange={(e) =>
                        setTlKind(e.target.value as InvestigationTimelineEvent['kind'])
                      }
                      className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                    >
                      <option value="Audition">Audition</option>
                      <option value="Dépôt de plainte">Dépôt de plainte</option>
                      <option value="Réquisition">Réquisition</option>
                      <option value="Expertise">Expertise</option>
                      <option value="Pièce versée">Pièce versée</option>
                      <option value="Décision magistrat">Décision magistrat</option>
                      <option value="Clôture">Clôture</option>
                    </select>
                    <input
                      type="date"
                      value={tlDate}
                      onChange={(e) => setTlDate(e.target.value)}
                      className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                    />
                    <input
                      type="text"
                      placeholder="Résumé de l'acte *"
                      value={tlSummary}
                      onChange={(e) => setTlSummary(e.target.value)}
                      className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!tlSummary.trim()) return;
                        void addInvestigationTimelineEvent(activeInv.id, {
                          kind: tlKind,
                          date: tlDate,
                          summary: tlSummary.trim(),
                          author: activeInv.opjName,
                          institution: snicsInstitution,
                        });
                        setTlSummary('');
                      }}
                      className="min-h-9 px-3 py-1 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md"
                    >
                      + Ajouter acte
                    </button>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  {activeInv.timeline.map((ev) => (
                    <div
                      key={ev.id}
                      className="border border-light-outline-variant rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-label text-label-sm text-light-primary">
                          {ev.kind} · {ev.institution}
                        </span>
                        <p className="font-body text-body-sm text-light-on-surface">{ev.summary}</p>
                      </div>
                      <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                        {ev.date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Collaboration institutionnelle */}
              <div className="flex flex-col gap-3 border-t border-light-outline-variant pt-4">
                <h4 className="font-headline text-title-sm text-light-on-surface">
                  Partage &amp; réquisitions ({activeInv.partnerRequests.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={reqType}
                    onChange={(e) =>
                      setReqType(e.target.value as InvestigationPartnerRequest['requestType'])
                    }
                    className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="Demande DGM">Demande officielle DGM</option>
                    <option value="Vérification ANR">Demande vérification ANR</option>
                    <option value="Transmission autorisée">Transmission autorisée</option>
                    <option value="Réquisition Justice">Réquisition Justice</option>
                  </select>
                  <select
                    value={reqTarget}
                    onChange={(e) => setReqTarget(e.target.value as SnicsInstitution)}
                    className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    {ALL_INSTITUTIONS.map((inst) => (
                      <option key={inst} value={inst}>
                        Destinataire : {inst}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Objet de la demande *"
                    value={reqSubject}
                    onChange={(e) => setReqSubject(e.target.value)}
                    className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!reqSubject.trim()) return;
                      void addInvestigationPartnerRequest(activeInv.id, {
                        targetInstitution: reqTarget,
                        requestType: reqType,
                        subject: reqSubject.trim(),
                        requestedBy: `${snicsInstitution} (${activeInv.opjName})`,
                        readOnlyOrigin: snicsInstitution,
                      });
                      setReqSubject('');
                    }}
                    className="min-h-9 px-3 py-1 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container"
                  >
                    Envoyer demande
                  </button>
                </div>

                {activeInv.partnerRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-headline text-title-sm text-light-on-surface">
                        {req.requestType} → {req.targetInstitution}
                      </span>
                      <span className="font-label text-label-sm text-info">{req.status}</span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface">{req.subject}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {req.readOnlyOrigin} · {req.createdAt}
                      {req.validatedBy ? ` · Validé par ${req.validatedBy}` : ''}
                    </p>
                    {req.responseSummary && (
                      <div className="rounded-md bg-success-container/40 px-3 py-2 text-body-sm">
                        <strong>Réponse :</strong> {req.responseSummary}
                      </div>
                    )}
                    {req.status !== 'Répondue' && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Saisir réponse officielle..."
                          value={replyTextMap[req.id] ?? ''}
                          onChange={(e) =>
                            setReplyTextMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          className="flex-1 min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-white text-body-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const txt = (replyTextMap[req.id] ?? '').trim();
                            if (!txt) return;
                            void respondInvestigationPartnerRequest(
                              activeInv.id,
                              req.id,
                              'Répondue',
                              txt
                            );
                          }}
                          className="min-h-9 px-3 py-1 rounded-md bg-success text-white font-label text-label-sm"
                        >
                          Valider &amp; Répondre
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
