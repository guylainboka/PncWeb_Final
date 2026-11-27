import React, { useMemo, useState } from 'react';
import { usePnc } from '../../context/PncContext';
import { DRC_26_PROVINCES } from '../../data/drcGeoCatalog';
import type { DossierEvidenceItem, ScreenId, SuspectTrackRecord } from '../../types/pnc';

const BORDER_POSTS = [
  'Aéroport International de N’Djili (Kinshasa)',
  'Poste Frontalier de Lufu (Kongo-Central)',
  'Poste Frontalier de Kasumbalesa (Haut-Katanga)',
  'Grande Barrière de Goma (Nord-Kivu)',
  'Poste Frontalier de Kavinvira (Sud-Kivu)',
  'Beach Ngobila — Port Fluvial (Kinshasa)',
  'Aéroport International de Luano (Lubumbashi)',
  'Poste Frontalier de Mahagi (Ituri)',
];

const ANOMALY_TYPES = [
  'Faux passeport ou altération biométrique',
  'Document de voyage déclaré volé ou usurpé',
  'Suspicion de trafic / mineur non accompagné',
  'Filière organisée de contrebande migratoire',
  'Visa ou cachet d’entrée falsifié',
];

export const DgmPortalViews: React.FC = () => {
  const {
    activeScreen,
    navigate,
    currentUser,
    snicsWarrants,
    snicsBorderChecks,
    snicsExchanges,
    snicsAccessAudits,
    snicsInvestigations,
    suspectTracks,
    recordBorderCheck,
    createInterInstitutionalExchange,
    updateExchangeStatus,
    createSpecializedRecord,
    recordSnicsAudit,
    triggerPartnerSosToPnc,
    createSuspectTrack,
    updateSuspectTrackStatus,
    createSnicsInvestigation,
  } = usePnc();

  // SOS Urgence Police panel
  const [showSosPanel, setShowSosPanel] = useState(false);
  const [sosPost, setSosPost] = useState(BORDER_POSTS[0]);
  const [sosProvince, setSosProvince] = useState('CD10');
  const [sosGps, setSosGps] = useState('-4.3858, 15.4446');
  const [sosSuspect, setSosSuspect] = useState('');
  const [sosSummary, setSosSummary] = useState('');
  const [sosFeedback, setSosFeedback] = useState<string | null>(null);

  // Suspect / Fugitive tracking form
  const [trackName, setTrackName] = useState('');
  const [trackStatus, setTrackStatus] = useState<SuspectTrackRecord['status']>('En fuite');
  const [trackLocation, setTrackLocation] = useState(BORDER_POSTS[0]);
  const [trackProvince, setTrackProvince] = useState('CD10');
  const [trackVehicle, setTrackVehicle] = useState('');
  const [trackUrgency, setTrackUrgency] = useState<SuspectTrackRecord['urgency']>('Critique');
  const [trackDetails, setTrackDetails] = useState('');
  const [trackFeedback, setTrackFeedback] = useState<string | null>(null);

  // Mini-base DGM -> PNC Investigation form
  const [miniTitle, setMiniTitle] = useState('');
  const [miniAgent, setMiniAgent] = useState(currentUser?.displayName || 'Officier DGM');
  const [miniDeadline, setMiniDeadline] = useState('');
  const [miniEvType, setMiniEvType] = useState<DossierEvidenceItem['type']>('Photo');
  const [miniEvTitle, setMiniEvTitle] = useState('');
  const [miniEvSeal, setMiniEvSeal] = useState('');
  const [miniFeedback, setMiniFeedback] = useState<string | null>(null);

  // Rapid verification form
  const [docNumber, setDocNumber] = useState('');
  const [docType, setDocType] = useState<'Passeport' | 'Laissez-passer' | 'Titre de voyage' | 'Visa'>(
    'Passeport'
  );
  const [holderName, setHolderName] = useState('');
  const [nationality, setNationality] = useState('Congolaise (RDC)');
  const [borderPost, setBorderPost] = useState(BORDER_POSTS[0]);
  const [documentAuthentic, setDocumentAuthentic] = useState(true);
  const [exitBanActive, setExitBanActive] = useState(false);
  const [administrativeStayBan, setAdministrativeStayBan] = useState(false);
  const [lostOrStolenDocument, setLostOrStolenDocument] = useState(false);
  const [issuingReference, setIssuingReference] = useState('');
  const [decisionSummary, setDecisionSummary] = useState('');
  const [checkFeedback, setCheckFeedback] = useState<string | null>(null);

  // Requisition reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Anomaly report form
  const [anomalyKind, setAnomalyKind] = useState(ANOMALY_TYPES[0]);
  const [anomalyPost, setAnomalyPost] = useState(BORDER_POSTS[0]);
  const [anomalyDocRef, setAnomalyDocRef] = useState('');
  const [anomalySubject, setAnomalySubject] = useState('');
  const [anomalyDetails, setAnomalyDetails] = useState('');
  const [anomalyMinorFlag, setAnomalyMinorFlag] = useState(false);
  const [anomalyNotice, setAnomalyNotice] = useState<string | null>(null);

  const dgmExchanges = useMemo(
    () =>
      snicsExchanges.filter(
        (ex) => ex.toInstitution === 'DGM' || ex.fromInstitution === 'DGM'
      ),
    [snicsExchanges]
  );

  const pendingRequisitions = useMemo(
    () =>
      dgmExchanges.filter(
        (ex) =>
          ex.toInstitution === 'DGM' &&
          (ex.status === 'Transmis' || ex.status === 'Validation requise')
      ),
    [dgmExchanges]
  );

  const dgmAudits = useMemo(
    () => snicsAccessAudits.filter((a) => a.institution === 'DGM'),
    [snicsAccessAudits]
  );

  const dgmSuspects = useMemo(
    () =>
      suspectTracks.filter(
        (s) => s.originInstitution === 'DGM' || s.sharedWithPnc
      ),
    [suspectTracks]
  );

  const dgmInvestigations = useMemo(
    () =>
      snicsInvestigations.filter(
        (i) => i.leadInstitution === 'DGM' || i.partnerInstitutions.includes('DGM')
      ),
    [snicsInvestigations]
  );

  const flaggedBorderChecks = useMemo(
    () =>
      snicsBorderChecks.filter(
        (b) =>
          !b.documentAuthentic ||
          b.activeWarrantFound ||
          b.exitBanActive ||
          b.lostOrStolenDocument ||
          b.administrativeStayBan
      ),
    [snicsBorderChecks]
  );

  const silentWarrantMatch = useMemo(() => {
    const q = holderName.trim().toLowerCase();
    if (q.length < 3) return null;
    return (
      snicsWarrants.find(
        (w) =>
          w.status === 'Actif' &&
          (w.subjectName.toLowerCase().includes(q) || q.includes(w.subjectName.toLowerCase()))
      ) ?? null
    );
  }, [holderName, snicsWarrants]);

  const handleSendSosToPnc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sosSummary.trim()) return;
    const ref = await triggerPartnerSosToPnc({
      originInstitution: 'DGM',
      postOrSector: sosPost,
      provinceCode: sosProvince,
      gps: sosGps.trim() || '-4.3858, 15.4446',
      summary: sosSummary.trim(),
      suspectName: sosSuspect.trim() || undefined,
    });
    setSosFeedback(`SOS ${ref} transmis à PNC COMMAND.`);
    setSosSuspect('');
    setSosSummary('');
    setShowSosPanel(false);
  };

  const handleCreateTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackName.trim() || !trackDetails.trim()) return;
    await createSuspectTrack({
      fullName: trackName.trim(),
      status: trackStatus,
      originInstitution: 'DGM',
      lastLocation: trackLocation,
      provinceCode: trackProvince,
      directionOrVehicle: trackVehicle.trim() || 'Poste frontalier',
      urgency: trackUrgency,
      details: trackDetails.trim(),
      sharedWithPnc: true,
    });
    setTrackName('');
    setTrackVehicle('');
    setTrackDetails('');
    setTrackFeedback('Signalement de suivi transmis à la PNC.');
  };

  const handleCreateMiniInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!miniTitle.trim()) return;
    await createSnicsInvestigation({
      title: miniTitle.trim(),
      opjName: miniAgent.trim() || 'Officier DGM',
      assignedInvestigators: [miniAgent.trim() || 'Officier DGM'],
      leadInstitution: 'DGM',
      partnerInstitutions: ['PNC'],
      judicialDeadline: miniDeadline,
      initialEvidence: miniEvTitle.trim()
        ? {
            type: miniEvType,
            title: miniEvTitle.trim(),
            sealNumber: miniEvSeal.trim() || `SCL-DGM-${String(Date.now()).slice(-4)}`,
            inventoryRef: `INV-DGM-${String(Date.now()).slice(-4)}`,
            electronicSignature: `SIG-DGM-${(currentUser?.displayName || 'OP').replace(/\s+/g, '').slice(0, 8)}`,
            custodyHistory: [`Saisie DGM (${currentUser?.displayName || 'Officier DGM'})`, 'Transmis à PNC COMMAND'],
            addedByInstitution: 'DGM',
          }
        : undefined,
    });
    setMiniTitle('');
    setMiniDeadline('');
    setMiniEvTitle('');
    setMiniEvSeal('');
    setMiniFeedback('Dossier DGM créé et transmis à PNC COMMAND.');
  };

  const handleRunVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docNumber.trim() || !holderName.trim()) return;
    const warrantDetected = Boolean(silentWarrantMatch);
    await recordBorderCheck({
      documentNumber: docNumber.trim().toUpperCase(),
      documentType: docType,
      holderName: holderName.trim(),
      nationality: nationality.trim() || 'Non précisée',
      borderPost,
      documentAuthentic,
      activeWarrantFound: warrantDetected,
      exitBanActive,
      officialAlertActive: warrantDetected,
      administrativeStayBan,
      lostOrStolenDocument,
      issuingReference: issuingReference.trim() || 'DGM-CTRL-DIRECT',
      verifiedByAgent: currentUser?.displayName || 'Officier DGM',
      decisionSummary:
        decisionSummary.trim() ||
        (warrantDetected
          ? `Alerte silencieuse (${silentWarrantMatch?.reference}) — Vérification physique requise`
          : documentAuthentic && !exitBanActive && !lostOrStolenDocument
          ? 'Passage autorisé'
          : 'Retenue administrative'),
    });
    setCheckFeedback(
      warrantDetected
        ? `ALERTE SILENCIEUSE : mandat ${silentWarrantMatch?.reference}.`
        : 'Contrôle migratoire enregistré.'
    );
    setDocNumber('');
    setHolderName('');
    setDecisionSummary('');
  };

  const handleSendRequisitionReply = async (exchangeId: string) => {
    const text = (replyDrafts[exchangeId] || '').trim();
    if (!text) return;
    await updateExchangeStatus(exchangeId, 'Répondu', text);
    setReplyDrafts((prev) => ({ ...prev, [exchangeId]: '' }));
  };

  const handleSubmitAnomaly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anomalyDetails.trim()) return;
    const title = `${anomalyKind} — ${anomalyPost}`;
    const fullContent = [
      `Poste frontalier : ${anomalyPost}`,
      anomalyDocRef.trim() ? `Document : ${anomalyDocRef.trim()}` : null,
      anomalySubject.trim() ? `Porteur : ${anomalySubject.trim()}` : null,
      anomalyMinorFlag ? 'PRIORITÉ PROTECTION : Mineur non accompagné / risque traite.' : null,
      `Constat DGM : ${anomalyDetails.trim()}`,
    ]
      .filter(Boolean)
      .join(' | ');

    await createInterInstitutionalExchange({
      kind: 'Alerte administrative',
      fromInstitution: 'DGM',
      toInstitution: 'PNC',
      subject: title,
      content: fullContent,
      confidentiality: anomalyMinorFlag ? 'Très Confidentiel' : 'Confidentiel',
      reliabilityLevel: 'Vérifié',
      provenance: `DGM — ${anomalyPost}`,
      reuseConditions: 'Enquête PNC et interception frontalière',
      expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString().slice(0, 10),
    });

    await createSpecializedRecord({
      category: 'document_falsifie',
      title,
      identifier: anomalyDocRef.trim() || 'SANS-REF-DOC',
      institution: 'DGM',
      status: anomalyMinorFlag ? 'Urgence Traite / Mineur' : 'Transmis PNC',
      details: fullContent,
    });

    setAnomalyNotice('Signalement transmis à la PNC.');
    setAnomalyDocRef('');
    setAnomalySubject('');
    setAnomalyDetails('');
    setAnomalyMinorFlag(false);
  };

  const subNav: Array<{ id: ScreenId; label: string; icon: string }> = [
    { id: 'dgm-dashboard', label: 'Tableau DGM', icon: 'flight_takeoff' },
    { id: 'dgm-requisitions', label: 'Réquisitions PNC', icon: 'inbox' },
    { id: 'dgm-verification', label: 'Vérification Migratoire', icon: 'badge' },
    { id: 'dgm-anomalies', label: 'Anomalies & Traite', icon: 'gpp_maybe' },
    { id: 'dgm-audit', label: 'Journal DGM', icon: 'history' },
  ];

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/dgm-logo_4de68148.png"
            alt="DGM"
            referrerPolicy="no-referrer"
            className="h-10 w-auto object-contain shrink-0 rounded bg-white p-0.5 border border-light-outline-variant"
          />
          <h1 className="font-headline text-headline-md text-light-on-surface truncate">
            DGM CONNECT
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSosPanel((v) => !v)}
            className="px-3.5 py-2 rounded-md bg-sos-red text-on-sos-red font-headline text-label-md hover:bg-light-error transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              sos
            </span>
            <span>SOS Urgence Police</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('live-chat')}
            className="px-3 py-2 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              forum
            </span>
            <span>Chat direct</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('ai-assistant')}
            className="px-3 py-2 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>Assistant IA</span>
          </button>
        </div>
      </header>

      <div className="bg-light-surface-container-low border-b border-light-outline-variant px-6 py-2 flex items-center gap-2 overflow-x-auto">
        {subNav.map((item) => {
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`px-3 py-1.5 rounded-md font-label text-label-md flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <main className="p-6 flex flex-col gap-6">
        {sosFeedback && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-md bg-success-container text-on-success-container font-body text-body-sm flex items-center justify-between gap-2"
          >
            <span>{sosFeedback}</span>
            <button
              type="button"
              onClick={() => setSosFeedback(null)}
              className="font-label text-label-sm underline"
            >
              Fermer
            </button>
          </div>
        )}

        {showSosPanel && (
          <form
            onSubmit={(e) => void handleSendSosToPnc(e)}
            className="bg-sos-container/30 border border-sos-red rounded-md p-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-sos-red">
                Appel SOS Urgence — Renfort PNC Immédiat
              </h2>
              <button
                type="button"
                onClick={() => setShowSosPanel(false)}
                className="font-label text-label-sm text-light-on-surface-variant hover:underline"
              >
                Fermer
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={sosPost}
                onChange={(e) => setSosPost(e.target.value)}
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              >
                {BORDER_POSTS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={sosProvince}
                onChange={(e) => setSosProvince(e.target.value)}
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              >
                {DRC_26_PROVINCES.map((p) => (
                  <option key={p.pcode} value={p.pcode}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={sosGps}
                onChange={(e) => setSosGps(e.target.value)}
                placeholder="Coordonnées GPS"
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
              />
              <input
                type="text"
                value={sosSuspect}
                onChange={(e) => setSosSuspect(e.target.value)}
                placeholder="Suspect / cible (optionnel)"
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={sosSummary}
                onChange={(e) => setSosSummary(e.target.value)}
                placeholder="Situation urgente à transmettre à la police (ex. tentative de fuite, refus d'obtempérer, individu armé)..."
                className="flex-1 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-md bg-sos-red text-on-sos-red font-headline text-label-md hover:bg-light-error whitespace-nowrap shrink-0"
              >
                Déclencher SOS vers PNC
              </button>
            </div>
          </form>
        )}

        {/* SCREEN 1: DGM DASHBOARD */}
        {activeScreen === 'dgm-dashboard' && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Réquisitions PNC
                </span>
                <p className="font-display text-display-lg text-sos-red tabular-nums mt-1">
                  {pendingRequisitions.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {dgmExchanges.length} échange(s)
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Contrôles frontaliers
                </span>
                <p className="font-display text-display-lg text-light-on-surface tabular-nums mt-1">
                  {snicsBorderChecks.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {flaggedBorderChecks.length} alerte(s) active(s)
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Suspects &amp; fugitifs suivis
                </span>
                <p className="font-display text-display-lg text-warning tabular-nums mt-1">
                  {dgmSuspects.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {snicsWarrants.filter((w) => w.status === 'Actif').length} mandat(s) actif(s)
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Dossiers transmis PNC
                </span>
                <p className="font-display text-display-lg text-light-primary tabular-nums mt-1">
                  {dgmInvestigations.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {dgmAudits.length} consultation(s) auditée(s)
                </span>
              </article>
            </section>

            {/* Suspects en fuite & Mini-base DGM -> PNC */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Suspect / Fugitive tracking */}
              <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Suivi des suspects &amp; personnes en fuite
                </h2>
                {trackFeedback && (
                  <p className="p-2.5 rounded-md bg-success-container text-on-success-container text-body-sm">
                    {trackFeedback}
                  </p>
                )}
                <form onSubmit={(e) => void handleCreateTrack(e)} className="flex flex-col gap-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={trackName}
                      onChange={(e) => setTrackName(e.target.value)}
                      placeholder="Nom complet / alias suspect *"
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <select
                      value={trackStatus}
                      onChange={(e) => setTrackStatus(e.target.value as SuspectTrackRecord['status'])}
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    >
                      <option value="En fuite">En fuite</option>
                      <option value="Sous surveillance">Sous surveillance</option>
                      <option value="Localisé">Localisé</option>
                      <option value="Intercepté">Intercepté</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={trackLocation}
                      onChange={(e) => setTrackLocation(e.target.value)}
                      className="sm:col-span-2 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    >
                      {BORDER_POSTS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <select
                      value={trackProvince}
                      onChange={(e) => setTrackProvince(e.target.value)}
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    >
                      {DRC_26_PROVINCES.map((p) => (
                        <option key={p.pcode} value={p.pcode}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={trackVehicle}
                      onChange={(e) => setTrackVehicle(e.target.value)}
                      placeholder="Direction / Vol / Véhicule"
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <select
                      value={trackUrgency}
                      onChange={(e) =>
                        setTrackUrgency(e.target.value as SuspectTrackRecord['urgency'])
                      }
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    >
                      <option value="Critique">Urgence Critique</option>
                      <option value="Élevée">Urgence Élevée</option>
                      <option value="Normale">Normale</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={trackDetails}
                    onChange={(e) => setTrackDetails(e.target.value)}
                    placeholder="Signalement physique, document utilisé, itinéraire..."
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary"
                  >
                    Enregistrer suivi &amp; alerter PNC
                  </button>
                </form>

                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pt-2 border-t border-light-outline-variant">
                  {dgmSuspects.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-headline text-title-sm text-light-on-surface truncate">
                          <span className="font-mono text-light-primary mr-2">{s.reference}</span>
                          {s.fullName}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                          {s.lastLocation} · {s.directionOrVehicle}
                        </p>
                      </div>
                      <select
                        value={s.status}
                        onChange={(e) =>
                          void updateSuspectTrackStatus(
                            s.id,
                            e.target.value as SuspectTrackRecord['status']
                          )
                        }
                        className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface text-label-sm"
                      >
                        <option value="En fuite">En fuite</option>
                        <option value="Sous surveillance">Sous surveillance</option>
                        <option value="Localisé">Localisé</option>
                        <option value="Intercepté">Intercepté</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Mini-base Enquêtes / Preuves -> Envoi PNC */}
              <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Mini-base Dossiers &amp; Preuves → Envoi PNC
                </h2>
                {miniFeedback && (
                  <p className="p-2.5 rounded-md bg-success-container text-on-success-container text-body-sm">
                    {miniFeedback}
                  </p>
                )}
                <form
                  onSubmit={(e) => void handleCreateMiniInvestigation(e)}
                  className="flex flex-col gap-2.5"
                >
                  <input
                    type="text"
                    required
                    value={miniTitle}
                    onChange={(e) => setMiniTitle(e.target.value)}
                    placeholder="Objet du dossier suspect / infraction frontalière *"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={miniAgent}
                      onChange={(e) => setMiniAgent(e.target.value)}
                      placeholder="Officier DGM rédacteur"
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <input
                      type="date"
                      value={miniDeadline}
                      onChange={(e) => setMiniDeadline(e.target.value)}
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={miniEvType}
                      onChange={(e) => setMiniEvType(e.target.value as DossierEvidenceItem['type'])}
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    >
                      <option value="Photo">Photo</option>
                      <option value="PDF">Document PDF</option>
                      <option value="Vidéo">Vidéo</option>
                      <option value="Audio">Audio</option>
                      <option value="Rapport expertise">Rapport</option>
                    </select>
                    <input
                      type="text"
                      value={miniEvTitle}
                      onChange={(e) => setMiniEvTitle(e.target.value)}
                      placeholder="Pièce / Preuve jointe"
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <input
                      type="text"
                      value={miniEvSeal}
                      onChange={(e) => setMiniEvSeal(e.target.value)}
                      placeholder="N° scellé"
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95"
                  >
                    Créer dossier &amp; envoyer à la PNC
                  </button>
                </form>

                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pt-2 border-t border-light-outline-variant">
                  {dgmInvestigations.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-headline text-title-sm text-light-on-surface truncate">
                          <span className="font-mono text-light-primary mr-2">
                            {inv.dossierNumber}
                          </span>
                          {inv.title}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {inv.leadInstitution} → {inv.partnerInstitutions.join(', ') || 'PNC'} ·{' '}
                          {(inv.evidences ?? []).length} preuve(s)
                        </p>
                      </div>
                      <span className="font-label text-label-sm text-light-primary shrink-0">
                        {inv.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Cross-Border Flows */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Contrôles frontaliers récents
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('dgm-verification')}
                  className="min-h-9 px-4 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary whitespace-nowrap"
                >
                  Nouveau contrôle documentaire
                </button>
              </div>

              {snicsBorderChecks.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center border border-dashed border-light-outline-variant rounded-md">
                  Aucun contrôle migratoire enregistré.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                        <th className="py-2.5 pr-4">Document</th>
                        <th className="py-2.5 pr-4">Titulaire</th>
                        <th className="py-2.5 pr-4">Poste frontalier</th>
                        <th className="py-2.5 pr-4">Indicateurs</th>
                        <th className="py-2.5 pr-4">Décision</th>
                        <th className="py-2.5">Horodatage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
                      {snicsBorderChecks.slice(0, 12).map((chk) => {
                        const isFlagged =
                          !chk.documentAuthentic ||
                          chk.activeWarrantFound ||
                          chk.exitBanActive ||
                          chk.lostOrStolenDocument;
                        return (
                          <tr key={chk.id}>
                            <td className="py-2.5 pr-4 font-mono tabular-nums text-light-primary">
                              {chk.documentType} · {chk.documentNumber}
                            </td>
                            <td className="py-2.5 pr-4 font-headline text-title-sm text-light-on-surface">
                              {chk.holderName}
                            </td>
                            <td className="py-2.5 pr-4 text-light-on-surface-variant">
                              {chk.borderPost}
                            </td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={`font-label text-label-sm ${
                                  isFlagged ? 'text-sos-red' : 'text-success'
                                }`}
                              >
                                {chk.activeWarrantFound
                                  ? 'Mandat actif détecté'
                                  : !chk.documentAuthentic
                                  ? 'Document altéré'
                                  : chk.exitBanActive
                                  ? 'Interdiction de sortie'
                                  : chk.lostOrStolenDocument
                                  ? 'Document volé/perdu'
                                  : 'Conforme'}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 text-light-on-surface">
                              {chk.decisionSummary}
                            </td>
                            <td className="py-2.5 font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                              {chk.checkedAt}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* SCREEN 2: DGM REQUISITIONS FROM PNC */}
        {activeScreen === 'dgm-requisitions' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Réquisitions PNC ({dgmExchanges.length})
            </h2>

            {dgmExchanges.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                Aucune réquisition adressée à la DGM.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {dgmExchanges.map((ex) => (
                  <article
                    key={ex.id}
                    className="border border-light-outline-variant rounded-md p-4 flex flex-col gap-3 bg-light-surface-container-low"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-body-sm">
                        <span className="font-mono text-light-primary">{ex.reference}</span>
                        <span className="text-light-on-surface-variant">·</span>
                        <span className="font-headline text-title-sm text-light-on-surface">
                          {ex.subject}
                        </span>
                      </div>
                      <span
                        className={`font-label text-label-sm ${
                          ex.status === 'Répondu' ? 'text-success' : 'text-sos-red'
                        }`}
                      >
                        {ex.status} · {ex.confidentiality}
                      </span>
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface">{ex.content}</p>
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      {ex.fromInstitution} → {ex.toInstitution} · {ex.provenance} · Échéance{' '}
                      {ex.expiresAt}
                    </p>

                    {ex.responseText ? (
                      <div className="rounded-md bg-success-container/60 p-3 font-body text-body-sm text-on-success-container">
                        <strong>Réponse DGM :</strong> {ex.responseText}
                      </div>
                    ) : (
                      ex.toInstitution === 'DGM' && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={replyDrafts[ex.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [ex.id]: e.target.value }))
                            }
                            placeholder="Réponse officielle DGM..."
                            className="flex-1 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSendRequisitionReply(ex.id)}
                            className="px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary whitespace-nowrap"
                          >
                            Transmettre à la PNC
                          </button>
                        </div>
                      )
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SCREEN 3: RAPID MIGRATORY VERIFICATION */}
        {activeScreen === 'dgm-verification' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => void handleRunVerification(e)}
              className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4"
            >
              <h2 className="font-headline text-title-md text-light-on-surface">
                Vérification migratoire rapide
              </h2>

              {silentWarrantMatch && (
                <div
                  role="alert"
                  className="p-3.5 rounded-md bg-sos-container text-on-sos-container font-body text-body-sm"
                >
                  <strong>ALERTE SILENCIEUSE MANDAT ACTIF :</strong>{' '}
                  <span className="font-mono">{silentWarrantMatch.reference}</span> (
                  {silentWarrantMatch.warrantType} — {silentWarrantMatch.issuingAuthority}).
                </div>
              )}

              {checkFeedback && (
                <div
                  role="status"
                  className="p-3.5 rounded-md bg-info-container text-on-info-container font-body text-body-sm"
                >
                  {checkFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Type de document
                  </span>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as typeof docType)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    <option value="Passeport">Passeport</option>
                    <option value="Visa">Visa</option>
                    <option value="Laissez-passer">Laissez-passer</option>
                    <option value="Titre de voyage">Titre de voyage / Carte résident</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Numéro de document
                  </span>
                  <input
                    type="text"
                    required
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    placeholder="Ex. OP-4829103"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Nom complet du porteur
                  </span>
                  <input
                    type="text"
                    required
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    placeholder="Nom, postnom et prénom"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Nationalité</span>
                  <input
                    type="text"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Poste frontalier
                  </span>
                  <select
                    value={borderPost}
                    onChange={(e) => setBorderPost(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    {BORDER_POSTS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Référence réquisition PNC
                  </span>
                  <input
                    type="text"
                    value={issuingReference}
                    onChange={(e) => setIssuingReference(e.target.value)}
                    placeholder="Ex. REQ-DGM-2026-04"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border border-light-outline-variant rounded-md p-3 bg-light-surface-container-low text-body-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={documentAuthentic}
                    onChange={(e) => setDocumentAuthentic(e.target.checked)}
                  />
                  <span>Document authentique</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={exitBanActive}
                    onChange={(e) => setExitBanActive(e.target.checked)}
                  />
                  <span>Interdiction de sortie</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={lostOrStolenDocument}
                    onChange={(e) => setLostOrStolenDocument(e.target.checked)}
                  />
                  <span>Document volé / perdu</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={administrativeStayBan}
                    onChange={(e) => setAdministrativeStayBan(e.target.checked)}
                  />
                  <span>Interdiction de séjour</span>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Décision</span>
                <textarea
                  rows={2}
                  value={decisionSummary}
                  onChange={(e) => setDecisionSummary(e.target.value)}
                  placeholder="Observations de l'officier..."
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary"
              >
                Valider &amp; enregistrer
              </button>
            </form>

            <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h3 className="font-headline text-title-md text-light-on-surface">
                Mandats PNC actifs aux frontières
              </h3>
              <div className="flex flex-col gap-2.5 max-h-[480px] overflow-y-auto">
                {snicsWarrants
                  .filter((w) => w.status === 'Actif')
                  .map((w) => (
                    <div
                      key={w.id}
                      className="rounded-md border border-light-outline-variant p-3 bg-light-surface-container-low flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-label-sm text-sos-red">{w.reference}</span>
                        <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                          {w.validUntil}
                        </span>
                      </div>
                      <p className="font-headline text-title-sm text-light-on-surface">
                        {w.subjectName} — {w.warrantType}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {w.issuingAuthority} · {w.diffusionRestrictions}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          </section>
        )}

        {/* SCREEN 4: DOCUMENTARY ANOMALIES & TRAFFICKING */}
        {activeScreen === 'dgm-anomalies' && (
          <section className="max-w-3xl bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Signalement d&apos;anomalies documentaires &amp; traite
            </h2>

            {anomalyNotice && (
              <div
                role="status"
                className="p-3.5 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
              >
                {anomalyNotice}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitAnomaly(e)} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Catégorie</span>
                  <select
                    value={anomalyKind}
                    onChange={(e) => setAnomalyKind(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    {ANOMALY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Poste frontalier
                  </span>
                  <select
                    value={anomalyPost}
                    onChange={(e) => setAnomalyPost(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    {BORDER_POSTS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Numéro document suspect
                  </span>
                  <input
                    type="text"
                    value={anomalyDocRef}
                    onChange={(e) => setAnomalyDocRef(e.target.value)}
                    placeholder="Ex. PASS-FAKE-902"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Identité déclarée
                  </span>
                  <input
                    type="text"
                    value={anomalySubject}
                    onChange={(e) => setAnomalySubject(e.target.value)}
                    placeholder="Nom du porteur"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-body-sm text-sos-red font-headline">
                <input
                  type="checkbox"
                  checked={anomalyMinorFlag}
                  onChange={(e) => setAnomalyMinorFlag(e.target.checked)}
                />
                <span>Priorité : mineur non accompagné ou traite</span>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Détails &amp; indices
                </span>
                <textarea
                  rows={4}
                  required
                  value={anomalyDetails}
                  onChange={(e) => setAnomalyDetails(e.target.value)}
                  placeholder="Incohérence biométrique, vol ou véhicule impliqué..."
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <button
                type="submit"
                className="w-fit min-h-10 px-5 py-2 rounded-md bg-sos-red text-on-sos-red font-headline text-label-md hover:bg-light-error"
              >
                Transmettre à la PNC
              </button>
            </form>
          </section>
        )}

        {/* SCREEN 5: STRICT DGM AUDIT LOG */}
        {activeScreen === 'dgm-audit' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Journal d&apos;audit DGM
              </h2>
              <button
                type="button"
                onClick={() =>
                  void recordSnicsAudit(
                    'EXPORT_AUDIT_DGM',
                    'DGM-AUDIT-LOCAL',
                    'Contrôle périodique DGM'
                  )
                }
                className="px-3.5 py-2 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
              >
                Horodater un contrôle interne
              </button>
            </div>

            {dgmAudits.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center border border-dashed border-light-outline-variant rounded-md">
                Aucune trace enregistrée.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                      <th className="py-2 pr-4">Horodatage</th>
                      <th className="py-2 pr-4">Opérateur</th>
                      <th className="py-2 pr-4">Action</th>
                      <th className="py-2 pr-4">Référence</th>
                      <th className="py-2 pr-4">Motif</th>
                      <th className="py-2">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
                    {dgmAudits.map((aud) => (
                      <tr key={aud.id}>
                        <td className="py-2 pr-4 font-mono tabular-nums text-light-on-surface-variant">
                          {aud.timestamp}
                        </td>
                        <td className="py-2 pr-4">{aud.operator}</td>
                        <td className="py-2 pr-4 font-headline text-title-sm">{aud.action}</td>
                        <td className="py-2 pr-4 font-mono">{aud.targetRef}</td>
                        <td className="py-2 pr-4 text-light-on-surface-variant">
                          {aud.justification}
                        </td>
                        <td className="py-2 font-label text-label-sm text-light-primary">
                          {aud.outcome}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
