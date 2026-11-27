import React, { useState } from 'react';
import { usePnc } from '../../context/PncContext';
import type {
  BorderCheckLog,
  ConvictedRecord,
  SnicsInstitution,
  UnconfirmedIntelRecord,
  WarrantRecord,
} from '../../types/pnc';

type RegistrySubView = 'warrants' | 'convictions' | 'intel' | 'border';

export const SnicsRegistriesTab: React.FC = () => {
  const {
    snicsWarrants,
    snicsConvictions,
    snicsUnconfirmedIntel,
    snicsBorderChecks,
    snicsInstitution,
    snicsAccessLevel,
    missingPersons,
    navigate,
    createWarrantRecord,
    updateWarrantStatus,
    createConvictedRecord,
    createUnconfirmedIntel,
    decideUnconfirmedIntel,
    recordBorderCheck,
  } = usePnc();

  const isTechAdmin = snicsAccessLevel === 5;
  const [subView, setSubView] = useState<RegistrySubView>('warrants');

  // A. Warrant state
  const [wRef, setWRef] = useState('');
  const [wType, setWType] = useState<WarrantRecord['warrantType']>("Mandat d'amener");
  const [wSubject, setWSubject] = useState('');
  const [wAuthority, setWAuthority] = useState('');
  const [wIssued, setWIssued] = useState(() => new Date().toISOString().slice(0, 10));
  const [wValid, setWValid] = useState('');
  const [wRestrictions, setWRestrictions] = useState('Diffusion limitée OPJ / Postes frontaliers');

  // C. Convicted state
  const [cJudg, setCJudg] = useState('');
  const [cName, setCName] = useState('');
  const [cJurisdiction, setCJurisdiction] = useState('');
  const [cNature, setCNature] = useState('');
  const [cDate, setCDate] = useState('');
  const [cSentence, setCSentence] = useState('');
  const [cAppeal, setCAppeal] = useState<ConvictedRecord['appealStatus']>('Définitif');
  const [cSituation, setCSituation] = useState<ConvictedRecord['currentSituation']>('En détention');

  // D. Unconfirmed Intel state
  const [iSource, setISource] = useState('');
  const [iSummary, setISummary] = useState('');
  const [iReliability, setIReliability] =
    useState<UnconfirmedIntelRecord['reliability']>('À corroborer');
  const [intelNotesMap, setIntelNotesMap] = useState<Record<string, string>>({});

  // Section 6. DGM-PNC Border Check state
  const [bDocNum, setBDocNum] = useState('');
  const [bDocType, setBDocType] = useState<BorderCheckLog['documentType']>('Passeport');
  const [bHolder, setBHolder] = useState('');
  const [bNat, setBNat] = useState('Congolaise (RDC)');
  const [bPost, setBPost] = useState("Aéroport Int'l N'djili (Kinshasa)");
  const [bIssuingRef, setBIssuingRef] = useState('');
  const [bAgent, setBAgent] = useState('');
  const [bDocAuth, setBDocAuth] = useState(true);
  const [bExitBan, setBExitBan] = useState(false);
  const [bStayBan, setBStayBan] = useState(false);
  const [bLostStolen, setBLostStolen] = useState(false);
  const [bAgentConfirmed, setBAgentConfirmed] = useState(false);

  const activeMissingCount = missingPersons.filter((m) => !m.found).length;

  const handleBorderVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bDocNum.trim() || !bHolder.trim() || !bAgent.trim() || !bAgentConfirmed) return;

    const normalizedHolder = bHolder.trim().toLowerCase();
    const warrantMatch = snicsWarrants.some(
      (w) => w.status === 'Actif' && w.subjectName.toLowerCase().includes(normalizedHolder)
    );
    const alertMatch = snicsUnconfirmedIntel.some(
      (i) =>
        i.verificationStatus === 'Validé vers enquête' &&
        i.subjectSummary.toLowerCase().includes(normalizedHolder)
    );

    const flags: string[] = [];
    if (!bDocAuth) flags.push('Authenticité document douteuse');
    if (warrantMatch) flags.push('Mandat actif détecté');
    if (bExitBan) flags.push('Interdiction de sortie');
    if (bStayBan) flags.push('Interdiction administrative de séjour');
    if (bLostStolen) flags.push('Document déclaré perdu/volé');
    if (alertMatch) flags.push('Alerte validée active');

    const decisionSummary =
      flags.length > 0
        ? `Contrôle approfondi requis : ${flags.join(', ')} (Vérification humaine par ${bAgent.trim()})`
        : `Passage autorisé après vérification humaine (${bAgent.trim()})`;

    await recordBorderCheck({
      documentNumber: bDocNum.trim().toUpperCase(),
      documentType: bDocType,
      holderName: bHolder.trim(),
      nationality: bNat.trim(),
      borderPost: bPost.trim(),
      documentAuthentic: bDocAuth,
      activeWarrantFound: warrantMatch,
      exitBanActive: bExitBan,
      officialAlertActive: alertMatch,
      administrativeStayBan: bStayBan,
      lostOrStolenDocument: bLostStolen,
      issuingReference: bIssuingRef.trim() || 'DGM-RDC',
      verifiedByAgent: bAgent.trim(),
      decisionSummary,
    });

    setBDocNum('');
    setBHolder('');
    setBIssuingRef('');
    setBAgentConfirmed(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* B. Missing Persons Existing Module Bridge (No Duplication) */}
      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]">person_search</span>
          </span>
          <div>
            <h3 className="font-headline text-title-sm text-light-on-surface">
              Personnes disparues &amp; Véhicules volés ({activeMissingCount} actif(s))
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('verifications')}
          className="min-h-9 px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container"
        >
          Ouvrir Personnes disparues →
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'warrants' as const, label: `A. Mandats (${snicsWarrants.length})` },
          { id: 'convictions' as const, label: `C. Personnes condamnées (${snicsConvictions.length})` },
          { id: 'intel' as const, label: `D. Renseignements non confirmés (${snicsUnconfirmedIntel.length})` },
          { id: 'border' as const, label: `Contrôle DGM–PNC Frontières (${snicsBorderChecks.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubView(t.id)}
            className={`px-3.5 py-2 rounded-md font-label text-label-md border transition-colors ${
              subView === t.id
                ? 'bg-brand-navy text-on-brand-navy border-brand-navy'
                : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-low'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isTechAdmin && subView !== 'border' && (
        <div className="rounded-md border border-sos-red bg-sos-container/30 px-4 py-3 text-body-sm text-light-on-surface">
          Niveau 5 (Administrateur technique) : lecture et modification des registres judiciaires
          désactivées.
        </div>
      )}

      {/* A. Mandats */}
      {subView === 'warrants' && !isTechAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!wRef.trim() || !wSubject.trim() || !wAuthority.trim()) return;
              await createWarrantRecord({
                reference: wRef.trim(),
                warrantType: wType,
                subjectName: wSubject.trim(),
                issuingAuthority: wAuthority.trim(),
                issuedAt: wIssued,
                validUntil: wValid || 'Jusqu’à exécution',
                status: 'Actif',
                diffusionRestrictions: wRestrictions.trim(),
                institution: snicsInstitution as SnicsInstitution,
              });
              setWRef('');
              setWSubject('');
              setWAuthority('');
              setWValid('');
            }}
            className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3"
          >
            <h3 className="font-headline text-title-md text-light-on-surface">
              Enregistrer un mandat judiciaire
            </h3>
            <input
              type="text"
              required
              placeholder="Référence du mandat *"
              value={wRef}
              onChange={(e) => setWRef(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <select
              value={wType}
              onChange={(e) => setWType(e.target.value as WarrantRecord['warrantType'])}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            >
              <option value="Mandat d'amener">Mandat d&apos;amener</option>
              <option value="Mandat d'arrêt">Mandat d&apos;arrêt</option>
              <option value="Mandat de perquisition">Mandat de perquisition</option>
              <option value="Avis de recherche judiciaire">Avis de recherche judiciaire</option>
            </select>
            <input
              type="text"
              required
              placeholder="Identité visée par le mandat *"
              value={wSubject}
              onChange={(e) => setWSubject(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <input
              type="text"
              required
              placeholder="Autorité émettrice (Parquet / Magistrat) *"
              value={wAuthority}
              onChange={(e) => setWAuthority(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={wIssued}
                onChange={(e) => setWIssued(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="date"
                value={wValid}
                onChange={(e) => setWValid(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Restrictions de diffusion"
              value={wRestrictions}
              onChange={(e) => setWRestrictions(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md"
            >
              Inscrire le mandat
            </button>
          </form>

          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Registre national des mandats ({snicsWarrants.length})
            </h3>
            {snicsWarrants.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
                Aucun mandat enregistré.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {snicsWarrants.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-md border border-light-outline-variant p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-mono text-label-sm text-light-primary">
                        {w.reference} · {w.warrantType}
                      </span>
                      <p className="font-headline text-title-sm text-light-on-surface">
                        {w.subjectName}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Émis par {w.issuingAuthority} le {w.issuedAt} (validité : {w.validUntil}) ·{' '}
                        {w.diffusionRestrictions}
                      </p>
                    </div>
                    <select
                      value={w.status}
                      onChange={(e) =>
                        void updateWarrantStatus(w.id, e.target.value as WarrantRecord['status'])
                      }
                      className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-label-md"
                    >
                      <option value="Actif">Actif</option>
                      <option value="Suspendu">Suspendu</option>
                      <option value="Exécuté">Exécuté</option>
                      <option value="Annulé">Annulé</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* C. Personnes condamnées (décisions judiciaires vérifiées uniquement) */}
      {subView === 'convictions' && !isTechAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cJudg.trim() || !cName.trim() || !cJurisdiction.trim()) return;
              await createConvictedRecord({
                judgmentNumber: cJudg.trim(),
                personName: cName.trim(),
                jurisdiction: cJurisdiction.trim(),
                offenseNature: cNature.trim(),
                convictionDate: cDate || new Date().toISOString().slice(0, 10),
                sentence: cSentence.trim(),
                appealStatus: cAppeal,
                currentSituation: cSituation,
              });
              setCJudg('');
              setCName('');
              setCJurisdiction('');
              setCNature('');
              setCSentence('');
            }}
            className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3"
          >
            <h3 className="font-headline text-title-md text-light-on-surface">
              Inscrire une condamnation judiciaire vérifiée
            </h3>
            <input
              type="text"
              required
              placeholder="Numéro de jugement / arrêt *"
              value={cJudg}
              onChange={(e) => setCJudg(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <input
              type="text"
              required
              placeholder="Nom complet du condamné *"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <input
              type="text"
              required
              placeholder="Juridiction (TGI / Cour d'appel...) *"
              value={cJurisdiction}
              onChange={(e) => setCJurisdiction(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <input
              type="text"
              placeholder="Nature de la condamnation"
              value={cNature}
              onChange={(e) => setCNature(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={cDate}
                onChange={(e) => setCDate(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                placeholder="Peine prononcée"
                value={cSentence}
                onChange={(e) => setCSentence(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cAppeal}
                onChange={(e) => setCAppeal(e.target.value as ConvictedRecord['appealStatus'])}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="Définitif">Recours : Définitif</option>
                <option value="En appel">En appel</option>
                <option value="Pourvoi en cassation">Pourvoi en cassation</option>
              </select>
              <select
                value={cSituation}
                onChange={(e) =>
                  setCSituation(e.target.value as ConvictedRecord['currentSituation'])
                }
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="En détention">En détention</option>
                <option value="Libération conditionnelle">Libération conditionnelle</option>
                <option value="Peine purgée">Peine purgée</option>
                <option value="Amnistié / Réhabilité">Amnistié / Réhabilité</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md"
            >
              Enregistrer la décision vérifiée
            </button>
          </form>

          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Condamnations confirmées ({snicsConvictions.length})
            </h3>
            {snicsConvictions.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
                Aucune décision enregistrée.
              </p>
            ) : (
              snicsConvictions.map((c) => (
                <div key={c.id} className="rounded-md border border-light-outline-variant p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-light-primary">
                      {c.judgmentNumber} · {c.jurisdiction}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sos-container text-on-sos-container font-label text-label-sm">
                      {c.appealStatus} · {c.currentSituation}
                    </span>
                  </div>
                  <p className="font-headline text-title-sm text-light-on-surface mt-1">
                    {c.personName}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {c.offenseNature} — Peine : {c.sentence || 'Précisée au jugement'} (le{' '}
                    {c.convictionDate})
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* D. Signalements et renseignements non confirmés (strictement isolés) */}
      {subView === 'intel' && !isTechAdmin && (
        <div className="flex flex-col gap-4">

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!iSource.trim() || !iSummary.trim()) return;
                await createUnconfirmedIntel({
                  source: iSource.trim(),
                  receivedDate: new Date().toISOString().slice(0, 10),
                  subjectSummary: iSummary.trim(),
                  reliability: iReliability,
                  ownerInstitution: snicsInstitution,
                });
                setISource('');
                setISummary('');
              }}
              className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3"
            >
              <h3 className="font-headline text-title-md text-light-on-surface">
                Consigner un renseignement à vérifier
              </h3>
              <input
                type="text"
                required
                placeholder="Origine / Source *"
                value={iSource}
                onChange={(e) => setISource(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <select
                value={iReliability}
                onChange={(e) =>
                  setIReliability(e.target.value as UnconfirmedIntelRecord['reliability'])
                }
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="À corroborer">Fiabilité : À corroborer</option>
                <option value="Faible">Fiabilité : Faible</option>
                <option value="Moyenne">Fiabilité : Moyenne</option>
              </select>
              <textarea
                rows={3}
                required
                placeholder="Contenu brut du renseignement à isoler pour vérification..."
                value={iSummary}
                onChange={(e) => setISummary(e.target.value)}
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-warning text-white font-headline text-label-md"
              >
                Isoler pour vérification
              </button>
            </form>

            <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
              <h3 className="font-headline text-title-md text-light-on-surface">
                File de vérification isolée ({snicsUnconfirmedIntel.length})
              </h3>
              {snicsUnconfirmedIntel.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
                  Aucun renseignement en attente.
                </p>
              ) : (
                snicsUnconfirmedIntel.map((intel) => (
                  <div
                    key={intel.id}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-label-sm text-light-primary">
                        {intel.reference} · {intel.ownerInstitution} · {intel.receivedDate}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                        {intel.reliability} · {intel.verificationStatus}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface">
                      <strong>Source :</strong> {intel.source} — {intel.subjectSummary}
                    </p>
                    {intel.verificationStatus === 'En vérification' ? (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder="Motif de validation ou de rejet..."
                          value={intelNotesMap[intel.id] ?? ''}
                          onChange={(e) =>
                            setIntelNotesMap((prev) => ({ ...prev, [intel.id]: e.target.value }))
                          }
                          className="flex-1 min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-white text-body-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void decideUnconfirmedIntel(
                              intel.id,
                              'Validé vers enquête',
                              intelNotesMap[intel.id] || 'Corroboré par enquêteur habilité'
                            )
                          }
                          className="px-3 py-1 rounded-md bg-success text-white font-label text-label-sm"
                        >
                          Valider
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void decideUnconfirmedIntel(
                              intel.id,
                              'Rejeté / Non fondé',
                              intelNotesMap[intel.id] || 'Non corroboré après vérification'
                            )
                          }
                          className="px-3 py-1 rounded-md bg-sos-red text-white font-label text-label-sm"
                        >
                          Rejeter
                        </button>
                      </div>
                    ) : (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Décision : {intel.decisionNotes}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section 6: Contrôle DGM-PNC aux frontières */}
      {subView === 'border' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleBorderVerify}
            className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3"
          >
            <h3 className="font-headline text-title-md text-light-on-surface">
              Vérification frontalière DGM – PNC
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={bDocType}
                onChange={(e) => setBDocType(e.target.value as BorderCheckLog['documentType'])}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="Passeport">Passeport</option>
                <option value="Laissez-passer">Laissez-passer</option>
                <option value="Titre de voyage">Titre de voyage</option>
                <option value="Visa">Visa</option>
              </select>
              <input
                type="text"
                required
                placeholder="N° du document *"
                value={bDocNum}
                onChange={(e) => setBDocNum(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Identité sur le document *"
              value={bHolder}
              onChange={(e) => setBHolder(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Nationalité"
                value={bNat}
                onChange={(e) => setBNat(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                placeholder="Poste frontalier"
                value={bPost}
                onChange={(e) => setBPost(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Référence autorité émettrice (DGM / Ambassade)"
              value={bIssuingRef}
              onChange={(e) => setBIssuingRef(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <div className="grid grid-cols-2 gap-2 text-body-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bDocAuth}
                  onChange={(e) => setBDocAuth(e.target.checked)}
                />
                <span>Document authentique</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bExitBan}
                  onChange={(e) => setBExitBan(e.target.checked)}
                />
                <span>Interdiction de sortie</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bStayBan}
                  onChange={(e) => setBStayBan(e.target.checked)}
                />
                <span>Interdiction de séjour</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bLostStolen}
                  onChange={(e) => setBLostStolen(e.target.checked)}
                />
                <span>Document perdu / volé</span>
              </label>
            </div>
            <input
              type="text"
              required
              placeholder="Matricule / Nom de l'agent vérificateur *"
              value={bAgent}
              onChange={(e) => setBAgent(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <label className="rounded-md bg-warning-container/40 border border-warning p-2.5 flex items-start gap-2 text-body-sm cursor-pointer">
              <input
                type="checkbox"
                required
                checked={bAgentConfirmed}
                onChange={(e) => setBAgentConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Je confirme la vérification physique par un agent humain (aucun blocage automatique
                sur simple ressemblance de nom ou de visage).
              </span>
            </label>
            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md"
            >
              Exécuter &amp; journaliser le contrôle
            </button>
          </form>

          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Journal des vérifications frontalières ({snicsBorderChecks.length})
            </h3>
            {snicsBorderChecks.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
                Aucun contrôle frontalier enregistré pour le moment.
              </p>
            ) : (
              snicsBorderChecks.map((b) => {
                const flagged =
                  !b.documentAuthentic ||
                  b.activeWarrantFound ||
                  b.exitBanActive ||
                  b.administrativeStayBan ||
                  b.lostOrStolenDocument ||
                  b.officialAlertActive;
                return (
                  <div
                    key={b.id}
                    className={`rounded-md border p-3.5 ${
                      flagged ? 'border-sos-red bg-sos-container/20' : 'border-light-outline-variant'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-label-sm text-light-primary">
                        {b.documentType} {b.documentNumber} · {b.borderPost}
                      </span>
                      <span className="font-mono text-label-sm text-light-on-surface-variant">
                        {b.checkedAt}
                      </span>
                    </div>
                    <p className="font-headline text-title-sm text-light-on-surface mt-1">
                      {b.holderName} ({b.nationality})
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface mt-1">
                      {b.decisionSummary}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Réf. émetteur : {b.issuingReference} · Vérification humaine :{' '}
                      {b.verifiedByAgent}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
