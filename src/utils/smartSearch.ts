import type {
  AgentAccount,
  AlertReport,
  AnrSecureNote,
  BorderCheckLog,
  Complaint,
  CriminalDossier,
  GeoFacility,
  InterInstitutionalExchange,
  ManagedAccountRecord,
  MissingPerson,
  OfficialAlert,
  PortalAccessMode,
  ScreenId,
  SnicsInvestigation,
  SnicsTabId,
  SuspectTrackRecord,
  VehicleRecord,
  WarrantRecord,
} from '../types/pnc';
import { normalizeText } from './geoImportEngine';

export interface SmartSearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  score: number;
  targetScreen: ScreenId;
  opts?: { alertRef?: string; snicsTab?: SnicsTabId };
}

const SYNONYM_MAP: Record<string, string[]> = {
  sos: ['urgence', 'detresse', 'secours', 'alerte', 'police'],
  urgence: ['sos', 'critique', 'hopital', 'secours', 'pompier'],
  hopital: ['sante', 'medical', 'clinique', 'hopital_sante'],
  police: ['commissariat', 'poste', 'pnc', 'commissariat_police'],
  disparu: ['disparition', 'enlevement', 'recherche', 'enfant'],
  suspect: ['fugitif', 'fuite', 'mandat', 'criminel', 'enquete'],
  fuite: ['fugitif', 'suspect', 'frontiere', 'evasion'],
  frontiere: ['passeport', 'visa', 'dgm', 'aeroport', 'poste'],
  passeport: ['dgm', 'visa', 'document', 'frontiere', 'laissez'],
  plainte: ['convocation', 'pv', 'audition', 'depot'],
  voiture: ['vehicule', 'plaque', 'vol', 'auto'],
  vehicule: ['voiture', 'plaque', 'vol'],
  chat: ['message', 'appel', 'discussion', 'whatsapp'],
  ia: ['assistant', 'gemini', 'analyse', 'conversion'],
};

function expandTokens(rawQuery: string): string[][] {
  const tokens = normalizeText(rawQuery)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];
  return tokens.map((tok) => {
    const syns = SYNONYM_MAP[tok] ?? [];
    return [tok, ...syns];
  });
}

function scoreMatch(haystackRaw: string, tokenGroups: string[][]): number {
  if (tokenGroups.length === 0) return 0;
  const hay = normalizeText(haystackRaw);
  let totalScore = 0;
  for (const group of tokenGroups) {
    let groupMatched = false;
    for (let i = 0; i < group.length; i++) {
      const term = group[i];
      if (hay.includes(term)) {
        totalScore += i === 0 ? 10 : 4;
        groupMatched = true;
        break;
      }
    }
    if (!groupMatched) return 0; // All words/intents must match for high precision
  }
  return totalScore;
}

export interface SmartSearchCorpus {
  portalMode: PortalAccessMode;
  reports: AlertReport[];
  officialAlerts: OfficialAlert[];
  missingPersons: MissingPerson[];
  vehicles: VehicleRecord[];
  complaints: Complaint[];
  agents: AgentAccount[];
  geoFacilities: GeoFacility[];
  snicsDossiers: CriminalDossier[];
  snicsInvestigations: SnicsInvestigation[];
  snicsWarrants: WarrantRecord[];
  snicsBorderChecks: BorderCheckLog[];
  snicsExchanges: InterInstitutionalExchange[];
  anrSecureNotes: AnrSecureNote[];
  suspectTracks: SuspectTrackRecord[];
  managedAccounts: ManagedAccountRecord[];
}

export function runSmartSearch(query: string, corpus: SmartSearchCorpus): SmartSearchResult[] {
  const tokenGroups = expandTokens(query);
  if (tokenGroups.length === 0) return [];

  const results: SmartSearchResult[] = [];
  const { portalMode } = corpus;
  const isSuper = portalMode === 'super_admin';
  const isPnc = portalMode === 'pnc' || isSuper;
  const isDgm = portalMode === 'dgm' || isSuper;
  const isAnr = portalMode === 'anr' || isSuper;

  // 1. SOS & Signalements (visible PNC, Super-Admin, and critical SOS for partners)
  for (const r of corpus.reports) {
    if (!isPnc && !r.isSos) continue;
    const score = scoreMatch(
      `${r.reference} ${r.typeLabel} ${r.location} ${r.commune} ${r.provinceCode || ''} ${r.reporter} ${r.description} ${r.statusLabel} ${r.isSos ? 'sos urgence' : ''}`,
      tokenGroups
    );
    if (score > 0) {
      results.push({
        id: `rep-${r.id}`,
        category: r.isSos ? 'SOS' : 'Signalement',
        title: `${r.reference} · ${r.typeLabel}`,
        subtitle: `${r.commune} (${r.statusLabel})`,
        score: score + (r.isSos ? 3 : 0),
        targetScreen: isPnc ? 'alert-detail' : portalMode === 'dgm' ? 'dgm-dashboard' : 'anr-dashboard',
        opts: isPnc ? { alertRef: r.reference } : undefined,
      });
    }
  }

  // 2. Suspect & Fugitive Tracking (visible across services if shared or owned)
  for (const s of corpus.suspectTracks) {
    if (!isSuper && !s.sharedWithPnc && s.originInstitution.toLowerCase() !== portalMode) continue;
    const score = scoreMatch(
      `suspect fuite fugitif ${s.reference} ${s.fullName} ${s.status} ${s.lastLocation} ${s.provinceCode} ${s.directionOrVehicle} ${s.details}`,
      tokenGroups
    );
    if (score > 0) {
      results.push({
        id: `sus-${s.id}`,
        category: 'Suivi Suspect',
        title: `${s.reference} · ${s.fullName}`,
        subtitle: `${s.status} · ${s.lastLocation}`,
        score: score + 4,
        targetScreen:
          portalMode === 'dgm'
            ? 'dgm-verification'
            : portalMode === 'anr'
            ? 'anr-dashboard'
            : 'pnc-liaison',
      });
    }
  }

  // 3. Official Alerts
  for (const a of corpus.officialAlerts) {
    const score = scoreMatch(
      `alerte ${a.category} ${a.title} ${a.message} ${a.zone || ''} ${(a.associatedServices || []).join(' ')}`,
      tokenGroups
    );
    if (score > 0 && isPnc) {
      results.push({
        id: `oa-${a.id}`,
        category: 'Alerte Officielle',
        title: a.title,
        subtitle: a.zone || a.category,
        score,
        targetScreen: 'broadcast',
      });
    }
  }

  // 4. Investigations & Criminal Dossiers (PNC & Super-Admin, or DGM/ANR if partner/lead)
  for (const inv of corpus.snicsInvestigations) {
    const canSee =
      isPnc ||
      inv.leadInstitution.toLowerCase() === portalMode ||
      inv.partnerInstitutions.some((p) => p.toLowerCase() === portalMode);
    if (!canSee) continue;
    const score = scoreMatch(
      `enquete dossier pv ${inv.dossierNumber} ${inv.title} ${inv.opjName} ${inv.leadInstitution} ${inv.status} ${inv.assignedInvestigators.join(' ')}`,
      tokenGroups
    );
    if (score > 0) {
      results.push({
        id: `inv-${inv.id}`,
        category: 'Enquête',
        title: `${inv.dossierNumber} · ${inv.title}`,
        subtitle: `${inv.leadInstitution} · ${inv.status}`,
        score: score + 2,
        targetScreen: isSuper ? 'snics' : 'pnc-liaison',
        opts: isSuper ? { snicsTab: 'investigations' } : undefined,
      });
    }
  }

  if (isPnc) {
    for (const d of corpus.snicsDossiers) {
      const score = scoreMatch(
        `criminel dossier ${d.nationalFileNumber} ${d.lastName} ${d.postName} ${d.firstName} ${d.aliases.join(' ')} ${d.judicialStatus} ${d.responsibleInstitution}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `dos-${d.id}`,
          category: 'Base Criminelle',
          title: `${d.nationalFileNumber} · ${d.lastName} ${d.firstName}`,
          subtitle: `${d.judicialStatus} · ${d.responsibleInstitution}`,
          score,
          targetScreen: isSuper ? 'snics' : 'pnc-liaison',
          opts: isSuper ? { snicsTab: 'dossiers' } : undefined,
        });
      }
    }
  }

  // 5. Warrants (visible to PNC, DGM for border checks, Super-Admin)
  if (isPnc || isDgm) {
    for (const w of corpus.snicsWarrants) {
      const score = scoreMatch(
        `mandat recherche suspect ${w.reference} ${w.warrantType} ${w.subjectName} ${w.issuingAuthority} ${w.status}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `war-${w.id}`,
          category: 'Mandat',
          title: `${w.reference} · ${w.subjectName}`,
          subtitle: `${w.warrantType} · ${w.status}`,
          score,
          targetScreen: portalMode === 'dgm' ? 'dgm-verification' : isSuper ? 'snics' : 'pnc-liaison',
          opts: isSuper ? { snicsTab: 'registries' } : undefined,
        });
      }
    }
  }

  // 6. Missing Persons, Vehicles, Complaints, Agents (PNC & Super-Admin)
  if (isPnc) {
    for (const m of corpus.missingPersons) {
      const score = scoreMatch(
        `disparu disparition ${m.name} ${m.commune} ${m.description || ''} ${m.since}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `mis-${m.id}`,
          category: 'Disparition',
          title: m.name,
          subtitle: `${m.commune} · ${m.found ? 'Retrouvé' : 'Recherché'}`,
          score,
          targetScreen: 'verifications',
        });
      }
    }
    for (const v of corpus.vehicles) {
      const score = scoreMatch(
        `vehicule voiture plaque ${v.plate} ${v.model} ${v.status} ${v.lastSeen || ''}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `veh-${v.id || v.plate}`,
          category: 'Véhicule',
          title: `${v.plate} · ${v.model}`,
          subtitle: v.status,
          score,
          targetScreen: 'verifications',
        });
      }
    }
    for (const c of corpus.complaints) {
      const score = scoreMatch(
        `plainte ${c.reference} ${c.complainant} ${c.reason} ${c.commune || ''} ${c.details || ''}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `cmp-${c.id}`,
          category: 'Plainte',
          title: `${c.reference} · ${c.complainant}`,
          subtitle: c.reason,
          score,
          targetScreen: 'complaints',
        });
      }
    }
    for (const ag of corpus.agents) {
      const score = scoreMatch(
        `agent operateur ${ag.matricule} ${ag.name} ${ag.stationAndRole} ${ag.provinceCode || ''}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `ag-${ag.id}`,
          category: 'Agent',
          title: `${ag.matricule} · ${ag.name}`,
          subtitle: ag.stationAndRole,
          score,
          targetScreen: 'agents',
        });
      }
    }
  }

  // 7. Geo Facilities (Hospitals, Police Posts, Emergency Services)
  for (const g of corpus.geoFacilities) {
    const score = scoreMatch(
      `service urgence hopital poste police carte localisation ${g.name} ${g.category} ${g.provinceName} ${g.cityOrTerritory} ${g.address}`,
      tokenGroups
    );
    if (score > 0) {
      results.push({
        id: `geo-${g.id}`,
        category: 'Service / SIG',
        title: g.name,
        subtitle: `${g.provinceName} · ${g.phoneNumber || g.address}`,
        score,
        targetScreen: isSuper ? 'sics-mobile-hub' : isPnc ? 'map' : portalMode === 'dgm' ? 'dgm-dashboard' : 'anr-dashboard',
      });
    }
  }

  // 8. Border Checks (DGM & Super-Admin)
  if (isDgm) {
    for (const b of corpus.snicsBorderChecks) {
      const score = scoreMatch(
        `frontiere passeport visa dgm ${b.documentNumber} ${b.holderName} ${b.borderPost} ${b.decisionSummary}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `dgm-${b.id}`,
          category: 'Contrôle DGM',
          title: `${b.documentType} ${b.documentNumber} · ${b.holderName}`,
          subtitle: b.borderPost,
          score,
          targetScreen: 'dgm-dashboard',
        });
      }
    }
  }

  // 9. ANR Notes (ANR & Super-Admin, or addressed to PNC)
  for (const n of corpus.anrSecureNotes) {
    const canSee = isAnr || (portalMode === 'pnc' && n.targetInstitution === 'PNC');
    if (!canSee) continue;
    const score = scoreMatch(
      `anr note renseignement ${n.reference} ${n.title} ${n.designatedInvestigator}`,
      tokenGroups
    );
    if (score > 0) {
      results.push({
        id: `anr-${n.id}`,
        category: 'Note ANR',
        title: `${n.reference} · ${n.title}`,
        subtitle: `Destinataire : ${n.targetInstitution}`,
        score,
        targetScreen: portalMode === 'anr' ? 'anr-declassify' : 'pnc-liaison',
      });
    }
  }

  // 10. Inter-institutional exchanges
  for (const ex of corpus.snicsExchanges) {
    const canSee =
      isSuper ||
      ex.fromInstitution.toLowerCase() === portalMode ||
      ex.toInstitution.toLowerCase() === portalMode;
    if (!canSee) continue;
    const score = scoreMatch(
      `requisition echange ${ex.reference} ${ex.subject} ${ex.fromInstitution} ${ex.toInstitution} ${ex.content}`,
      tokenGroups
    );
    if (score > 0) {
      results.push({
        id: `ex-${ex.id}`,
        category: 'Réquisition',
        title: `${ex.reference} · ${ex.subject}`,
        subtitle: `${ex.fromInstitution} → ${ex.toInstitution}`,
        score,
        targetScreen:
          portalMode === 'dgm'
            ? 'dgm-requisitions'
            : portalMode === 'anr'
            ? 'anr-dashboard'
            : 'pnc-liaison',
      });
    }
  }

  // 11. Managed Accounts (Strictly Super-Admin ONLY)
  if (isSuper) {
    for (const acc of corpus.managedAccounts) {
      const score = scoreMatch(
        `compte operateur ${acc.loginId} ${acc.displayName} ${acc.email} ${acc.institution} ${acc.provinceCode}`,
        tokenGroups
      );
      if (score > 0) {
        results.push({
          id: `acc-${acc.id}`,
          category: 'Compte',
          title: `${acc.loginId} · ${acc.displayName}`,
          subtitle: `${acc.institution} · ${acc.active ? 'Actif' : 'Suspendu'}`,
          score,
          targetScreen: 'sics-accounts',
        });
      }
    }
  }

  // Quick navigation shortcuts by intent keyword
  const shortcutChecks: Array<{ keywords: string; item: SmartSearchResult }> = [
    {
      keywords: 'chat discussion message whatsapp appel audio localisation',
      item: {
        id: 'nav-chat',
        category: 'Module',
        title: 'Chat en direct interservices',
        subtitle: 'Messages, audio, fichiers, GPS',
        score: 8,
        targetScreen: 'live-chat',
      },
    },
    {
      keywords: 'ia assistant gemini conversation analyse conversion',
      item: {
        id: 'nav-ai',
        category: 'Module',
        title: 'Assistant IA conversationnel',
        subtitle: 'Analyse & dialogue temps réel',
        score: 8,
        targetScreen: 'ai-assistant',
      },
    },
  ];
  for (const sc of shortcutChecks) {
    const score = scoreMatch(sc.keywords, tokenGroups);
    if (score > 0) results.push({ ...sc.item, score });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 12);
}
