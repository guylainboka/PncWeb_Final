import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePnc } from '../../context/PncContext';
import type { JudicialStatus, SnicsInstitution } from '../../types/pnc';

interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

interface ConversationThread {
  id: string;
  title: string;
  messages: AiChatMessage[];
}

type AiCategoryMode = 'analyse' | 'controle' | 'conversion' | 'recherche';
type AiTaskId =
  | 'full_analysis'
  | 'extract_entities'
  | 'timeline'
  | 'summary'
  | 'control_audit'
  | 'contradictions'
  | 'convert_pv'
  | 'convert_dossier_json'
  | 'convert_csv'
  | 'translate'
  | 'authorized_search';

interface AiAnalysisResult {
  summary: string;
  extractedEntities: { names: string[]; dates: string[]; places: string[] };
  timeline: Array<{ date: string; event: string; sourceTitle: string }>;
  controlFindings?: Array<{
    severity: string;
    checkName: string;
    detail: string;
    sourceTitle: string;
  }>;
  contradictions: string[];
  duplicates: string[];
  convertedOutput?: string;
  translatedText?: string;
  citations: Array<{ docTitle: string; quote: string }>;
  safetyDisclaimer: string;
}

const MODE_TASKS: Record<AiCategoryMode, Array<{ id: AiTaskId; label: string }>> = {
  analyse: [
    { id: 'full_analysis', label: 'Analyse complète' },
    { id: 'extract_entities', label: 'Extraction noms / dates / lieux' },
    { id: 'timeline', label: 'Chronologie des faits' },
    { id: 'summary', label: 'Synthèse procédurale neutre' },
  ],
  controle: [
    { id: 'control_audit', label: 'Contrôle conformité & complétude' },
    { id: 'contradictions', label: 'Détection contradictions & doublons' },
  ],
  conversion: [
    { id: 'convert_pv', label: 'Convertir en Procès-Verbal' },
    { id: 'convert_dossier_json', label: 'Convertir en Fiche SNICS (JSON)' },
    { id: 'convert_csv', label: 'Convertir en CSV' },
    { id: 'translate', label: 'Traduire (FR / LN / SW / EN)' },
  ],
  recherche: [{ id: 'authorized_search', label: 'Recherche ciblée multi-pièces' }],
};

export const SnicsAiCenterTab: React.FC<{ fullScreen?: boolean }> = ({ fullScreen = false }) => {
  const {
    portalMode,
    snicsInstitution,
    snicsAccessLevel,
    sessionAccessToken,
    reports,
    complaints,
    suspectTracks,
    snicsInvestigations,
    snicsDossiers,
    snicsWarrants,
    snicsBorderChecks,
    anrSecureNotes,
    geoFacilities,
    createCriminalDossier,
    recordSnicsAudit,
    navigate,
  } = usePnc();

  const [threads, setThreads] = useState<ConversationThread[]>([
    {
      id: 'thread-1',
      title: 'Session opérationnelle',
      messages: [],
    },
  ]);
  const [activeThreadId, setActiveThreadId] = useState('thread-1');
  const [promptInput, setPromptInput] = useState('');
  const [attachedContextText, setAttachedContextText] = useState('');
  const [attachedLabel, setAttachedLabel] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showDocTools, setShowDocTools] = useState(false);

  // Document Tools Drawer State
  const [mode, setMode] = useState<AiCategoryMode>('analyse');
  const [aiTask, setAiTask] = useState<AiTaskId>('full_analysis');
  const [targetLang, setTargetLang] = useState<'Français' | 'Lingala' | 'Kiswahili' | 'English'>(
    'Français'
  );
  const [docTitle, setDocTitle] = useState('Pièce opérationnelle');
  const [docContent, setDocContent] = useState('');
  const [docLoading, setDocLoading] = useState(false);
  const [docResult, setDocResult] = useState<AiAnalysisResult | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [dossierSavedBanner, setDossierSavedBanner] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread.messages.length, chatLoading]);

  // Build real live context respecting portal boundaries
  const internalContextSummary = useMemo(() => {
    const lines: string[] = [];
    const isSuper = portalMode === 'super_admin';
    const isPnc = portalMode === 'pnc' || isSuper;
    const isDgm = portalMode === 'dgm' || isSuper;
    const isAnr = portalMode === 'anr' || isSuper;

    lines.push(
      `Portail actif: ${portalMode.toUpperCase()} | SOS actifs: ${reports.filter((r) => r.statusKey !== 'cloturee').length} | Suspects suivis: ${suspectTracks.length}`
    );

    if (reports.length > 0) {
      lines.push(
        'DERNIERS SOS / SIGNALEMENTS:\n' +
          reports
            .slice(0, 8)
            .map((r) => `- ${r.reference} (${r.typeLabel}) · ${r.commune} · ${r.statusLabel} · ${r.description.slice(0, 120)}`)
            .join('\n')
      );
    }

    if (suspectTracks.length > 0) {
      const visibleTracks = suspectTracks.filter(
        (s) => isSuper || s.sharedWithPnc || s.originInstitution.toLowerCase() === portalMode
      );
      if (visibleTracks.length > 0) {
        lines.push(
          'SUIVI SUSPECTS / PERSONNES EN FUITE:\n' +
            visibleTracks
              .slice(0, 10)
              .map(
                (s) =>
                  `- ${s.reference}: ${s.fullName} | Statut: ${s.status} | Lieu: ${s.lastLocation} (${s.provinceCode}) | Direction/Véhicule: ${s.directionOrVehicle} | Origine: ${s.originInstitution}`
              )
              .join('\n')
        );
      }
    }

    const visibleInvs = snicsInvestigations.filter(
      (i) =>
        isPnc ||
        i.leadInstitution.toLowerCase() === portalMode ||
        i.partnerInstitutions.some((p) => p.toLowerCase() === portalMode)
    );
    if (visibleInvs.length > 0) {
      lines.push(
        'ENQUÊTES NATIONALES:\n' +
          visibleInvs
            .slice(0, 8)
            .map(
              (i) =>
                `- ${i.dossierNumber}: ${i.title} | Pilote: ${i.leadInstitution} | Partenaires: ${i.partnerInstitutions.join(', ') || 'Aucun'} | Statut: ${i.status} | OPJ: ${i.opjName}`
            )
            .join('\n')
      );
    }

    if (isPnc && snicsDossiers.length > 0) {
      lines.push(
        'BASE DOSSIERS CRIMINELS:\n' +
          snicsDossiers
            .slice(0, 8)
            .map(
              (d) =>
                `- ${d.nationalFileNumber}: ${d.lastName} ${d.postName} ${d.firstName} | Statut: ${d.judicialStatus} | Institution: ${d.responsibleInstitution}`
            )
            .join('\n')
      );
    }

    if ((isPnc || isDgm) && snicsWarrants.length > 0) {
      lines.push(
        'MANDATS ACTIFS:\n' +
          snicsWarrants
            .filter((w) => w.status === 'Actif')
            .slice(0, 8)
            .map((w) => `- ${w.reference}: ${w.subjectName} (${w.warrantType})`)
            .join('\n')
      );
    }

    if (isDgm && snicsBorderChecks.length > 0) {
      lines.push(
        'CONTRÔLES FRONTIÈRES DGM:\n' +
          snicsBorderChecks
            .slice(0, 8)
            .map(
              (b) =>
                `- ${b.documentType} ${b.documentNumber} (${b.holderName}) @ ${b.borderPost} -> ${b.decisionSummary}`
            )
            .join('\n')
      );
    }

    if (isAnr && anrSecureNotes.length > 0) {
      lines.push(
        'NOTES ANR:\n' +
          anrSecureNotes
            .slice(0, 6)
            .map((n) => `- ${n.reference}: ${n.title} -> ${n.targetInstitution}`)
            .join('\n')
      );
    }

    const emergencyServices = geoFacilities.filter(
      (f) =>
        f.category === 'hopital_sante' ||
        f.category === 'commissariat_police' ||
        f.category === 'protection_civile' ||
        f.category === 'pompiers'
    );
    if (emergencyServices.length > 0) {
      lines.push(
        'SERVICES D’URGENCE & POSTES:\n' +
          emergencyServices
            .slice(0, 10)
            .map((f) => `- ${f.name} (${f.category}) · ${f.provinceName} · Tél: ${f.phoneNumber}`)
            .join('\n')
      );
    }

    return lines.join('\n\n').slice(0, 22000);
  }, [
    portalMode,
    reports,
    suspectTracks,
    snicsInvestigations,
    snicsDossiers,
    snicsWarrants,
    snicsBorderChecks,
    anrSecureNotes,
    geoFacilities,
  ]);

  const selectableItems = useMemo(() => {
    const list: Array<{ id: string; label: string; content: string }> = [];
    for (const r of reports.slice(0, 8)) {
      list.push({
        id: `rep-${r.id}`,
        label: `SOS ${r.reference} — ${r.typeLabel}`,
        content: `SOS ${r.reference}: ${r.typeLabel} | ${r.commune} (${r.location}) | Statut: ${r.statusLabel} | ${r.description}`,
      });
    }
    for (const i of snicsInvestigations.slice(0, 8)) {
      list.push({
        id: `inv-${i.id}`,
        label: `Enquête ${i.dossierNumber} — ${i.title}`,
        content: `Enquête ${i.dossierNumber}: ${i.title} | OPJ: ${i.opjName} | Statut: ${i.status} | Chronologie: ${i.timeline.map((t) => `${t.date} ${t.summary}`).join(' ; ')}`,
      });
    }
    for (const c of complaints.slice(0, 6)) {
      list.push({
        id: `cmp-${c.id}`,
        label: `Plainte ${c.reference} — ${c.complainant}`,
        content: `Plainte ${c.reference}: ${c.complainant} | Motif: ${c.reason} | ${c.details || ''}`,
      });
    }
    return list;
  }, [reports, snicsInvestigations, complaints]);

  const handleCreateNewThread = () => {
    const id = `thread-${Date.now()}`;
    setThreads((prev) => [{ id, title: `Conversation ${prev.length + 1}`, messages: [] }, ...prev]);
    setActiveThreadId(id);
    setChatError(null);
  };

  const handleSendChat = async (customText?: string) => {
    const raw = (customText ?? promptInput).trim();
    if (!raw || chatLoading) return;

    const fullUserMessage = attachedContextText
      ? `${raw}\n\n[Pièce jointe : ${attachedLabel}]\n${attachedContextText}`
      : raw;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: raw + (attachedLabel ? ` [${attachedLabel}]` : ''),
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    };

    const historyForApi = activeThread.messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              title: t.messages.length === 0 ? raw.slice(0, 36) : t.title,
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );

    if (!customText) setPromptInput('');
    setAttachedContextText('');
    setAttachedLabel('');
    setChatError(null);
    setChatLoading(true);

    try {
      const response = await fetch('/api/snics/ai-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionAccessToken ? { Authorization: `Bearer ${sessionAccessToken}` } : {}),
        },
        body: JSON.stringify({
          message: fullUserMessage,
          history: historyForApi,
          internalContextSummary,
          portalMode,
        }),
      });
      const data = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok || !data.reply) {
        setChatError(data.error || "Erreur lors de la réponse de l'assistant IA.");
        return;
      }

      const aiMsg: AiChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id ? { ...t, messages: [...t.messages, aiMsg] } : t
        )
      );
    } catch {
      setChatError("Impossible de contacter l'assistant IA.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleLoadTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (showDocTools) {
      setDocTitle(file.name);
      setDocContent(text.slice(0, 14500));
    } else {
      setAttachedLabel(file.name);
      setAttachedContextText(text.slice(0, 6000));
    }
    e.target.value = '';
  };

  const handleRunDocTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (docContent.trim().length < 10) {
      setDocError('Saisissez au moins 10 caractères.');
      return;
    }
    setDocError(null);
    setDossierSavedBanner(null);
    setDocLoading(true);
    try {
      const response = await fetch('/api/snics/analyze-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionAccessToken ? { Authorization: `Bearer ${sessionAccessToken}` } : {}),
        },
        body: JSON.stringify({
          task: aiTask,
          targetLanguage: targetLang,
          documents: [
            {
              id: `doc-${Date.now()}`,
              title: docTitle.trim() || 'Pièce soumise',
              date: new Date().toISOString().slice(0, 10),
              institution: snicsInstitution,
              content: docContent.trim(),
            },
          ],
        }),
      });
      const data = (await response.json()) as AiAnalysisResult & { error?: string };
      if (!response.ok) {
        setDocError(data.error || 'Erreur traitement documentaire.');
        return;
      }
      setDocResult(data);
      await recordSnicsAudit(`IA (${aiTask})`, docTitle, 'Traitement documentaire');
    } catch {
      setDocError('Service documentaire indisponible.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleSaveJsonDossier = async () => {
    const raw = docResult?.convertedOutput || '';
    if (!raw || snicsAccessLevel === 5) return;
    try {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw) as Record<string, unknown>;
      const nom = String(parsed.nom || parsed.lastName || '').trim();
      const prenom = String(parsed.prenom || parsed.firstName || '').trim();
      if (!nom || !prenom) {
        setDocError('JSON incomplet ("nom" et "prenom" requis).');
        return;
      }
      const st = String(parsed.statutProceduralNeutre || '').toLowerCase();
      const judicialStatus: JudicialStatus = st.includes('instruction')
        ? 'instruction'
        : st.includes('denonc')
        ? 'denonce'
        : 'suspect';
      await createCriminalDossier({
        lastName: nom,
        postName: String(parsed.postnom || ''),
        firstName: prenom,
        birthDate: String(parsed.dateNaissance || ''),
        birthPlace: String(parsed.lieuNaissance || ''),
        nationality: String(parsed.nationalite || 'Congolaise (RDC)'),
        photoUrl: '',
        aliases: Array.isArray(parsed.alias) ? parsed.alias.map(String) : [],
        identityDocuments: Array.isArray(parsed.documentsIdentite)
          ? parsed.documentsIdentite.map(String)
          : [],
        procedureReferences: Array.isArray(parsed.referencesProcedures)
          ? parsed.referencesProcedures.map(String)
          : [],
        judicialStatus,
        responsibleInstitution: snicsInstitution,
        initialSummary: String(parsed.resumeFactuel || docResult?.summary || ''),
        authority: `IA SNICS (${snicsInstitution})`,
      });
      setDossierSavedBanner(`Fiche créée : ${nom} ${prenom}`);
    } catch {
      setDocError('Impossible de convertir ce JSON en fiche.');
    }
  };

  const QUICK_PROMPTS = [
    'Résumé des SOS et suspects en fuite actifs',
    'Quelles enquêtes attendent une réponse DGM ou ANR ?',
    'Rédige une note de coordination PNC–DGM–ANR',
    'Liste les postes et hôpitaux d’urgence disponibles',
  ];

  const containerHeight = fullScreen ? 'h-screen' : 'h-[700px]';

  return (
    <div className={`flex flex-col ${fullScreen ? 'flex-1 min-w-0 h-screen' : ''}`}>
      {fullScreen && (
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-3.5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[24px] text-light-primary">
              auto_awesome
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Assistant IA Conversationnel
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setShowDocTools((v) => !v)}
            className={`px-3.5 py-1.5 rounded-md font-label text-label-md border transition-colors ${
              showDocTools
                ? 'bg-brand-navy text-on-brand-navy border-brand-navy'
                : 'border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
            }`}
          >
            {showDocTools ? 'Retour au Chat IA' : 'Outils PV / JSON / CSV'}
          </button>
        </header>
      )}

      {!fullScreen && (
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-headline text-title-md text-light-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-light-primary">
              auto_awesome
            </span>
            <span>Assistant IA</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowDocTools((v) => !v)}
            className="px-3 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
          >
            {showDocTools ? 'Mode Chat' : 'Outils PV / JSON / CSV'}
          </button>
        </div>
      )}

      {showDocTools ? (
        <div className="p-5 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start overflow-y-auto flex-1">
          <form
            onSubmit={(e) => void handleRunDocTool(e)}
            className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3.5"
          >
            <div className="grid grid-cols-2 gap-2">
              {(['analyse', 'controle', 'conversion', 'recherche'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setAiTask(MODE_TASKS[m][0].id);
                  }}
                  className={`px-3 py-2 rounded-md border font-label text-label-sm capitalize ${
                    mode === m
                      ? 'border-light-primary bg-light-secondary-container/60 text-light-primary'
                      : 'border-light-outline-variant'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <select
              value={aiTask}
              onChange={(e) => setAiTask(e.target.value as AiTaskId)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            >
              {MODE_TASKS[mode].map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>

            {aiTask === 'translate' && (
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value as typeof targetLang)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="Français">Français</option>
                <option value="Lingala">Lingala</option>
                <option value="Kiswahili">Kiswahili</option>
                <option value="English">English</option>
              </select>
            )}

            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Titre de la pièce"
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <textarea
              rows={8}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              placeholder="Collez un procès-verbal, rapport ou note..."
              className="p-3 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            <label className="px-3 py-2 rounded-md border border-dashed border-light-outline-variant text-body-sm cursor-pointer flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Importer un fichier (.txt, .csv, .json)</span>
              <input
                type="file"
                accept=".txt,.md,.csv,.json"
                onChange={(e) => void handleLoadTextFile(e)}
                className="sr-only"
              />
            </label>
            <button
              type="submit"
              disabled={docLoading}
              className="min-h-10 px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md"
            >
              {docLoading ? 'Traitement...' : 'Exécuter'}
            </button>
          </form>

          <section className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            {docError && (
              <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-body-sm">
                {docError}
              </div>
            )}
            {dossierSavedBanner && (
              <div className="p-3 rounded-md bg-success-container text-on-success-container text-body-sm flex items-center justify-between">
                <span>{dossierSavedBanner}</span>
                <button
                  type="button"
                  onClick={() => navigate('snics', { snicsTab: 'dossiers' })}
                  className="underline font-label text-label-sm"
                >
                  Ouvrir
                </button>
              </div>
            )}
            {!docResult ? (
              <p className="py-12 text-center text-body-sm text-light-on-surface-variant">
                Résultat structuré disponible après exécution.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-body-sm bg-light-surface-container-low p-3 rounded-md">
                  {docResult.summary}
                </p>
                {(docResult.convertedOutput || docResult.translatedText) && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-headline text-title-sm">Sortie formatée</span>
                      {aiTask === 'convert_dossier_json' && snicsAccessLevel !== 5 && (
                        <button
                          type="button"
                          onClick={() => void handleSaveJsonDossier()}
                          className="px-3 py-1 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                        >
                          + Créer fiche Base Criminelle
                        </button>
                      )}
                    </div>
                    <pre className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono whitespace-pre-wrap max-h-72 overflow-y-auto">
                      {docResult.convertedOutput || docResult.translatedText}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 ${
            fullScreen ? 'flex-1 min-h-0' : `${containerHeight} border border-light-outline-variant rounded-md overflow-hidden`
          } bg-light-surface-container-low`}
        >
          {/* Left Threads & Context */}
          <aside className="lg:col-span-3 bg-light-surface-container-lowest border-r border-light-outline-variant p-3.5 flex flex-col gap-3 min-h-0">
            <button
              type="button"
              onClick={handleCreateNewThread}
              className="w-full min-h-10 px-3.5 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Nouvelle conversation</span>
            </button>

            <div className="flex-1 overflow-y-auto flex flex-col gap-1.5">
              {threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveThreadId(t.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-md border text-body-sm truncate ${
                    t.id === activeThread.id
                      ? 'border-light-primary bg-light-secondary-container/60 font-headline text-light-on-surface'
                      : 'border-transparent hover:bg-light-surface-container-low text-light-on-surface-variant'
                  }`}
                >
                  {t.title}
                </button>
              ))}
            </div>

            <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Lier un dossier au message
              </span>
              <select
                value=""
                onChange={(e) => {
                  const found = selectableItems.find((i) => i.id === e.target.value);
                  if (found) {
                    setAttachedLabel(found.label);
                    setAttachedContextText(found.content);
                  }
                }}
                className="w-full min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="">— Joindre SOS / Enquête / Plainte —</option>
                {selectableItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.label}
                  </option>
                ))}
              </select>
            </div>
          </aside>

          {/* Right Gemini-style Chat Area */}
          <section className="lg:col-span-9 flex flex-col min-h-0 bg-light-surface-container-low">
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4 max-w-4xl w-full mx-auto">
              {activeThread.messages.length === 0 ? (
                <div className="my-auto flex flex-col items-center text-center gap-5 py-8">
                  <div className="w-14 h-14 rounded-full bg-brand-navy text-on-brand-navy flex items-center justify-center">
                    <span className="material-symbols-outlined text-[28px]">auto_awesome</span>
                  </div>
                  <h2 className="font-display text-headline-md text-light-on-surface">
                    Assistant IA {portalMode === 'super_admin' ? 'SICS' : portalMode.toUpperCase()}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
                    {QUICK_PROMPTS.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => void handleSendChat(qp)}
                        className="text-left p-3.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-body-sm text-light-on-surface transition-colors"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1 max-w-[85%] ${
                      m.role === 'user' ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {m.role === 'user' ? 'Vous' : 'Assistant IA'} · {m.timestamp}
                    </span>
                    <div
                      className={`rounded-lg px-4 py-3 text-body-md whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-brand-navy text-on-brand-navy'
                          : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))
              )}

              {chatLoading && (
                <div className="self-start bg-light-surface-container-lowest border border-light-outline-variant rounded-lg px-4 py-3 text-body-sm text-light-on-surface-variant flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] animate-spin">
                    progress_activity
                  </span>
                  <span>Analyse des données en cours...</span>
                </div>
              )}

              {chatError && (
                <div className="p-3 rounded-md bg-sos-container text-on-sos-container text-body-sm">
                  {chatError}
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Bottom Gemini Composer */}
            <div className="p-4 border-t border-light-outline-variant bg-light-surface-container-lowest shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="max-w-4xl mx-auto flex flex-col gap-2"
              >
                {attachedLabel && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-md bg-light-secondary-container text-light-primary text-label-sm">
                    <span className="truncate">Pièce jointe : {attachedLabel}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedLabel('');
                        setAttachedContextText('');
                      }}
                      className="text-sos-red ml-2"
                    >
                      Retirer
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <label
                    title="Joindre un document texte"
                    className="min-h-11 w-11 rounded-md border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center cursor-pointer hover:bg-light-surface-container shrink-0"
                  >
                    <span className="material-symbols-outlined text-[20px]">upload_file</span>
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.json"
                      onChange={(e) => void handleLoadTextFile(e)}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Posez une question sur les SOS, suspects en fuite, enquêtes, DGM, ANR..."
                    className="flex-1 min-h-11 px-4 py-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !promptInput.trim()}
                    className="min-h-11 px-5 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]">send</span>
                    <span>Envoyer</span>
                  </button>
                </div>
              </form>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
