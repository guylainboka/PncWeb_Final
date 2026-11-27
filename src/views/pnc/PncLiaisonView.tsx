import React, { useMemo, useState } from 'react';
import { SnicsAiCenterTab } from '../../components/snics/SnicsAiCenterTab';
import { SnicsCriminalDossiersTab } from '../../components/snics/SnicsCriminalDossiersTab';
import { SnicsInvestigationsTab } from '../../components/snics/SnicsInvestigationsTab';
import { usePnc } from '../../context/PncContext';

type PncLiaisonTab = 'investigations' | 'dossiers' | 'requisitions' | 'anr_notes' | 'ai';

export const PncLiaisonView: React.FC = () => {
  const {
    snicsExchanges,
    anrSecureNotes,
    suspectTracks,
    createInterInstitutionalExchange,
    readAnrSecureNote,
    navigate,
  } = usePnc();

  const sharedSuspects = useMemo(
    () => suspectTracks.filter((s) => s.sharedWithPnc),
    [suspectTracks]
  );

  const [activeTab, setActiveTab] = useState<PncLiaisonTab>('investigations');
  const [targetPartner, setTargetPartner] = useState<'DGM' | 'ANR' | 'Justice'>('DGM');
  const [reqSubject, setReqSubject] = useState('');
  const [reqContent, setReqContent] = useState('');
  const [reqNotice, setReqNotice] = useState<string | null>(null);
  const [openedNoteId, setOpenedNoteId] = useState<string | null>(null);

  const pncExchanges = useMemo(
    () =>
      snicsExchanges.filter(
        (ex) => ex.fromInstitution === 'PNC' || ex.toInstitution === 'PNC'
      ),
    [snicsExchanges]
  );

  const incomingAnrNotes = useMemo(
    () => anrSecureNotes.filter((n) => n.targetInstitution === 'PNC'),
    [anrSecureNotes]
  );

  const handleSendPartnerRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqSubject.trim() || !reqContent.trim()) return;
    await createInterInstitutionalExchange({
      kind: 'Demande officielle',
      fromInstitution: 'PNC',
      toInstitution: targetPartner,
      subject: reqSubject.trim(),
      content: reqContent.trim(),
      confidentiality: targetPartner === 'ANR' ? 'Très Confidentiel' : 'Confidentiel',
      reliabilityLevel: 'Vérifié',
      provenance: 'PNC COMMAND — Direction des Investigations',
      reuseConditions:
        targetPartner === 'DGM'
          ? 'Vérification documentaire, mouvements frontaliers ou avis de blocage'
          : targetPartner === 'ANR'
          ? 'Appui renseignement sur menace grave ou réseau structuré'
          : 'Transmission dossier judiciaire / demande de mandat au Parquet',
      expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    });
    setReqNotice(`Sollicitation officielle transmise vers ${targetPartner}.`);
    setReqSubject('');
    setReqContent('');
  };

  const handleOpenAnrNote = async (noteId: string) => {
    await readAnrSecureNote(noteId);
    setOpenedNoteId(noteId);
  };

  const tabs: Array<{ id: PncLiaisonTab; label: string; icon: string }> = [
    { id: 'investigations', label: 'Enquêtes & PV', icon: 'policy' },
    { id: 'dossiers', label: 'Base Criminelle', icon: 'folder_shared' },
    { id: 'requisitions', label: 'Réquisitions DGM / ANR / Parquet', icon: 'swap_horiz' },
    { id: 'anr_notes', label: 'Sas Notes ANR reçues', icon: 'enhanced_encryption' },
    { id: 'ai', label: 'IA Analyse & Conversion PV', icon: 'auto_awesome' },
  ];

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          PNC COMMAND — Enquêtes, Base Criminelle &amp; Liaisons DGM / ANR
        </h1>
        <button
          type="button"
          onClick={() => navigate('live-chat')}
          className="min-h-9 px-3.5 py-1.5 rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low flex items-center gap-1.5 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]">forum</span>
          <span>Chat en direct</span>
        </button>
      </header>

      <div className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-md font-label text-label-md flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <main className="p-6 flex flex-col gap-6">
        {activeTab === 'investigations' && <SnicsInvestigationsTab />}
        {activeTab === 'dossiers' && <SnicsCriminalDossiersTab />}
        {activeTab === 'ai' && <SnicsAiCenterTab />}

        {activeTab === 'requisitions' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => void handleSendPartnerRequest(e)}
              className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3.5 h-fit"
            >
              <h2 className="font-headline text-title-md text-light-on-surface">
                Solliciter un partenaire institutionnel
              </h2>

              {reqNotice && (
                <div
                  role="status"
                  className="p-3 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
                >
                  {reqNotice}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Institution destinataire
                </span>
                <select
                  value={targetPartner}
                  onChange={(e) => setTargetPartner(e.target.value as 'DGM' | 'ANR' | 'Justice')}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="DGM">DGM CONNECT — Passeports, frontières &amp; blocage</option>
                  <option value="ANR">ANR CONNECT — Menaces graves &amp; réseaux structurés</option>
                  <option value="Justice">Parquet / Justice — Transmission dossier &amp; mandats</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Objet &amp; numéro de dossier PNC
                </span>
                <input
                  type="text"
                  required
                  value={reqSubject}
                  onChange={(e) => setReqSubject(e.target.value)}
                  placeholder="Ex. Enquête ENQ-2026-014 — Vérification sortie N'Djili"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Motif légal et périmètre exact demandé
                </span>
                <textarea
                  rows={4}
                  required
                  value={reqContent}
                  onChange={(e) => setReqContent(e.target.value)}
                  placeholder="Préciser l'identité du suspect/victime, la référence du PV et les vérifications demandées..."
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>

              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary"
              >
                Transmettre la réquisition officielle
              </button>
            </form>

            <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h3 className="font-headline text-title-md text-light-on-surface">
                Flux PNC ↔ DGM / ANR / Parquet (Réponses &amp; Alertes reçues)
              </h3>
              {pncExchanges.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                  Aucun échange interinstitutionnel enregistré.
                </p>
              ) : (
                <div className="flex flex-col gap-3 max-h-[560px] overflow-y-auto">
                  {pncExchanges.map((ex) => (
                    <article
                      key={ex.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-1.5"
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
                      {ex.responseText && (
                        <div className="rounded-md bg-success-container/60 p-2.5 font-body text-body-sm text-on-success-container">
                          <strong>Réponse reçue :</strong> {ex.responseText}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}

              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2.5 mt-2">
                <span className="font-headline text-title-sm text-light-on-surface">
                  Suspects &amp; Fugitifs signalés par DGM / ANR ({sharedSuspects.length})
                </span>
                {sharedSuspects.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Aucun suspect signalé par la DGM ou l&apos;ANR.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                    {sharedSuspects.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-2.5 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-headline text-label-md text-light-on-surface truncate">
                            {s.fullName} · {s.status}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                            {s.originInstitution} · {s.lastLocation} · {s.reference}
                          </p>
                        </div>
                        <span className="font-mono text-label-sm text-sos-red shrink-0 tabular-nums">
                          {s.urgency}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'anr_notes' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Sas de lecture protégée — Notes déclassifiées ANR
            </h2>

            {incomingAnrNotes.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                Aucune note déclassifiée adressée à la PNC actuellement.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {incomingAnrNotes.map((note) => {
                  const isVisibleContent = openedNoteId === note.id;
                  const isDestroyedOrLocked =
                    note.locked || (note.singleRead && note.readCount >= 1 && !isVisibleContent);
                  return (
                    <article
                      key={note.id}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-label-sm text-light-primary">
                          {note.reference}
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          Fiabilité : {note.reliabilityLevel} · Expire : {note.expiresAt}
                        </span>
                      </div>
                      <h3 className="font-headline text-title-sm text-light-on-surface">
                        {note.title}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Enquêteur désigné : {note.designatedInvestigator}
                        {note.singleRead ? ' · Lecture unique' : ''}
                        {note.preventPrint ? ' · Impression bloquée' : ''}
                      </p>

                      {isVisibleContent ? (
                        <div
                          className={`rounded-md border border-brand-navy bg-light-surface-container-lowest p-3.5 font-body text-body-sm text-light-on-surface ${
                            note.preventPrint ? 'select-none print:hidden' : ''
                          }`}
                        >
                          <p className="font-label text-label-sm text-sos-red mb-1.5">
                            CONTENU DÉCLASSIFIÉ (Source ANR masquée — Consultation auditée)
                          </p>
                          <p>{note.declassifiedSummary}</p>
                        </div>
                      ) : isDestroyedOrLocked ? (
                        <div className="rounded-md bg-sos-container/40 p-3 font-body text-body-sm text-on-sos-container">
                          Note verrouillée ou auto-détruite après lecture unique.
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleOpenAnrNote(note.id)}
                          className="w-fit px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-label text-label-md hover:opacity-95"
                        >
                          Ouvrir la note sécurisée
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
