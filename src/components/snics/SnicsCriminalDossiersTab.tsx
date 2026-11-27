import React, { useMemo, useState } from 'react';
import { usePnc } from '../../context/PncContext';
import type {
  CriminalDossier,
  DossierEvidenceItem,
  DossierHistoryEntry,
  JudicialStatus,
  SnicsInstitution,
} from '../../types/pnc';
import { isSafeImageSrc, resizeImageFileToDataUrl } from '../../utils/imageResize';
import { ResilientImage } from '../ResilientImage';

const JUDICIAL_STATUS_META: Record<
  JudicialStatus,
  { label: string; shortLabel: string; badgeClass: string; legalNote: string }
> = {
  denonce: {
    label: 'Personne dénoncée / signalée',
    shortLabel: 'Dénoncé',
    badgeClass: 'bg-light-surface-container-high text-light-on-surface',
    legalNote: 'Aucune culpabilité établie — simple dénonciation administrative ou citoyenne.',
  },
  suspect: {
    label: 'Suspect / Mis en cause',
    shortLabel: 'Suspect',
    badgeClass: 'bg-warning-container text-on-warning-container',
    legalNote: 'Présomption d’innocence stricte — enquête préliminaire ou vérification en cours.',
  },
  instruction: {
    label: 'En instruction judiciaire',
    shortLabel: 'Instruction',
    badgeClass: 'bg-info-container text-on-info-container',
    legalNote: 'Dossier ouvert devant le parquet ou le magistrat instructeur.',
  },
  condamne: {
    label: 'Condamné confirmé (Jugement)',
    shortLabel: 'Condamné',
    badgeClass: 'bg-sos-container text-on-sos-container',
    legalNote: 'Décision judiciaire prononcée et vérifiée par la Justice.',
  },
  acquitte: {
    label: 'Acquitté',
    shortLabel: 'Acquitté',
    badgeClass: 'bg-success-container text-on-success-container',
    legalNote: 'Personne déclarée non coupable par décision de justice.',
  },
  classe_sans_suite: {
    label: 'Classé sans suite',
    shortLabel: 'Classé',
    badgeClass: 'bg-success-container text-on-success-container',
    legalNote: 'Procédure clôturée sans poursuites retenues.',
  },
  rehabilite: {
    label: 'Réhabilité / Rectifié',
    shortLabel: 'Réhabilité',
    badgeClass: 'bg-success-container text-on-success-container',
    legalNote: 'Fiche rectifiée ou réhabilitation judiciaire enregistrée.',
  },
};

export const SnicsCriminalDossiersTab: React.FC = () => {
  const {
    snicsDossiers,
    snicsInstitution,
    snicsAccessLevel,
    createCriminalDossier,
    updateDossierJudicialStatus,
    addDossierHistoryEntry,
    addDossierEvidence,
    recordSnicsAudit,
  } = usePnc();

  const isTechAdminBlocked = snicsAccessLevel === 5;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [unlockedJustificationMap, setUnlockedJustificationMap] = useState<Record<string, string>>(
    {}
  );
  const [consultReason, setConsultReason] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<JudicialStatus | 'ALL'>('ALL');
  const [institutionFilter, setInstitutionFilter] = useState<SnicsInstitution | 'ALL'>('ALL');

  // New dossier form
  const [lastName, setLastName] = useState('');
  const [postName, setPostName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [nationality, setNationality] = useState('Congolaise (RDC)');
  const [aliasesInput, setAliasesInput] = useState('');
  const [idDocsInput, setIdDocsInput] = useState('');
  const [procRefsInput, setProcRefsInput] = useState('');
  const [judicialStatus, setJudicialStatus] = useState<JudicialStatus>('suspect');
  const [responsibleInstitution, setResponsibleInstitution] =
    useState<SnicsInstitution>(snicsInstitution);
  const [initialSummary, setInitialSummary] = useState('');
  const [authority, setAuthority] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // History entry form
  const [histKind, setHistKind] = useState<DossierHistoryEntry['kind']>('Procès-verbal');
  const [histDate, setHistDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [histRef, setHistRef] = useState('');
  const [histSummary, setHistSummary] = useState('');
  const [histAuth, setHistAuth] = useState('');

  // Evidence / seal form
  const [evType, setEvType] = useState<DossierEvidenceItem['type']>('PDF');
  const [evTitle, setEvTitle] = useState('');
  const [evSeal, setEvSeal] = useState('');
  const [evInventory, setEvInventory] = useState('');
  const [evSignature, setEvSignature] = useState('');
  const [evCustody, setEvCustody] = useState('');

  // Status update form
  const [nextStatus, setNextStatus] = useState<JudicialStatus>('instruction');
  const [statusUpdateRef, setStatusUpdateRef] = useState('');
  const [statusUpdateNote, setStatusUpdateNote] = useState('');

  const statusStats = useMemo(() => {
    const condemned = snicsDossiers.filter((d) => d.judicialStatus === 'condamne').length;
    const instruction = snicsDossiers.filter((d) => d.judicialStatus === 'instruction').length;
    const suspectOrReported = snicsDossiers.filter(
      (d) => d.judicialStatus === 'suspect' || d.judicialStatus === 'denonce'
    ).length;
    const cleared = snicsDossiers.filter(
      (d) =>
        d.judicialStatus === 'acquitte' ||
        d.judicialStatus === 'classe_sans_suite' ||
        d.judicialStatus === 'rehabilite'
    ).length;
    return {
      total: snicsDossiers.length,
      suspectOrReported,
      instruction,
      condemned,
      cleared,
    };
  }, [snicsDossiers]);

  const filteredDossiers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return snicsDossiers.filter((d) => {
      const matchesStatus = statusFilter === 'ALL' || d.judicialStatus === statusFilter;
      const matchesInst =
        institutionFilter === 'ALL' || d.responsibleInstitution === institutionFilter;
      const matchesQuery =
        !q ||
        d.nationalFileNumber.toLowerCase().includes(q) ||
        `${d.lastName} ${d.postName} ${d.firstName}`.toLowerCase().includes(q) ||
        d.aliases.some((a) => a.toLowerCase().includes(q)) ||
        d.identityDocuments.some((doc) => doc.toLowerCase().includes(q)) ||
        d.procedureReferences.some((ref) => ref.toLowerCase().includes(q));
      return matchesStatus && matchesInst && matchesQuery;
    });
  }, [snicsDossiers, searchTerm, statusFilter, institutionFilter]);

  const activeDossier: CriminalDossier | null = selectedId
    ? snicsDossiers.find((d) => d.id === selectedId) ?? null
    : null;

  const isDossierUnlocked = activeDossier
    ? Boolean(unlockedJustificationMap[activeDossier.id]) || snicsAccessLevel >= 4
    : false;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoErr(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 640, 0.82);
      setPhotoUrl(dataUrl);
    } catch (err) {
      setPhotoErr(err instanceof Error ? err.message : 'Impossible de charger la photo.');
    }
    e.target.value = '';
  };

  const resetCreateForm = () => {
    setLastName('');
    setPostName('');
    setFirstName('');
    setBirthDate('');
    setBirthPlace('');
    setNationality('Congolaise (RDC)');
    setAliasesInput('');
    setIdDocsInput('');
    setProcRefsInput('');
    setJudicialStatus('suspect');
    setResponsibleInstitution(snicsInstitution);
    setInitialSummary('');
    setAuthority('');
    setPhotoUrl('');
    setPhotoErr(null);
  };

  const handleCreateDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastName.trim() || !firstName.trim() || isTechAdminBlocked) return;
    setSubmitting(true);
    try {
      await createCriminalDossier({
        lastName: lastName.trim(),
        postName: postName.trim(),
        firstName: firstName.trim(),
        birthDate,
        birthPlace: birthPlace.trim(),
        nationality: nationality.trim() || 'Congolaise (RDC)',
        photoUrl: isSafeImageSrc(photoUrl) ? photoUrl : '',
        aliases: aliasesInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        identityDocuments: idDocsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        procedureReferences: procRefsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        judicialStatus,
        responsibleInstitution,
        initialSummary: initialSummary.trim(),
        authority: authority.trim(),
      });
      resetCreateForm();
      setShowCreateModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockConsult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDossier || !consultReason.trim()) return;
    if (isTechAdminBlocked) {
      await recordSnicsAudit(
        'Tentative consultation dossier confidentiel',
        activeDossier.nationalFileNumber,
        consultReason.trim(),
        'Accès bloqué (Niveau 5)'
      );
      return;
    }
    await recordSnicsAudit(
      'Consultation fiche criminelle nationale',
      activeDossier.nationalFileNumber,
      consultReason.trim(),
      'Autorisé'
    );
    setUnlockedJustificationMap((prev) => ({
      ...prev,
      [activeDossier.id]: consultReason.trim(),
    }));
    setConsultReason('');
  };

  return (
    <div className="flex flex-col gap-5">

      {isTechAdminBlocked && (
        <div className="rounded-md border border-sos-red bg-sos-container/40 px-4 py-3 flex items-start gap-3">
          <span className="material-symbols-outlined text-[20px] text-sos-red shrink-0 mt-0.5">
            lock
          </span>
          <p className="font-body text-body-sm text-light-on-surface">
            <strong>Séparation des pouvoirs (Niveau 5 — Administrateur technique) :</strong> Vous
            disposez des outils d&apos;administration technique sans accès au contenu confidentiel ni
            droit d&apos;ajout ou de modification sur les dossiers judiciaires et preuves.
          </p>
        </div>
      )}

      {/* Registry Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Total fiches inscrites
          </span>
          <p className="font-display text-headline-md text-light-on-surface tabular-nums mt-0.5">
            {statusStats.total}
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Dénoncés / Suspects
          </span>
          <p className="font-display text-headline-md text-warning tabular-nums mt-0.5">
            {statusStats.suspectOrReported}
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            En instruction
          </span>
          <p className="font-display text-headline-md text-info tabular-nums mt-0.5">
            {statusStats.instruction}
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Condamnés confirmés
          </span>
          <p className="font-display text-headline-md text-sos-red tabular-nums mt-0.5">
            {statusStats.condemned}
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Acquittés / Classés / Réhab.
          </span>
          <p className="font-display text-headline-md text-success tabular-nums mt-0.5">
            {statusStats.cleared}
          </p>
        </div>
      </div>

      {/* Main Directory OR Selected Dossier Detail */}
      {activeDossier ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="min-h-9 px-3.5 py-1.5 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              <span>Retour à la liste des dossiers ({snicsDossiers.length})</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="font-mono text-label-md text-light-primary">
                {activeDossier.nationalFileNumber}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                  JUDICIAL_STATUS_META[activeDossier.judicialStatus].badgeClass
                }`}
              >
                {JUDICIAL_STATUS_META[activeDossier.judicialStatus].label}
              </span>
            </div>
          </div>

          {isTechAdminBlocked || !isDossierUnlocked ? (
            <div className="py-6 flex flex-col gap-4 max-w-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-label-md text-light-primary">
                    {activeDossier.nationalFileNumber}
                  </span>
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    Accès protégé — Justification légale obligatoire
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  {activeDossier.responsibleInstitution}
                </span>
              </div>
              <form onSubmit={handleUnlockConsult} className="flex flex-col gap-3">
                <input
                  type="text"
                  required
                  placeholder="Motif légal de consultation (n° enquête, réquisition, vérification frontalière...)"
                  value={consultReason}
                  onChange={(e) => setConsultReason(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />
                <button
                  type="submit"
                  className="w-fit px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md"
                >
                  {isTechAdminBlocked
                    ? 'Vérifier accès (bloqué au Niveau 5)'
                    : 'Journaliser la consultation et ouvrir la fiche'}
                </button>
              </form>
            </div>
          ) : (
            <>
              {/* A. Individual Record Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
                <div className="flex items-start gap-4">
                  <ResilientImage
                    src={activeDossier.photoUrl}
                    alt={activeDossier.lastName}
                    fallbackText={`${activeDossier.lastName[0] ?? 'D'}${activeDossier.firstName[0] ?? ''}`}
                    className="w-20 h-24 rounded-md object-cover border border-light-outline-variant shrink-0"
                  />
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-label-md text-light-primary">
                      {activeDossier.nationalFileNumber}
                    </span>
                    <h3 className="font-headline text-headline-md text-light-on-surface">
                      {activeDossier.lastName} {activeDossier.postName} {activeDossier.firstName}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Né(e) le {activeDossier.birthDate || 'Non renseigné'} à{' '}
                      {activeDossier.birthPlace || 'Non renseigné'} · {activeDossier.nationality}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          JUDICIAL_STATUS_META[activeDossier.judicialStatus].badgeClass
                        }`}
                      >
                        {JUDICIAL_STATUS_META[activeDossier.judicialStatus].label}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm">
                        Institution : {activeDossier.responsibleInstitution}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-right font-body text-body-sm text-light-on-surface-variant">
                  <p>Créé : {activeDossier.createdAt}</p>
                  <p>MAJ : {activeDossier.updatedAt}</p>
                </div>
              </div>

              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-body-sm">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Alias déclarés / vérifiés
                  </span>
                  <span>
                    {activeDossier.aliases.length > 0 ? activeDossier.aliases.join(', ') : 'Aucun'}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Documents d&apos;identité associés
                  </span>
                  <span>
                    {activeDossier.identityDocuments.length > 0
                      ? activeDossier.identityDocuments.join(', ')
                      : 'Aucun'}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant block">
                    Références des procédures
                  </span>
                  <span>
                    {activeDossier.procedureReferences.length > 0
                      ? activeDossier.procedureReferences.join(', ')
                      : 'Aucune'}
                  </span>
                </div>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant italic">
                Note juridique : {JUDICIAL_STATUS_META[activeDossier.judicialStatus].legalNote}
              </p>

              {/* Judicial Status Rectification / Progression */}
              <div className="rounded-md border border-light-outline-variant p-3.5 flex flex-col gap-2.5">
                <h4 className="font-headline text-title-sm text-light-on-surface">
                  Actualiser le statut judiciaire / Réhabilitation
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as JudicialStatus)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    {Object.entries(JUDICIAL_STATUS_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Réf. décision / RMP"
                    value={statusUpdateRef}
                    onChange={(e) => setStatusUpdateRef(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    placeholder="Motif ou décision magistrat"
                    value={statusUpdateNote}
                    onChange={(e) => setStatusUpdateNote(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void updateDossierJudicialStatus(
                        activeDossier.id,
                        nextStatus,
                        statusUpdateRef,
                        statusUpdateNote,
                        snicsInstitution
                      );
                      setStatusUpdateRef('');
                      setStatusUpdateNote('');
                    }}
                    className="min-h-9 px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md"
                  >
                    Appliquer
                  </button>
                </div>
              </div>

              {/* B. Historique des dossiers */}
              <div className="flex flex-col gap-3">
                <h4 className="font-headline text-title-sm text-light-on-surface">
                  B. Historique procédural ({activeDossier.history.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <select
                    value={histKind}
                    onChange={(e) => setHistKind(e.target.value as DossierHistoryEntry['kind'])}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="Plainte">Plainte enregistrée</option>
                    <option value="Procédure ouverte">Procédure ouverte</option>
                    <option value="Procès-verbal">Procès-verbal</option>
                    <option value="Mandat">Mandat enregistré</option>
                    <option value="Décision judiciaire">Décision judiciaire</option>
                    <option value="Condamnation confirmée">Condamnation confirmée</option>
                    <option value="Acquittement">Acquittement</option>
                    <option value="Classement sans suite">Classement sans suite</option>
                    <option value="Réhabilitation / Rectification">Réhabilitation / Rectification</option>
                  </select>
                  <input
                    type="date"
                    value={histDate}
                    onChange={(e) => setHistDate(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    placeholder="Référence PV / Acte"
                    value={histRef}
                    onChange={(e) => setHistRef(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    placeholder="Résumé & autorité"
                    value={histSummary}
                    onChange={(e) => setHistSummary(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!histSummary.trim()) return;
                      void addDossierHistoryEntry(activeDossier.id, {
                        kind: histKind,
                        date: histDate,
                        reference: histRef || activeDossier.nationalFileNumber,
                        summary: histSummary.trim(),
                        authority: histAuth || snicsInstitution,
                      });
                      setHistRef('');
                      setHistSummary('');
                      setHistAuth('');
                    }}
                    className="min-h-9 px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container"
                  >
                    + Acte
                  </button>
                </div>
                <div className="flex flex-col gap-2">
                  {activeDossier.history.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-label text-label-sm text-light-primary">
                          {h.kind} · {h.reference}
                        </span>
                        <p className="font-body text-body-sm text-light-on-surface">{h.summary}</p>
                      </div>
                      <span className="font-mono text-label-sm text-light-on-surface-variant">
                        {h.date} · {h.authority}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* C. Gestion des pièces, preuves & scellés */}
              <div className="flex flex-col gap-3 border-t border-light-outline-variant pt-4">
                <h4 className="font-headline text-title-sm text-light-on-surface">
                  C. Pièces, preuves, scellés &amp; chaîne de conservation (
                  {activeDossier.evidences.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as DossierEvidenceItem['type'])}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="PDF">Document PDF</option>
                    <option value="Photo">Photographie</option>
                    <option value="Vidéo">Vidéo</option>
                    <option value="Audio">Enregistrement audio</option>
                    <option value="Rapport expertise">Rapport d&apos;expertise</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Intitulé pièce / preuve *"
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    placeholder="N° Scellé & Inventaire"
                    value={evSeal}
                    onChange={(e) => setEvSeal(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Réf. inventaire"
                    value={evInventory}
                    onChange={(e) => setEvInventory(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    placeholder="Signature électronique (OPJ / Expert)"
                    value={evSignature}
                    onChange={(e) => setEvSignature(e.target.value)}
                    className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Lieu conservation / transfert"
                      value={evCustody}
                      onChange={(e) => setEvCustody(e.target.value)}
                      className="flex-1 min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!evTitle.trim()) return;
                        void addDossierEvidence(activeDossier.id, {
                          type: evType,
                          title: evTitle.trim(),
                          sealNumber: evSeal.trim() || `SC-${Date.now().toString().slice(-5)}`,
                          inventoryRef: evInventory.trim() || 'INV-SNICS',
                          electronicSignature:
                            evSignature.trim() || `SIG-${snicsInstitution}-VERIFIEE`,
                          custodyHistory: [
                            evCustody.trim() || `Greffe / Scellés ${snicsInstitution}`,
                          ],
                          addedByInstitution: snicsInstitution,
                        });
                        setEvTitle('');
                        setEvSeal('');
                        setEvInventory('');
                        setEvSignature('');
                        setEvCustody('');
                      }}
                      className="min-h-9 px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md shrink-0"
                    >
                      + Scellé
                    </button>
                  </div>
                </div>

                {activeDossier.evidences.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Aucune pièce ou scellé versé à ce dossier.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {activeDossier.evidences.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-md border border-light-outline-variant p-3 flex flex-col gap-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-headline text-title-sm text-light-on-surface">
                            [{ev.type}] {ev.title}
                          </span>
                          <span className="font-mono text-label-sm text-light-primary">
                            Scellé {ev.sealNumber} · {ev.inventoryRef}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Signature : {ev.electronicSignature} · Origine : {ev.addedByInstitution} (
                          {ev.addedAt})
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Chaîne de conservation : {ev.custodyHistory.join(' → ')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        /* Full-Width Registry Table View */
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-headline text-title-md text-light-on-surface">
                Répertoire national des dossiers criminels inscrits ({filteredDossiers.length})
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Consultez les fiches déjà enregistrées, filtrez par statut judiciaire ou ajoutez un
                nouveau dossier.
              </p>
            </div>
            <button
              type="button"
              disabled={isTechAdminBlocked}
              onClick={() => setShowCreateModal(true)}
              className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              <span>Ajouter un dossier criminel</span>
            </button>
          </div>

          {/* Filters Bar */}
          <div className="px-5 py-3 bg-light-surface-container-low border-b border-light-outline-variant grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 relative">
              <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-2.5">
                search
              </span>
              <input
                type="search"
                placeholder="Rechercher par n° national, nom, alias, passeport ou réf. procédure..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-h-10 pl-9 pr-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
              />
            </div>
            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as JudicialStatus | 'ALL')}
                className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
              >
                <option value="ALL">Tous les statuts judiciaires</option>
                {Object.entries(JUDICIAL_STATUS_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                value={institutionFilter}
                onChange={(e) =>
                  setInstitutionFilter(e.target.value as SnicsInstitution | 'ALL')
                }
                className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
              >
                <option value="ALL">Toutes les institutions</option>
                <option value="PNC">PNC</option>
                <option value="DGM">DGM</option>
                <option value="ANR">ANR</option>
                <option value="Justice">Justice</option>
              </select>
            </div>
          </div>

          {/* Records Table */}
          {filteredDossiers.length === 0 ? (
            <div className="py-12 px-6 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[42px] text-light-on-surface-variant">
                folder_shared
              </span>
              <div>
                <p className="font-headline text-title-sm text-light-on-surface">
                  {snicsDossiers.length === 0
                    ? 'Aucun dossier criminel inscrit dans la base pour le moment'
                    : 'Aucun dossier ne correspond aux filtres appliqués'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  {snicsDossiers.length === 0
                    ? 'Enregistrez une première fiche individuelle avec son statut judiciaire exact.'
                    : 'Modifiez vos critères de recherche ou réinitialisez les filtres.'}
                </p>
              </div>
              {!isTechAdminBlocked && snicsDossiers.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary"
                >
                  + Inscrire un premier dossier
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60 font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Individu &amp; Photo</th>
                    <th className="py-3 px-4">N° National</th>
                    <th className="py-3 px-4">Alias / Pièces ID</th>
                    <th className="py-3 px-4">Statut judiciaire</th>
                    <th className="py-3 px-4">Institution</th>
                    <th className="py-3 px-4">Actes / Scellés</th>
                    <th className="py-3 px-4">Mise à jour</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant text-body-sm">
                  {filteredDossiers.map((dos) => {
                    const meta = JUDICIAL_STATUS_META[dos.judicialStatus];
                    return (
                      <tr
                        key={dos.id}
                        className="hover:bg-light-surface-container-low/60 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <ResilientImage
                              src={isTechAdminBlocked ? '' : dos.photoUrl}
                              alt={dos.lastName}
                              fallbackText={
                                isTechAdminBlocked
                                  ? 'N5'
                                  : `${dos.lastName[0] ?? 'D'}${dos.firstName[0] ?? ''}`
                              }
                              className="w-10 h-10 rounded-md object-cover border border-light-outline-variant shrink-0"
                            />
                            <div>
                              <p className="font-headline text-title-sm text-light-on-surface">
                                {isTechAdminBlocked
                                  ? 'Identité masquée (Niveau 5)'
                                  : `${dos.lastName} ${dos.postName} ${dos.firstName}`.trim()}
                              </p>
                              <p className="font-body text-label-sm text-light-on-surface-variant">
                                {isTechAdminBlocked
                                  ? 'Accès restreint'
                                  : `${dos.nationality}${dos.birthPlace ? ` · ${dos.birthPlace}` : ''}`}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-label-sm text-light-primary whitespace-nowrap">
                          {dos.nationalFileNumber}
                        </td>
                        <td className="py-3 px-4 text-light-on-surface-variant">
                          {isTechAdminBlocked ? (
                            <span>Masqué</span>
                          ) : (
                            <div className="flex flex-col">
                              <span>
                                {dos.aliases.length > 0
                                  ? `Alias : ${dos.aliases.slice(0, 2).join(', ')}`
                                  : 'Sans alias'}
                              </span>
                              <span className="text-label-sm">
                                {dos.identityDocuments.length > 0
                                  ? dos.identityDocuments[0]
                                  : 'Aucune pièce ID'}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-label text-label-sm text-light-on-surface">
                          {dos.responsibleInstitution}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-label-sm text-light-on-surface-variant">
                          {dos.history.length} acte(s) · {dos.evidences.length} scellé(s)
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-label-sm text-light-on-surface-variant">
                          {dos.updatedAt}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedId(dos.id)}
                            className="px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-secondary-container"
                          >
                            Consulter
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modal: Ajouter un dossier criminel */}
      {showCreateModal && !isTechAdminBlocked && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-dossier-title"
        >
          <form
            onSubmit={handleCreateDossier}
            className="w-full max-w-2xl bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-5 flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
              <div>
                <h3 id="create-dossier-title" className="font-headline text-title-md text-light-on-surface">
                  Inscrire une nouvelle fiche individuelle nationale
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Un numéro national unique SNICS sera attribué automatiquement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low"
                aria-label="Fermer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                placeholder="Nom *"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                placeholder="Postnom"
                value={postName}
                onChange={(e) => setPostName(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                required
                placeholder="Prénom *"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="date"
                title="Date de naissance"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                placeholder="Lieu de naissance"
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                placeholder="Nationalité"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={judicialStatus}
                onChange={(e) => setJudicialStatus(e.target.value as JudicialStatus)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="denonce">Dénoncé / Signalé</option>
                <option value="suspect">Suspect / Mis en cause</option>
                <option value="instruction">En instruction judiciaire</option>
                <option value="condamne">Condamné confirmé (Jugement)</option>
                <option value="acquitte">Acquitté</option>
                <option value="classe_sans_suite">Classé sans suite</option>
                <option value="rehabilite">Réhabilité / Rectifié</option>
              </select>

              <select
                value={responsibleInstitution}
                onChange={(e) => setResponsibleInstitution(e.target.value as SnicsInstitution)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="PNC">Institution : PNC</option>
                <option value="DGM">Institution : DGM</option>
                <option value="ANR">Institution : ANR</option>
                <option value="Justice">Institution : Justice</option>
              </select>
            </div>

            <input
              type="text"
              placeholder="Alias déclarés ou vérifiés (séparés par virgule)"
              value={aliasesInput}
              onChange={(e) => setAliasesInput(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Documents d'identité (ex: Passeport OP...)"
                value={idDocsInput}
                onChange={(e) => setIdDocsInput(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                placeholder="Références procédures (ex: RMP-2026...)"
                value={procRefsInput}
                onChange={(e) => setProcRefsInput(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Autorité / Unité d'ouverture"
                value={authority}
                onChange={(e) => setAuthority(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <label className="min-h-10 px-3 py-2 rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low text-body-sm flex items-center gap-2 cursor-pointer">
                <span className="material-symbols-outlined text-[18px] text-light-primary">
                  photo_camera
                </span>
                <span className="truncate">
                  {photoUrl ? 'Photo d’identification prête' : 'Photo d’identification'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
            {photoErr && <p className="text-body-sm text-sos-red">{photoErr}</p>}

            <textarea
              rows={3}
              placeholder="Motif procédural initial et éléments vérifiés..."
              value={initialSummary}
              onChange={(e) => setInitialSummary(e.target.value)}
              className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-h-10 px-4 py-2 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary disabled:opacity-50"
              >
                {submitting ? 'Enregistrement...' : 'Enregistrer dans la Base Nationale'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
