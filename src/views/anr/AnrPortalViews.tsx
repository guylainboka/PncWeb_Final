import React, { useMemo, useState } from 'react';
import { SnicsAiCenterTab } from '../../components/snics/SnicsAiCenterTab';
import { usePnc } from '../../context/PncContext';
import { DRC_26_PROVINCES } from '../../data/drcGeoCatalog';
import type {
  AnrSecureNote,
  DossierEvidenceItem,
  ScreenId,
  SuspectTrackRecord,
  UnconfirmedIntelRecord,
} from '../../types/pnc';

const THREAT_CATEGORIES = [
  'Alerte enlèvement / séquestration imminente',
  'Mouvement de réseau criminel armé transprovincial',
  'Menace contre une infrastructure stratégique',
  'Tentative de corruption / infiltration institutionnelle',
  'Renseignement opérationnel urgent (sûreté intérieure)',
];

export const AnrPortalViews: React.FC = () => {
  const {
    activeScreen,
    navigate,
    currentUser,
    snicsExchanges,
    anrSecureNotes,
    snicsUnconfirmedIntel,
    snicsAccessAudits,
    snicsInvestigations,
    suspectTracks,
    createAnrSecureNote,
    lockAnrSecureNote,
    createInterInstitutionalExchange,
    updateExchangeStatus,
    createUnconfirmedIntel,
    decideUnconfirmedIntel,
    triggerPartnerSosToPnc,
    createSuspectTrack,
    updateSuspectTrackStatus,
    createSnicsInvestigation,
  } = usePnc();

  // SOS Urgence Police panel
  const [showSosPanel, setShowSosPanel] = useState(false);
  const [sosSector, setSosSector] = useState('Kinshasa — Secteur Stratégique');
  const [sosProvince, setSosProvince] = useState('CD10');
  const [sosGps, setSosGps] = useState('-4.3039, 15.3081');
  const [sosSuspect, setSosSuspect] = useState('');
  const [sosSummary, setSosSummary] = useState('');
  const [sosFeedback, setSosFeedback] = useState<string | null>(null);

  // Suspect / Fugitive tracking form
  const [trackName, setTrackName] = useState('');
  const [trackStatus, setTrackStatus] = useState<SuspectTrackRecord['status']>('Sous surveillance');
  const [trackLocation, setTrackLocation] = useState('Kinshasa — Gombe');
  const [trackProvince, setTrackProvince] = useState('CD10');
  const [trackVehicle, setTrackVehicle] = useState('');
  const [trackUrgency, setTrackUrgency] = useState<SuspectTrackRecord['urgency']>('Critique');
  const [trackDetails, setTrackDetails] = useState('');
  const [trackFeedback, setTrackFeedback] = useState<string | null>(null);

  // Mini-base ANR -> PNC Investigation form
  const [miniTitle, setMiniTitle] = useState('');
  const [miniAgent, setMiniAgent] = useState(currentUser?.displayName || 'Analyste ANR');
  const [miniDeadline, setMiniDeadline] = useState('');
  const [miniEvType, setMiniEvType] = useState<DossierEvidenceItem['type']>('Rapport expertise');
  const [miniEvTitle, setMiniEvTitle] = useState('');
  const [miniEvSeal, setMiniEvSeal] = useState('');
  const [miniFeedback, setMiniFeedback] = useState<string | null>(null);

  // Declassified Note Composer
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSummary, setNoteSummary] = useState('');
  const [internalSourceRef, setInternalSourceRef] = useState('');
  const [reliabilityLevel, setReliabilityLevel] =
    useState<AnrSecureNote['reliabilityLevel']>('Corroboré');
  const [targetInstitution, setTargetInstitution] =
    useState<AnrSecureNote['targetInstitution']>('PNC');
  const [designatedInvestigator, setDesignatedInvestigator] = useState('');
  const [expiresAt, setExpiresAt] = useState(
    new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10)
  );
  const [singleRead, setSingleRead] = useState(true);
  const [preventPrint, setPreventPrint] = useState(true);
  const [noteNotice, setNoteNotice] = useState<string | null>(null);

  // Preventive Alert Composer
  const [alertThreatType, setAlertThreatType] = useState(THREAT_CATEGORIES[0]);
  const [alertProvince, setAlertProvince] = useState('KIN — Kinshasa');
  const [alertDetails, setAlertDetails] = useState('');
  const [alertUrgency, setAlertUrgency] = useState<'Confidentiel' | 'Très Confidentiel'>(
    'Très Confidentiel'
  );
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  // Unconfirmed Intel Form
  const [intelSource, setIntelSource] = useState('');
  const [intelSummary, setIntelSummary] = useState('');
  const [intelReliability, setIntelReliability] =
    useState<UnconfirmedIntelRecord['reliability']>('À corroborer');

  // Requisition Reply Drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const anrExchanges = useMemo(
    () =>
      snicsExchanges.filter(
        (ex) => ex.toInstitution === 'ANR' || ex.fromInstitution === 'ANR'
      ),
    [snicsExchanges]
  );

  const pendingPncRequests = useMemo(
    () =>
      anrExchanges.filter(
        (ex) =>
          ex.toInstitution === 'ANR' &&
          (ex.status === 'Transmis' || ex.status === 'Validation requise')
      ),
    [anrExchanges]
  );

  const anrAudits = useMemo(
    () => snicsAccessAudits.filter((a) => a.institution === 'ANR'),
    [snicsAccessAudits]
  );

  const anrSuspects = useMemo(
    () =>
      suspectTracks.filter(
        (s) => s.originInstitution === 'ANR' || s.sharedWithPnc
      ),
    [suspectTracks]
  );

  const anrInvestigations = useMemo(
    () =>
      snicsInvestigations.filter(
        (i) => i.leadInstitution === 'ANR' || i.partnerInstitutions.includes('ANR')
      ),
    [snicsInvestigations]
  );

  const handleSendSosToPnc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sosSummary.trim()) return;
    const ref = await triggerPartnerSosToPnc({
      originInstitution: 'ANR',
      postOrSector: sosSector.trim() || 'Secteur ANR',
      provinceCode: sosProvince,
      gps: sosGps.trim() || '-4.3039, 15.3081',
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
      originInstitution: 'ANR',
      lastLocation: trackLocation.trim() || 'Secteur sous surveillance',
      provinceCode: trackProvince,
      directionOrVehicle: trackVehicle.trim() || 'Itinéraire suivi',
      urgency: trackUrgency,
      details: trackDetails.trim(),
      sharedWithPnc: true,
    });
    setTrackName('');
    setTrackVehicle('');
    setTrackDetails('');
    setTrackFeedback('Suivi enregistré et transmis à la PNC.');
  };

  const handleCreateMiniInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!miniTitle.trim()) return;
    await createSnicsInvestigation({
      title: miniTitle.trim(),
      opjName: miniAgent.trim() || 'Analyste ANR',
      assignedInvestigators: [miniAgent.trim() || 'Analyste ANR'],
      leadInstitution: 'ANR',
      partnerInstitutions: ['PNC'],
      judicialDeadline: miniDeadline,
      initialEvidence: miniEvTitle.trim()
        ? {
            type: miniEvType,
            title: miniEvTitle.trim(),
            sealNumber: miniEvSeal.trim() || `SCL-ANR-${String(Date.now()).slice(-4)}`,
            inventoryRef: `INV-ANR-${String(Date.now()).slice(-4)}`,
            electronicSignature: `SIG-ANR-${(currentUser?.displayName || 'ANR').replace(/\s+/g, '').slice(0, 8)}`,
            custodyHistory: [`Saisie ANR (${currentUser?.displayName || 'Analyste ANR'})`, 'Transmis à PNC COMMAND'],
            addedByInstitution: 'ANR',
          }
        : undefined,
    });
    setMiniTitle('');
    setMiniDeadline('');
    setMiniEvTitle('');
    setMiniEvSeal('');
    setMiniFeedback('Dossier ANR créé et transmis à PNC COMMAND.');
  };

  const handlePublishSecureNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteSummary.trim() || !designatedInvestigator.trim()) return;
    await createAnrSecureNote({
      title: noteTitle.trim(),
      declassifiedSummary: noteSummary.trim(),
      internalSourceRef: internalSourceRef.trim() || undefined,
      reliabilityLevel,
      targetInstitution,
      designatedInvestigator: designatedInvestigator.trim(),
      expiresAt,
      singleRead,
      preventPrint,
    });
    setNoteNotice(`Note transmise vers ${targetInstitution}.`);
    setNoteTitle('');
    setNoteSummary('');
    setInternalSourceRef('');
    setDesignatedInvestigator('');
  };

  const handleSendPreventiveAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertDetails.trim()) return;
    await createInterInstitutionalExchange({
      kind: 'Alerte administrative',
      fromInstitution: 'ANR',
      toInstitution: 'PNC',
      subject: `[ALERTE PRÉVENTIVE ANR] ${alertThreatType} — ${alertProvince}`,
      content: alertDetails.trim(),
      confidentiality: alertUrgency,
      reliabilityLevel: 'Vérifié',
      provenance: 'ANR — Cellule Veille (Source protégée)',
      reuseConditions: 'Exploitation opérationnelle PNC uniquement',
      expiresAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 10),
    });
    setAlertNotice('Alerte préventive transmise à PNC COMMAND.');
    setAlertDetails('');
  };

  const handleAddUnconfirmedIntel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intelSource.trim() || !intelSummary.trim()) return;
    await createUnconfirmedIntel({
      source: intelSource.trim(),
      receivedDate: new Date().toISOString().slice(0, 10),
      subjectSummary: intelSummary.trim(),
      reliability: intelReliability,
      ownerInstitution: 'ANR',
    });
    setIntelSource('');
    setIntelSummary('');
  };

  const handleReplyPncRequest = async (exchangeId: string) => {
    const text = (replyDrafts[exchangeId] || '').trim();
    if (!text) return;
    await updateExchangeStatus(exchangeId, 'Répondu', text);
    setReplyDrafts((prev) => ({ ...prev, [exchangeId]: '' }));
  };

  const subNav: Array<{ id: ScreenId; label: string; icon: string }> = [
    { id: 'anr-dashboard', label: 'Sas ANR', icon: 'shield_lock' },
    { id: 'anr-declassify', label: 'Déclassification', icon: 'enhanced_encryption' },
    { id: 'anr-preventive', label: 'Alerte Préventive', icon: 'notification_important' },
    { id: 'anr-crosscheck', label: 'Recoupement 26 Prov.', icon: 'hub' },
    { id: 'anr-liaison', label: 'Liaison & Audit', icon: 'forum' },
  ];

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      {/* ANR Header: STRICTLY TEXT ONLY (no logo/crest image) */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-headline text-headline-md text-light-on-surface tracking-tight truncate">
            ANR CONNECT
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
                  ? 'bg-brand-navy text-on-brand-navy'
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
                Appel SOS Urgence — Intervention PNC Immédiate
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
              <input
                type="text"
                required
                value={sosSector}
                onChange={(e) => setSosSector(e.target.value)}
                placeholder="Secteur / Lieu"
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              />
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
                placeholder="Cible / Suspect (optionnel)"
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={sosSummary}
                onChange={(e) => setSosSummary(e.target.value)}
                placeholder="Motif d'intervention immédiate PNC..."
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

        {/* SCREEN 1: ANR SAS DASHBOARD */}
        {activeScreen === 'anr-dashboard' && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Sollicitations PNC
                </span>
                <p className="font-display text-display-lg text-sos-red tabular-nums mt-1">
                  {pendingPncRequests.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {anrExchanges.length} échange(s)
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Notes déclassifiées
                </span>
                <p className="font-display text-display-lg text-light-primary tabular-nums mt-1">
                  {anrSecureNotes.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {anrSecureNotes.filter((n) => !n.locked).length} active(s) ·{' '}
                  {anrSecureNotes.filter((n) => n.locked).length} verrouillée(s)
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Suspects &amp; fugitifs suivis
                </span>
                <p className="font-display text-display-lg text-warning tabular-nums mt-1">
                  {anrSuspects.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {snicsUnconfirmedIntel.length} signal(aux) isolé(s)
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Dossiers transmis PNC
                </span>
                <p className="font-display text-display-lg text-light-on-surface tabular-nums mt-1">
                  {anrInvestigations.length}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {anrAudits.length} audit(s) ANR
                </span>
              </article>
            </section>

            {/* Suspect tracking + Mini-base ANR -> PNC */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                      placeholder="Nom complet / alias cible *"
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
                    <select
                      value={trackStatus}
                      onChange={(e) => setTrackStatus(e.target.value as SuspectTrackRecord['status'])}
                      className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    >
                      <option value="Sous surveillance">Sous surveillance</option>
                      <option value="En fuite">En fuite</option>
                      <option value="Localisé">Localisé</option>
                      <option value="Intercepté">Intercepté</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      value={trackLocation}
                      onChange={(e) => setTrackLocation(e.target.value)}
                      placeholder="Dernière localisation"
                      className="sm:col-span-2 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                    />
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
                      placeholder="Direction / Véhicule / Plaque"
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
                    placeholder="Informations exploitables pour interception PNC..."
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95"
                  >
                    Enregistrer suivi &amp; partager à la PNC
                  </button>
                </form>

                <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pt-2 border-t border-light-outline-variant">
                  {anrSuspects.map((s) => (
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
                        <option value="Sous surveillance">Sous surveillance</option>
                        <option value="En fuite">En fuite</option>
                        <option value="Localisé">Localisé</option>
                        <option value="Intercepté">Intercepté</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Mini-base Enquêtes &amp; Preuves → Envoi PNC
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
                    placeholder="Intitulé de l'enquête / suspect à transmettre *"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={miniAgent}
                      onChange={(e) => setMiniAgent(e.target.value)}
                      placeholder="Responsable ANR"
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
                      <option value="Rapport expertise">Rapport</option>
                      <option value="PDF">Document PDF</option>
                      <option value="Photo">Photo</option>
                      <option value="Audio">Audio</option>
                      <option value="Vidéo">Vidéo</option>
                    </select>
                    <input
                      type="text"
                      value={miniEvTitle}
                      onChange={(e) => setMiniEvTitle(e.target.value)}
                      placeholder="Pièce déclassifiée jointe"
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
                    className="px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary"
                  >
                    Créer dossier &amp; envoyer à la PNC
                  </button>
                </form>

                <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pt-2 border-t border-light-outline-variant">
                  {anrInvestigations.map((inv) => (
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

            {/* Sollicitations PNC */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Sollicitations PNC ({anrExchanges.length})
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('anr-declassify')}
                  className="px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-label text-label-md hover:opacity-95"
                >
                  Rédiger une note déclassifiée
                </button>
              </div>

              {anrExchanges.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                  Aucune sollicitation reçue.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {anrExchanges.map((ex) => (
                    <article
                      key={ex.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-headline text-title-sm text-light-on-surface">
                          <span className="font-mono text-light-primary mr-2">{ex.reference}</span>
                          {ex.subject}
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          {ex.fromInstitution} → {ex.toInstitution} · {ex.status}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface">{ex.content}</p>
                      {ex.responseText ? (
                        <div className="rounded-md bg-success-container/60 p-3 font-body text-body-sm text-on-success-container">
                          <strong>Réponse ANR :</strong> {ex.responseText}
                        </div>
                      ) : (
                        ex.toInstitution === 'ANR' && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={replyDrafts[ex.id] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [ex.id]: e.target.value }))
                              }
                              placeholder="Réponse expurgée de toute source interne..."
                              className="flex-1 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                            />
                            <button
                              type="button"
                              onClick={() => void handleReplyPncRequest(ex.id)}
                              className="px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-label text-label-md whitespace-nowrap"
                            >
                              Répondre via sas
                            </button>
                          </div>
                        )
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* SCREEN 2: DECLASSIFICATION & ACCESS-LOCKED NOTES */}
        {activeScreen === 'anr-declassify' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => void handlePublishSecureNote(e)}
              className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4"
            >
              <h2 className="font-headline text-title-md text-light-on-surface">
                Déclassification &amp; partage ciblé
              </h2>

              {noteNotice && (
                <div
                  role="status"
                  className="p-3 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
                >
                  {noteNotice}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Objet</span>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Ex. Ramification réseau enlèvement Kinshasa-Est"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Référence source interne ANR (masquée)
                </span>
                <input
                  type="text"
                  value={internalSourceRef}
                  onChange={(e) => setInternalSourceRef(e.target.value)}
                  placeholder="Code cellule ou source humaine"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Synthèse déclassifiée
                </span>
                <textarea
                  rows={4}
                  required
                  value={noteSummary}
                  onChange={(e) => setNoteSummary(e.target.value)}
                  placeholder="Faits exploitables, lieux, plaques..."
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Destinataire</span>
                  <select
                    value={targetInstitution}
                    onChange={(e) =>
                      setTargetInstitution(e.target.value as AnrSecureNote['targetInstitution'])
                    }
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    <option value="PNC">PNC COMMAND</option>
                    <option value="DGM">DGM CONNECT</option>
                    <option value="Justice">Parquet / Justice</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Enquêteur / OPJ désigné
                  </span>
                  <input
                    type="text"
                    required
                    value={designatedInvestigator}
                    onChange={(e) => setDesignatedInvestigator(e.target.value)}
                    placeholder="Ex. Commissaire / OPJ"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Fiabilité</span>
                  <select
                    value={reliabilityLevel}
                    onChange={(e) =>
                      setReliabilityLevel(e.target.value as AnrSecureNote['reliabilityLevel'])
                    }
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    <option value="Vérifié">Vérifié</option>
                    <option value="Corroboré">Corroboré</option>
                    <option value="À confirmer">À confirmer</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Expiration</span>
                  <input
                    type="date"
                    required
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-2 border border-light-outline-variant rounded-md p-3 bg-light-surface-container-low text-body-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={singleRead}
                    onChange={(e) => setSingleRead(e.target.checked)}
                  />
                  <span>Verrouillage après lecture unique</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={preventPrint}
                    onChange={(e) => setPreventPrint(e.target.checked)}
                  />
                  <span>Interdire impression et copie</span>
                </label>
              </div>

              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95"
              >
                Transmettre la note déclassifiée
              </button>
            </form>

            <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h3 className="font-headline text-title-md text-light-on-surface">
                Notes transmises ({anrSecureNotes.length})
              </h3>
              {anrSecureNotes.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                  Aucune note déclassifiée émise.
                </p>
              ) : (
                <div className="flex flex-col gap-3 max-h-[540px] overflow-y-auto">
                  {anrSecureNotes.map((note) => (
                    <article
                      key={note.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-label-sm text-light-primary">
                          {note.reference} → {note.targetInstitution}
                        </span>
                        <span
                          className={`font-label text-label-sm ${
                            note.locked ? 'text-sos-red' : 'text-success'
                          }`}
                        >
                          {note.locked
                            ? 'Verrouillée'
                            : `Active · ${note.readCount} lecture(s)`}
                        </span>
                      </div>
                      <h4 className="font-headline text-title-sm text-light-on-surface">
                        {note.title}
                      </h4>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {note.designatedInvestigator} · Expire {note.expiresAt}
                      </p>
                      {note.internalSourceRef && (
                        <p className="font-mono text-label-sm text-warning">
                          Source interne : {note.internalSourceRef}
                        </p>
                      )}
                      {!note.locked && (
                        <button
                          type="button"
                          onClick={() => void lockAnrSecureNote(note.id)}
                          className="w-fit px-3 py-1.5 rounded-md border border-sos-red text-sos-red font-label text-label-sm hover:bg-sos-container"
                        >
                          Verrouiller
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* SCREEN 3: PREVENTIVE ALERTS */}
        {activeScreen === 'anr-preventive' && (
          <section className="max-w-3xl bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Alerte préventive imminente vers PNC
            </h2>

            {alertNotice && (
              <div
                role="status"
                className="p-3 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
              >
                {alertNotice}
              </div>
            )}

            <form
              onSubmit={(e) => void handleSendPreventiveAlert(e)}
              className="flex flex-col gap-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Menace</span>
                  <select
                    value={alertThreatType}
                    onChange={(e) => setAlertThreatType(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  >
                    {THREAT_CATEGORIES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Province / Secteur
                  </span>
                  <input
                    type="text"
                    required
                    value={alertProvince}
                    onChange={(e) => setAlertProvince(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Classification
                </span>
                <select
                  value={alertUrgency}
                  onChange={(e) =>
                    setAlertUrgency(e.target.value as 'Confidentiel' | 'Très Confidentiel')
                  }
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="Très Confidentiel">Très Confidentiel</option>
                  <option value="Confidentiel">Confidentiel</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Détails</span>
                <textarea
                  rows={4}
                  required
                  value={alertDetails}
                  onChange={(e) => setAlertDetails(e.target.value)}
                  placeholder="Créneau horaire, axe routier, mesures recommandées..."
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <button
                type="submit"
                className="w-fit min-h-10 px-5 py-2 rounded-md bg-sos-red text-on-sos-red font-headline text-label-md hover:bg-light-error"
              >
                Envoyer l&apos;alerte vers PNC COMMAND
              </button>
            </form>
          </section>
        )}

        {/* SCREEN 4: 26-PROVINCE CROSS-CHECK & ISOLATED UNCONFIRMED INTEL */}
        {activeScreen === 'anr-crosscheck' && (
          <div className="flex flex-col gap-6">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Signaux faibles &amp; renseignements à corroborer
              </h2>

              <form
                onSubmit={(e) => void handleAddUnconfirmedIntel(e)}
                className="grid grid-cols-1 md:grid-cols-12 gap-3"
              >
                <input
                  type="text"
                  required
                  value={intelSource}
                  onChange={(e) => setIntelSource(e.target.value)}
                  placeholder="Source / Province"
                  className="md:col-span-3 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
                <input
                  type="text"
                  required
                  value={intelSummary}
                  onChange={(e) => setIntelSummary(e.target.value)}
                  placeholder="Signal détecté..."
                  className="md:col-span-5 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
                <select
                  value={intelReliability}
                  onChange={(e) =>
                    setIntelReliability(e.target.value as UnconfirmedIntelRecord['reliability'])
                  }
                  className="md:col-span-2 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="À corroborer">À corroborer</option>
                  <option value="Faible">Faible</option>
                  <option value="Moyenne">Moyenne</option>
                </select>
                <button
                  type="submit"
                  className="md:col-span-2 px-3 py-2 rounded-md bg-brand-navy text-on-brand-navy font-label text-label-md"
                >
                  Isoler le signal
                </button>
              </form>

              <div className="flex flex-col gap-2.5">
                {snicsUnconfirmedIntel.map((intel) => (
                  <div
                    key={intel.id}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-headline text-title-sm text-light-on-surface">
                        <span className="font-mono text-light-primary mr-2">{intel.reference}</span>
                        {intel.subjectSummary}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {intel.source} · {intel.reliability} · {intel.verificationStatus}
                      </p>
                    </div>
                    {intel.verificationStatus === 'En vérification' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void decideUnconfirmedIntel(
                              intel.id,
                              'Validé vers enquête',
                              'Corroboré ANR'
                            )
                          }
                          className="px-3 py-1.5 rounded-md bg-success-container text-on-success-container font-label text-label-sm"
                        >
                          Valider
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void decideUnconfirmedIntel(
                              intel.id,
                              'Rejeté / Non fondé',
                              'Non corroboré'
                            )
                          }
                          className="px-3 py-1.5 rounded-md border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm"
                        >
                          Écarter
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <SnicsAiCenterTab />
          </div>
        )}

        {/* SCREEN 5: HIGH-LEVEL LIAISON & STRICT ANR AUDIT */}
        {activeScreen === 'anr-liaison' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Journal d&apos;audit ANR
            </h2>
            {anrAudits.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center border border-dashed border-light-outline-variant rounded-md">
                Aucune écriture d&apos;audit ANR.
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
                      <th className="py-2">Motif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
                    {anrAudits.map((aud) => (
                      <tr key={aud.id}>
                        <td className="py-2 pr-4 font-mono tabular-nums text-light-on-surface-variant">
                          {aud.timestamp}
                        </td>
                        <td className="py-2 pr-4">{aud.operator}</td>
                        <td className="py-2 pr-4 font-headline text-title-sm">{aud.action}</td>
                        <td className="py-2 pr-4 font-mono">{aud.targetRef}</td>
                        <td className="py-2 text-light-on-surface-variant">{aud.justification}</td>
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
