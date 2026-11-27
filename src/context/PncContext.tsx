import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { DRC_26_PROVINCES } from '../data/drcGeoCatalog';
import { DEFAULT_SECURITY_SETTINGS, LIFECYCLE_STEPS } from '../data/initialData';
import {
  handleSupabaseError,
  isSupabaseConfigured,
  OperationType,
  supabase,
} from '../lib/supabase';
import type {
  AgentAccount,
  AlertReport,
  AnrSecureNote,
  AppPreferences,
  AuditLogEntry,
  BorderCheckLog,
  ChatChannelId,
  ChatMessage,
  CitizenConversation,
  CitizenReview,
  CommandGatewayStatus,
  Commissariat,
  Complaint,
  ConnectionAuditLog,
  ConvictedRecord,
  CriminalDossier,
  DossierEvidenceItem,
  DossierHistoryEntry,
  DuplicateCandidate,
  FacilityCategoryCode,
  FineRecord,
  GeoFacility,
  ImportBatchSummary,
  InterInstitutionalExchange,
  InterServiceChatMessage,
  InvestigationPartnerRequest,
  InvestigationTimelineEvent,
  JudicialStatus,
  ManagedAccountRecord,
  MapMarker,
  MissingPerson,
  Mission,
  MobileCitizenRecord,
  MobileWebhookEvent,
  OfficialAlert,
  OperatorActivity,
  OperatorClearance,
  OperatorRole,
  PatrolUnit,
  PortalAccessMode,
  ReportStatusKey,
  ScreenId,
  SecuritySettings,
  ServiceIntegration,
  SicsPlatformInstitution,
  SnicsAccessLevel,
  SnicsInstitution,
  SnicsInvestigation,
  SnicsSensitiveAuditEntry,
  SnicsSpecializedCategory,
  SnicsSpecializedRecord,
  SnicsTabId,
  Summons,
  SuspectTrackRecord,
  UnconfirmedIntelRecord,
  UnitStatus,
  ValidationAuditLog,
  VehicleRecord,
  VerificationStatus,
  WarrantRecord,
} from '../types/pnc';
import { detectDuplicatesAgainstExisting, resolveProvince } from '../utils/geoImportEngine';

export interface OperatorUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export interface CreateReportInput {
  typeLabel: string;
  isSos: boolean;
  provinceCode: string;
  commune: string;
  location: string;
  priority: 'Critique' | 'Élevée' | 'Normale';
  reporter: string;
  gps: string;
  nearestStation: string;
  description: string;
}

export interface CreateFineInput {
  plate: string;
  offense: string;
  amountFc: number;
}

export interface PublishOfficialAlertInput {
  category: OfficialAlert['category'];
  urgency: NonNullable<OfficialAlert['urgency']>;
  zone: string;
  title: string;
  subtitle?: string;
  message: string;
  guidance?: string;
  contactPhone?: string;
  imageUrl?: string;
  pushEnabled?: boolean;
  pinned?: boolean;
  expiresLabel?: string;
  associatedServices?: ('PNC' | 'DGM' | 'ANR')[];
}

export interface CreateMissingPersonInput {
  name: string;
  commune: string;
  since: string;
  photoUrl?: string;
  ageGender?: string;
  description?: string;
  contactPhone?: string;
  priority?: 'Urgent' | 'Normal';
}

export interface CreateVehicleInput {
  plate: string;
  model: string;
  status: VehicleRecord['status'];
  photoUrl?: string;
  lastSeen?: string;
  notes?: string;
}

export interface CreateComplaintInput {
  complainant: string;
  reason: string;
  phone?: string;
  commune?: string;
  category?: string;
  details?: string;
  priority?: 'Urgente' | 'Normale';
  attachmentUrl?: string;
}

export interface CreateConversationInput {
  name: string;
  commune: string;
  phone?: string;
  topic: string;
  initialMessage: string;
  sender?: 'citizen' | 'operator';
}

export interface CreateServiceIntegrationInput {
  name: string;
  category: ServiceIntegration['category'];
  organization: string;
  description: string;
  endpointHint?: string;
  canPublishAlerts: boolean;
  canReceiveSos: boolean;
}

interface PncState {
  activeScreen: ScreenId;
  activeSnicsTab: SnicsTabId;
  selectedAlertRef: string;
  selectedMissionId: string;
  reports: AlertReport[];
  officialAlerts: OfficialAlert[];
  missingPersons: MissingPerson[];
  vehicles: VehicleRecord[];
  patrolUnits: PatrolUnit[];
  complaints: Complaint[];
  summonses: Summons[];
  conversations: CitizenConversation[];
  reviews: CitizenReview[];
  fines: FineRecord[];
  mapMarkers: MapMarker[];
  missions: Mission[];
  agents: AgentAccount[];
  auditLogs: AuditLogEntry[];
  securitySettings: SecuritySettings;
  appPreferences: AppPreferences;
  serviceIntegrations: ServiceIntegration[];
  geoFacilities: GeoFacility[];
  importBatches: ImportBatchSummary[];
  duplicateCandidates: DuplicateCandidate[];
  validationLogs: ValidationAuditLog[];
  // SNICS Inter-Institutional Hub
  snicsInstitution: SnicsInstitution;
  snicsAccessLevel: SnicsAccessLevel;
  snicsDossiers: CriminalDossier[];
  snicsInvestigations: SnicsInvestigation[];
  snicsWarrants: WarrantRecord[];
  snicsConvictions: ConvictedRecord[];
  snicsUnconfirmedIntel: UnconfirmedIntelRecord[];
  snicsBorderChecks: BorderCheckLog[];
  snicsExchanges: InterInstitutionalExchange[];
  snicsSpecializedRecords: SnicsSpecializedRecord[];
  snicsAccessAudits: SnicsSensitiveAuditEntry[];
  // SICS Admin & ANR Sas Sécurisé
  managedAccounts: ManagedAccountRecord[];
  connectionLogs: ConnectionAuditLog[];
  anrSecureNotes: AnrSecureNote[];
  suspectTracks: SuspectTrackRecord[];
  interServiceMessages: InterServiceChatMessage[];
}

const DEFAULT_APP_PREFERENCES: AppPreferences = {
  language: 'fr-CD',
  timezone: 'Africa/Kinshasa',
  defaultProvince: 'CD10',
  autoArchiveDays: 30,
  mobilePreviewSize: 'standard',
  pushByDefault: true,
  soundAlerts: true,
  confirmBeforeClose: true,
};

const DEFAULT_PARTNER_SERVICES: ServiceIntegration[] = [
  {
    id: 'srv-mobile-citoyen',
    name: 'Application Mobile Citoyenne',
    category: 'Mobile Citoyen',
    organization: 'Police Nationale Congolaise',
    description:
      'Diffusion en direct des alertes officielles, avis de disparition, signalements SOS et messagerie citoyenne.',
    endpointHint: 'Canal Mobile Officiel',
    status: 'actif',
    canPublishAlerts: true,
    canReceiveSos: true,
    eventsCount: 0,
  },
  {
    id: 'srv-protection-civile',
    name: 'Protection Civile & Sapeurs-Pompiers',
    category: 'Secours & Pompiers',
    organization: "Ministère de l'Intérieur & Sécurité",
    description:
      'Transmission instantanée des urgences incendie, inondations et catastrophes naturelles vers les casernes.',
    endpointHint: 'Liaison Secours 118',
    status: 'actif',
    canPublishAlerts: false,
    canReceiveSos: true,
    eventsCount: 0,
  },
  {
    id: 'srv-samu-hopitaux',
    name: 'Urgences Médicales & Hôpitaux de Référence',
    category: 'Santé & Hôpitaux',
    organization: 'Réseau Hospitalier National',
    description:
      'Coordination des évacuations sanitaires et orientation vers les structures de santé les plus proches.',
    endpointHint: 'Coordination Médicale',
    status: 'actif',
    canPublishAlerts: false,
    canReceiveSos: true,
    eventsCount: 0,
  },
  {
    id: 'srv-securite-routiere',
    name: 'Commission Nationale de Prévention Routière',
    category: 'Sécurité Routière',
    organization: 'CNPR / Police de Circulation',
    description:
      'Partage des avis de véhicules recherchés, accidents majeurs et alertes de circulation sur les grands axes.',
    endpointHint: 'Réseau Circulation',
    status: 'actif',
    canPublishAlerts: true,
    canReceiveSos: true,
    eventsCount: 0,
  },
  {
    id: 'srv-gouvernorats',
    name: 'Gouvernorats & Maisons Communales',
    category: 'Administration',
    organization: 'Administration Territoriale (26 provinces)',
    description:
      'Relais des communiqués civiques locaux, arrêtés provinciaux et campagnes de prévention de quartier.',
    endpointHint: 'Portail Territorial',
    status: 'pause',
    canPublishAlerts: true,
    canReceiveSos: false,
    eventsCount: 0,
  },
];

interface PncContextValue extends PncState {
  isAuthenticated: boolean;
  supabaseConfigured: boolean;
  currentUser: OperatorUser | null;
  authReady: boolean;
  authError: string | null;
  schemaNotice: string | null;
  cloudSyncActive: boolean;
  isAdminUser: boolean;
  activeClearance: OperatorClearance;
  commissariats: Commissariat[];
  activities: OperatorActivity[];
  collectedBaseFc: number;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signInInstitutional: (
    targetMode: PortalAccessMode,
    identifier: string,
    password: string
  ) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ needsConfirmation: boolean }>;
  signInWithGoogle: () => Promise<void>;
  signOutCloud: () => Promise<void>;
  logout: () => Promise<void>;
  portalMode: PortalAccessMode;
  setPortalMode: (mode: PortalAccessMode) => void;
  sicsAccount: ManagedAccountRecord | null;
  navigate: (
    screen: ScreenId,
    opts?: { alertRef?: string; missionId?: string; snicsTab?: SnicsTabId }
  ) => void;
  // Operational Actions
  createReport: (input: CreateReportInput) => Promise<void>;
  dispatchPatrolFromDashboard: (reference: string, unitLabel: string) => Promise<void>;
  updateReportStatus: (
    reference: string,
    statusKey: ReportStatusKey,
    customLabel?: string
  ) => Promise<void>;
  qualifyAlert: (
    reference: string,
    statusLabel: string,
    statusKey: ReportStatusKey,
    logMessage: string
  ) => Promise<void>;
  addAlertObservation: (reference: string, text: string) => void;
  publishOfficialAlert: (input: PublishOfficialAlertInput) => Promise<void>;
  removeOfficialAlert: (id: string) => Promise<void>;
  createMissingPerson: (input: CreateMissingPersonInput) => Promise<void>;
  markMissingPersonFound: (id: string) => Promise<void>;
  createVehicleRecord: (input: CreateVehicleInput) => Promise<void>;
  updateVehicleStatus: (id: string, status: VehicleRecord['status']) => Promise<void>;
  createPatrolUnit: (callsign: string, leader: string, sector: string) => Promise<void>;
  updatePatrolUnitStatus: (id: string, status: UnitStatus) => Promise<void>;
  createComplaint: (input: CreateComplaintInput) => Promise<void>;
  updateComplaintStatus: (
    id: string,
    status: Complaint['status'],
    notes?: string
  ) => Promise<void>;
  issueSummons: (
    citizen: string,
    placeAndDate: string,
    complaintRef?: string,
    notes?: string
  ) => Promise<void>;
  updateSummonsStatus: (id: string, status: Summons['status']) => Promise<void>;
  createConversation: (input: CreateConversationInput) => Promise<string>;
  sendChatReply: (
    conversationId: string,
    text: string,
    attachmentUrl?: string,
    sender?: 'operator' | 'citizen'
  ) => Promise<void>;
  updateConversationStatus: (
    conversationId: string,
    status: NonNullable<CitizenConversation['status']>
  ) => Promise<void>;
  createCitizenReview: (input: {
    citizen: string;
    commune?: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  replyToCitizenReview: (id: string, response: string) => Promise<void>;
  createFine: (input: CreateFineInput) => Promise<void>;
  markFinePaid: (id: string) => Promise<void>;
  createMission: (alertRef: string, team: string, sector: string) => Promise<void>;
  selectMission: (id: string) => void;
  advanceMissionStep: (id: string, stepIndex: number) => Promise<void>;
  updateOperatorAccess: (
    uid: string,
    updates: Partial<Pick<AgentAccount, 'role' | 'provinceCode' | 'communeName' | 'active'>>
  ) => Promise<void>;
  toggleSecuritySetting: (key: keyof SecuritySettings) => void;
  // Account, Application Preferences & Connected Partner Services
  updateOwnProfile: (updates: {
    displayName: string;
    provinceCode?: string;
    communeName?: string;
  }) => Promise<void>;
  updateOwnPassword: (newPassword: string) => Promise<void>;
  updateAppPreferences: (updates: Partial<AppPreferences>) => Promise<void>;
  addServiceIntegration: (input: CreateServiceIntegrationInput) => Promise<void>;
  updateServiceIntegration: (
    id: string,
    updates: Partial<
      Pick<ServiceIntegration, 'status' | 'canPublishAlerts' | 'canReceiveSos' | 'description'>
    >
  ) => Promise<void>;
  removeServiceIntegration: (id: string) => Promise<void>;
  // National Geospatial Repository Actions
  ingestGeoBatch: (
    batch: ImportBatchSummary,
    incomingFacilities: GeoFacility[],
    incomingDuplicates: DuplicateCandidate[]
  ) => Promise<void>;
  validateGeoFacility: (
    facilityId: string,
    nextStatus: VerificationStatus,
    isOfficialPnc: boolean,
    reason: string,
    updates?: Partial<
      Pick<
        GeoFacility,
        | 'name'
        | 'address'
        | 'communeOrSector'
        | 'quarterOrVillage'
        | 'cityOrTerritory'
        | 'latitude'
        | 'longitude'
        | 'phoneNumber'
      >
    >
  ) => Promise<void>;
  resolveDuplicateCandidate: (
    duplicateId: string,
    action: 'merge' | 'distinct',
    keepFacilityId?: string
  ) => Promise<void>;
  mobileWebhookEvents: MobileWebhookEvent[];
  mobileCitizens: MobileCitizenRecord[];
  registeredCitizensCount: number;
  commandGatewayStatus: CommandGatewayStatus | null;
  sessionAccessToken: string;
  refreshCommandGateway: () => Promise<void>;
  ingestMobileEventToDb: (eventId: string) => Promise<void>;
  // SNICS Actions
  setSnicsInstitution: (inst: SnicsInstitution) => void;
  setSnicsAccessLevel: (level: SnicsAccessLevel) => void;
  recordSnicsAudit: (
    action: string,
    targetRef: string,
    justification: string,
    outcome?: SnicsSensitiveAuditEntry['outcome']
  ) => Promise<void>;
  createCriminalDossier: (input: {
    lastName: string;
    postName: string;
    firstName: string;
    birthDate: string;
    birthPlace: string;
    nationality: string;
    photoUrl?: string;
    aliases: string[];
    identityDocuments: string[];
    procedureReferences: string[];
    judicialStatus: JudicialStatus;
    responsibleInstitution: SnicsInstitution;
    initialSummary: string;
    authority: string;
  }) => Promise<void>;
  updateDossierJudicialStatus: (
    dossierId: string,
    nextStatus: JudicialStatus,
    reference: string,
    summary: string,
    authority: string
  ) => Promise<void>;
  addDossierHistoryEntry: (
    dossierId: string,
    entry: Omit<DossierHistoryEntry, 'id'>
  ) => Promise<void>;
  addDossierEvidence: (
    dossierId: string,
    evidence: Omit<DossierEvidenceItem, 'id' | 'addedAt'>
  ) => Promise<void>;
  createSnicsInvestigation: (input: {
    title: string;
    opjName: string;
    assignedInvestigators: string[];
    leadInstitution: SnicsInstitution;
    partnerInstitutions: SnicsInstitution[];
    judicialDeadline: string;
    initialEvidence?: Omit<DossierEvidenceItem, 'id' | 'addedAt'>;
  }) => Promise<void>;
  addInvestigationEvidence: (
    investigationId: string,
    evidence: Omit<DossierEvidenceItem, 'id' | 'addedAt'>
  ) => Promise<void>;
  updateSnicsInvestigationStatus: (
    investigationId: string,
    status: SnicsInvestigation['status']
  ) => Promise<void>;
  addInvestigationTimelineEvent: (
    investigationId: string,
    event: Omit<InvestigationTimelineEvent, 'id'>
  ) => Promise<void>;
  addInvestigationPartnerRequest: (
    investigationId: string,
    req: Omit<InvestigationPartnerRequest, 'id' | 'createdAt' | 'status' | 'responseSummary'>
  ) => Promise<void>;
  respondInvestigationPartnerRequest: (
    investigationId: string,
    requestId: string,
    status: InvestigationPartnerRequest['status'],
    responseSummary: string
  ) => Promise<void>;
  createWarrantRecord: (input: Omit<WarrantRecord, 'id'>) => Promise<void>;
  updateWarrantStatus: (id: string, status: WarrantRecord['status']) => Promise<void>;
  createConvictedRecord: (input: Omit<ConvictedRecord, 'id'>) => Promise<void>;
  createUnconfirmedIntel: (
    input: Omit<UnconfirmedIntelRecord, 'id' | 'reference' | 'verificationStatus' | 'decisionNotes'>
  ) => Promise<void>;
  decideUnconfirmedIntel: (
    id: string,
    verificationStatus: UnconfirmedIntelRecord['verificationStatus'],
    decisionNotes: string
  ) => Promise<void>;
  recordBorderCheck: (
    input: Omit<BorderCheckLog, 'id' | 'checkedAt' | 'humanVerificationRequired'>
  ) => Promise<void>;
  createInterInstitutionalExchange: (
    input: Omit<InterInstitutionalExchange, 'id' | 'reference' | 'status' | 'createdAt'>
  ) => Promise<void>;
  updateExchangeStatus: (
    id: string,
    status: InterInstitutionalExchange['status'],
    responseText?: string
  ) => Promise<void>;
  createSpecializedRecord: (
    input: Omit<SnicsSpecializedRecord, 'id' | 'reference' | 'recordedAt'>
  ) => Promise<void>;
  // SICS Admin & ANR Actions
  refreshSicsAdminData: () => Promise<void>;
  createManagedAccount: (input: {
    institution: SicsPlatformInstitution;
    displayName?: string;
    loginId?: string;
    email?: string;
    password?: string;
    role: OperatorRole;
    accessLevel: SnicsAccessLevel;
    provinceCode: string;
    communeName: string;
    requireOnboarding?: boolean;
  }) => Promise<{
    account: ManagedAccountRecord;
    issuedCredentials: {
      loginId: string;
      email: string;
      password: string;
      institution: SicsPlatformInstitution;
    };
  }>;
  completeOwnOnboardingProfile: (input: {
    displayName: string;
    grade: string;
    phone: string;
    email: string;
    provinceCode: string;
    communeName: string;
    newPassword: string;
  }) => Promise<void>;
  resetManagedAccountPassword: (
    accountId: string,
    newPassword?: string
  ) => Promise<{
    account: ManagedAccountRecord;
    issuedCredentials: {
      loginId: string;
      email: string;
      password: string;
      institution: SicsPlatformInstitution;
    };
  }>;
  updateManagedAccountScope: (
    accountId: string,
    updates: Partial<
      Pick<
        ManagedAccountRecord,
        | 'displayName'
        | 'grade'
        | 'phone'
        | 'email'
        | 'communeName'
        | 'active'
        | 'accessLevel'
        | 'role'
        | 'institution'
        | 'provinceCode'
      >
    >
  ) => Promise<void>;
  deleteManagedAccount: (accountId: string) => Promise<void>;
  forceLogoutManagedAccount: (accountId: string) => Promise<void>;
  createAnrSecureNote: (input: {
    title: string;
    declassifiedSummary: string;
    internalSourceRef?: string;
    reliabilityLevel: AnrSecureNote['reliabilityLevel'];
    targetInstitution: AnrSecureNote['targetInstitution'];
    designatedInvestigator: string;
    expiresAt: string;
    singleRead: boolean;
    preventPrint: boolean;
  }) => Promise<void>;
  readAnrSecureNote: (noteId: string) => Promise<void>;
  lockAnrSecureNote: (noteId: string) => Promise<void>;
  createSuspectTrack: (input: {
    fullName: string;
    status: SuspectTrackRecord['status'];
    originInstitution: SuspectTrackRecord['originInstitution'];
    lastLocation: string;
    provinceCode: string;
    directionOrVehicle: string;
    urgency: SuspectTrackRecord['urgency'];
    details: string;
    sharedWithPnc: boolean;
  }) => Promise<void>;
  updateSuspectTrackStatus: (
    id: string,
    status: SuspectTrackRecord['status'],
    lastLocation?: string
  ) => Promise<void>;
  sendInterServiceMessage: (input: {
    channelId: ChatChannelId;
    kind: InterServiceChatMessage['kind'];
    text: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    fileName?: string;
    fileRef?: string;
    latitude?: number;
    longitude?: number;
    locationLabel?: string;
  }) => Promise<void>;
  triggerPartnerSosToPnc: (input: {
    originInstitution: 'DGM' | 'ANR';
    postOrSector: string;
    provinceCode: string;
    gps: string;
    summary: string;
    suspectName?: string;
  }) => Promise<string>;
  addMobileEmergencyFacility: (input: {
    name: string;
    category: FacilityCategoryCode;
    provinceCode: string;
    cityOrTerritory: string;
    address: string;
    phoneNumber: string;
    latitude: number;
    longitude: number;
  }) => Promise<void>;
}

function nowTimeString(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function nowDateTimeLabel(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} - ${hh}:${min}`;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '-');
}

function isMissingRelationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    (err.message ?? '').includes('does not exist') ||
    (err.message ?? '').includes('schema cache')
  );
}

function getInitialEmptyState(): PncState {
  return {
    activeScreen: 'dashboard',
    activeSnicsTab: 'overview',
    selectedAlertRef: '',
    selectedMissionId: '',
    reports: [],
    officialAlerts: [],
    missingPersons: [],
    vehicles: [],
    patrolUnits: [],
    complaints: [],
    summonses: [],
    conversations: [],
    reviews: [],
    fines: [],
    mapMarkers: [],
    missions: [],
    agents: [],
    auditLogs: [],
    securitySettings: DEFAULT_SECURITY_SETTINGS,
    appPreferences: DEFAULT_APP_PREFERENCES,
    serviceIntegrations: DEFAULT_PARTNER_SERVICES,
    geoFacilities: [],
    importBatches: [],
    duplicateCandidates: [],
    validationLogs: [],
    snicsInstitution: 'PNC',
    snicsAccessLevel: 4,
    snicsDossiers: [],
    snicsInvestigations: [],
    snicsWarrants: [],
    snicsConvictions: [],
    snicsUnconfirmedIntel: [],
    snicsBorderChecks: [],
    snicsExchanges: [],
    snicsSpecializedRecords: [],
    snicsAccessAudits: [],
    managedAccounts: [],
    connectionLogs: [],
    anrSecureNotes: [],
    suspectTracks: [],
    interServiceMessages: [],
  };
}

function mapSessionUser(session: Session | null): OperatorUser | null {
  const user = session?.user;
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    user.email ||
    'Opérateur PNC';
  return {
    uid: user.id,
    email: user.email || '',
    displayName,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
  };
}

const PncContext = createContext<PncContextValue | null>(null);

export const PncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PncState>(getInitialEmptyState);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);
  const [mobileWebhookEvents, setMobileWebhookEvents] = useState<MobileWebhookEvent[]>([]);
  const [mobileCitizens, setMobileCitizens] = useState<MobileCitizenRecord[]>([]);
  const [commandGatewayStatus, setCommandGatewayStatus] = useState<CommandGatewayStatus | null>(null);
  const [sicsSession, setSicsSession] = useState<{
    token: string;
    account: ManagedAccountRecord;
  } | null>(null);
  const [portalMode, setPortalModeState] = useState<PortalAccessMode>(() => {
    try {
      const saved = window.localStorage.getItem('pnc_portal_mode');
      if (saved === 'super_admin' || saved === 'dgm' || saved === 'anr' || saved === 'pnc') {
        return saved;
      }
      return 'pnc';
    } catch {
      return 'pnc';
    }
  });

  const setPortalMode = (mode: PortalAccessMode) => {
    setPortalModeState(mode);
    try {
      window.localStorage.setItem('pnc_portal_mode', mode);
    } catch {
      // Ignore storage failures
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthError(error.message);
      }
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setAuthReady(true);
      if (!nextSession && !sicsSession) {
        setState(getInitialEmptyState());
        setMobileWebhookEvents([]);
        setMobileCitizens([]);
        setCommandGatewayStatus(null);
        setSchemaNotice(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const currentUser = useMemo(() => {
    if (sicsSession) {
      return {
        uid: sicsSession.account.id,
        email: sicsSession.account.email,
        displayName: sicsSession.account.displayName,
        emailVerified: true,
      };
    }
    return mapSessionUser(session);
  }, [session, sicsSession]);

  const activeAccessToken = sicsSession?.token || session?.access_token || '';
  const isAuthenticated = Boolean(
    (isSupabaseConfigured && authReady && currentUser) || sicsSession
  );

  const loadAllOperationalData = async (uid: string, userEmail: string, userDisplayName: string) => {
    if (!isSupabaseConfigured) return;

    const { data: existingOp, error: opErr } = await supabase
      .from('pnc_operators')
      .select('*')
      .eq('uid', uid)
      .maybeSingle();

    if (opErr) {
      if (isMissingRelationError(opErr)) {
        setSchemaNotice(
          "L'espace de stockage du centre est en attente d'initialisation par l'administrateur."
        );
        return;
      }
    } else {
      setSchemaNotice(null);
      if (!existingOp) {
        const { error: firstInsertErr } = await supabase.from('pnc_operators').insert({
          uid,
          email: userEmail.slice(0, 160),
          display_name: userDisplayName.slice(0, 120),
          role: 'superviseur_national',
          province_code: 'ALL',
          commune_name: 'ALL',
          active: true,
        });
        if (firstInsertErr) {
          await supabase.from('pnc_operators').insert({
            uid,
            email: userEmail.slice(0, 160),
            display_name: userDisplayName.slice(0, 120),
            role: 'operateur_communal',
            province_code: 'CD10',
            commune_name: 'Gombe',
            active: true,
          });
        }
      }
    }

    const [
      operatorsRes,
      facilitiesRes,
      batchesRes,
      valLogsRes,
      reportsRes,
      officialRes,
      patrolsRes,
      missionsRes,
      complaintsRes,
      summonsRes,
      finesRes,
      missingRes,
      vehiclesRes,
      auditsRes,
      convsRes,
      chatMsgsRes,
      reviewsRes,
      servicesRes,
      prefsRes,
      snicsDossiersRes,
      snicsInvRes,
      snicsWarrantsRes,
      snicsConvictionsRes,
      snicsIntelRes,
      snicsBorderRes,
      snicsExchangesRes,
      snicsSpecRes,
      snicsAuditsRes,
    ] = await Promise.all([
      supabase.from('pnc_operators').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_facilities').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_import_batches').select('*').order('created_at', { ascending: false }),
      supabase
        .from('pnc_facility_validation_logs')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('pnc_reports').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_official_alerts').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_patrol_units').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_missions').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_complaints').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_summonses').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_fines').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_missing_persons').select('*').order('created_at', { ascending: false }),
      supabase.from('pnc_vehicles').select('*').order('created_at', { ascending: false }),
      supabase
        .from('pnc_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.from('pnc_conversations').select('*').order('updated_at', { ascending: false }),
      supabase.from('pnc_chat_messages').select('*').order('created_at', { ascending: true }),
      supabase.from('pnc_citizen_reviews').select('*').order('created_at', { ascending: false }),
      supabase
        .from('pnc_service_integrations')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('pnc_app_preferences').select('*').eq('uid', uid).maybeSingle(),
      supabase.from('snics_criminal_dossiers').select('*').order('updated_at', { ascending: false }),
      supabase.from('snics_investigations').select('*').order('updated_at', { ascending: false }),
      supabase.from('snics_warrants').select('*').order('created_at', { ascending: false }),
      supabase.from('snics_convictions').select('*').order('created_at', { ascending: false }),
      supabase.from('snics_unconfirmed_intel').select('*').order('created_at', { ascending: false }),
      supabase.from('snics_border_checks').select('*').order('created_at', { ascending: false }),
      supabase.from('snics_exchanges').select('*').order('created_at', { ascending: false }),
      supabase.from('snics_specialized_records').select('*').order('created_at', { ascending: false }),
      supabase
        .from('snics_access_audits')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);

    const agents: AgentAccount[] = (operatorsRes.data ?? []).map((row) => {
      const role = (row.role as OperatorRole) ?? 'operateur_communal';
      const provCode = String(row.province_code ?? 'CD10');
      const provName =
        provCode === 'ALL'
          ? 'National (26 provinces)'
          : DRC_26_PROVINCES.find((p) => p.pcode === provCode)?.name ?? provCode;
      const roleLabel =
        role === 'superviseur_national'
          ? 'Superviseur National'
          : role === 'commandement_provincial'
          ? 'Commandement Provincial'
          : 'Opérateur Communal';
      return {
        id: String(row.uid),
        matricule: String(row.email ?? row.uid),
        name: String(row.display_name ?? 'Opérateur'),
        email: String(row.email ?? ''),
        role,
        provinceCode: provCode,
        communeName: String(row.commune_name ?? ''),
        stationAndRole: `${provName} — ${roleLabel}`,
        active: row.active !== false,
      };
    });

    const geoFacilities: GeoFacility[] = (facilitiesRes.data ?? []).map((row) => ({
      id: String(row.id),
      externalSourceId: String(row.external_source_id ?? ''),
      name: String(row.name ?? ''),
      category: (row.category as GeoFacility['category']) ?? 'batiment_administratif',
      subType: String(row.sub_type ?? ''),
      provinceCode: String(row.province_code ?? 'CD10'),
      provinceName: String(row.province_name ?? 'Kinshasa'),
      cityOrTerritory: String(row.city_or_territory ?? ''),
      communeOrSector: String(row.commune_or_sector ?? ''),
      quarterOrVillage: String(row.quarter_or_village ?? ''),
      address: String(row.address ?? ''),
      latitude: Number(row.latitude ?? -4.32),
      longitude: Number(row.longitude ?? 15.31),
      sourceCode: String(row.source_code ?? 'PNC_OFFICIEL'),
      importBatchId: String(row.import_batch_id ?? ''),
      originType: (row.origin_type as GeoFacility['originType']) ?? 'communautaire_osm',
      isOfficialPnc: Boolean(row.is_official_pnc),
      verificationStatus: (row.verification_status as VerificationStatus) ?? 'a_verifier',
      phoneNumber: String(row.phone_number ?? ''),
      lastVerifiedAt: row.verified_by_uid ? new Date().toISOString().slice(0, 10) : '',
      verifiedBy: String(row.verified_by_uid ?? ''),
    }));

    const duplicateCandidates = detectDuplicatesAgainstExisting([], geoFacilities);

    const importBatches: ImportBatchSummary[] = (batchesRes.data ?? []).map((row) => ({
      id: String(row.id),
      sourceCode: String(row.source_code ?? ''),
      fileName: String(row.file_name ?? ''),
      fileFormat: (row.file_format as ImportBatchSummary['fileFormat']) ?? 'GeoJSON',
      importedAt: String(row.created_at ?? new Date().toISOString()),
      importedBy: String(row.created_by_uid ?? ''),
      recordsRead: Number(row.records_read ?? 0),
      recordsInserted: Number(row.records_inserted ?? 0),
      recordsRejected: Number(row.records_rejected ?? 0),
      recordsDuplicate: Number(row.records_duplicate ?? 0),
      warnings: [],
    }));

    const validationLogs: ValidationAuditLog[] = (valLogsRes.data ?? []).map((row) => ({
      id: String(row.id),
      facilityId: String(row.facility_id ?? ''),
      facilityName: String(row.facility_id ?? ''),
      previousStatus: (row.previous_status as VerificationStatus) ?? 'a_verifier',
      newStatus: (row.new_status as VerificationStatus) ?? 'a_verifier',
      reason: String(row.reason ?? ''),
      reviewer: String(row.created_by_uid ?? ''),
      reviewedAt: String(row.created_at ?? new Date().toISOString()),
    }));

    const reports: AlertReport[] = (reportsRes.data ?? []).map((row) => ({
      id: String(row.id),
      reference: String(row.reference ?? ''),
      typeLabel: String(row.type_label ?? ''),
      isSos: Boolean(row.is_sos),
      provinceCode: String(row.province_code ?? 'CD10'),
      commune: String(row.commune ?? ''),
      location: String(row.location ?? ''),
      dateTime: String(row.date_time ?? ''),
      statusKey: (row.status_key as ReportStatusKey) ?? 'attente',
      statusLabel: String(row.status_label ?? 'En attente'),
      priority: (row.priority as AlertReport['priority']) ?? 'Normale',
      reporter: String(row.reporter ?? ''),
      gps: String(row.gps ?? ''),
      nearestStation: String(row.nearest_station ?? ''),
      description: String(row.description ?? ''),
      assignedUnit: String(row.assigned_unit ?? '') || undefined,
      eta: String(row.eta ?? '') || undefined,
      observations: [],
    }));

    const officialAlerts: OfficialAlert[] = (officialRes.data ?? []).map((row) => ({
      id: String(row.id),
      category: (row.category as OfficialAlert['category']) ?? 'Info',
      urgency: (row.urgency as OfficialAlert['urgency']) ?? 'Élevé',
      zone: String(row.zone ?? 'Toutes les provinces'),
      title: String(row.title ?? ''),
      subtitle: String(row.subtitle ?? ''),
      message: String(row.message ?? ''),
      guidance: String(row.guidance ?? ''),
      contactPhone: String(row.contact_phone ?? '112'),
      imageUrl: String(row.image_url ?? ''),
      pushEnabled: row.push_enabled !== false,
      pinned: Boolean(row.pinned),
      expiresLabel: String(row.expires_label ?? '48 heures'),
      publishedAt: String(row.published_at ?? ''),
    }));

    const patrolUnits: PatrolUnit[] = (patrolsRes.data ?? []).map((row) => ({
      id: String(row.id),
      callsign: String(row.callsign ?? ''),
      leader: String(row.leader ?? ''),
      sector: String(row.sector ?? ''),
      linkedIntervention: String(row.mission_ref ?? '-'),
      status: (row.status as UnitStatus) ?? 'dispo',
    }));

    const missions: Mission[] = (missionsRes.data ?? []).map((row) => ({
      id: String(row.id),
      reference: String(row.reference ?? ''),
      team: String(row.team ?? ''),
      sector: String(row.sector ?? ''),
      stepIndex: Number(row.step_index ?? 1),
      stepLabel: String(row.step_label ?? 'Nouvelle'),
      alertRef: String(row.alert_ref ?? ''),
    }));

    const complaints: Complaint[] = (complaintsRes.data ?? []).map((row) => ({
      id: String(row.id),
      reference: String(row.reference ?? ''),
      complainant: String(row.citizen ?? ''),
      phone: String(row.phone ?? ''),
      commune: String(row.commune ?? ''),
      category: String(row.category ?? 'Général'),
      reason: String(row.subject ?? ''),
      details: String(row.details ?? ''),
      priority: (row.priority as Complaint['priority']) ?? 'Normale',
      attachmentUrl: String(row.attachment_url ?? ''),
      notes: String(row.notes ?? ''),
      status: (row.status as Complaint['status']) ?? 'instruction',
    }));

    const summonses: Summons[] = (summonsRes.data ?? []).map((row) => ({
      id: String(row.id),
      citizen: String(row.citizen ?? ''),
      placeAndDate: String(row.place_and_date ?? ''),
      complaintRef: String(row.complaint_ref ?? ''),
      notes: String(row.notes ?? ''),
      status: (row.status as Summons['status']) ?? 'Notifiée',
    }));

    const fines: FineRecord[] = (finesRes.data ?? []).map((row) => ({
      id: String(row.id),
      reference: String(row.reference ?? ''),
      plate: String(row.plate ?? ''),
      offense: String(row.offense ?? ''),
      amountFc: Number(row.amount_fc ?? 0),
      paid: Boolean(row.paid),
      statusLabel: String(row.status_label ?? 'En attente'),
    }));

    const missingPersons: MissingPerson[] = (missingRes.data ?? []).map((row) => {
      const details = String(row.details ?? '');
      const [sincePart, communePart] = details.split(' · ');
      return {
        id: String(row.id),
        name: String(row.name ?? ''),
        photoUrl: String(row.photo_url ?? ''),
        since: sincePart || '-',
        commune: communePart || '-',
        ageGender: String(row.age_gender ?? ''),
        description: String(row.description ?? ''),
        contactPhone: String(row.contact_phone ?? '112'),
        priority: (row.priority as MissingPerson['priority']) ?? 'Urgent',
        found: Boolean(row.found),
      };
    });

    const vehicles: VehicleRecord[] = (vehiclesRes.data ?? []).map((row) => ({
      id: String(row.id),
      plate: String(row.plate ?? ''),
      model: String(row.model ?? ''),
      photoUrl: String(row.photo_url ?? ''),
      lastSeen: String(row.last_seen ?? ''),
      notes: String(row.notes ?? ''),
      status: (row.status_label as VehicleRecord['status']) ?? 'Signalé volé',
    }));

    const auditLogs: AuditLogEntry[] = (auditsRes.data ?? []).map((row) => ({
      id: String(row.id),
      timestamp: String(row.timestamp ?? ''),
      operator: String(row.operator ?? ''),
      action: String(row.action ?? ''),
    }));

    const messagesByConv = new Map<string, ChatMessage[]>();
    if (!chatMsgsRes.error && Array.isArray(chatMsgsRes.data)) {
      for (const row of chatMsgsRes.data) {
        const convId = String(row.conversation_id ?? '');
        const list = messagesByConv.get(convId) ?? [];
        list.push({
          id: String(row.id),
          sender: (row.sender as ChatMessage['sender']) ?? 'citizen',
          senderName: String(row.sender_name ?? ''),
          text: String(row.text ?? ''),
          attachmentUrl: String(row.attachment_url ?? '') || undefined,
          time: String(row.time_label ?? ''),
        });
        messagesByConv.set(convId, list);
      }
    }

    const loadedConversations: CitizenConversation[] | null = !convsRes.error
      ? (convsRes.data ?? []).map((row) => ({
          id: String(row.id),
          name: String(row.name ?? 'Citoyen'),
          commune: String(row.commune ?? 'Kinshasa'),
          phone: String(row.phone ?? ''),
          topic: String(row.topic ?? 'Assistance citoyenne'),
          status: (row.status as CitizenConversation['status']) ?? 'ouverte',
          unreadCount: Number(row.unread_count ?? 0),
          avatarUrl: '',
          online: row.online !== false,
          messages: messagesByConv.get(String(row.id)) ?? [],
        }))
      : null;

    const loadedReviews: CitizenReview[] | null = !reviewsRes.error
      ? (reviewsRes.data ?? []).map((row) => ({
          id: String(row.id),
          citizen: String(row.citizen ?? 'Citoyen'),
          commune: String(row.commune ?? ''),
          rating: Number(row.rating ?? 5),
          comment: String(row.comment ?? ''),
          response: String(row.response ?? ''),
        }))
      : null;

    const loadedServices: ServiceIntegration[] | null =
      !servicesRes.error && (servicesRes.data ?? []).length > 0
        ? (servicesRes.data ?? []).map((row) => ({
            id: String(row.id),
            name: String(row.name ?? ''),
            category: (row.category as ServiceIntegration['category']) ?? 'Autre Partenaire',
            organization: String(row.organization ?? ''),
            description: String(row.description ?? ''),
            endpointHint: String(row.endpoint_hint ?? ''),
            status: (row.status as ServiceIntegration['status']) ?? 'actif',
            canPublishAlerts: Boolean(row.can_publish_alerts),
            canReceiveSos: row.can_receive_sos !== false,
            eventsCount: Number(row.events_count ?? 0),
          }))
        : null;

    const loadedPreferences: AppPreferences | null =
      !prefsRes.error && prefsRes.data
        ? {
            language: (prefsRes.data.language as AppPreferences['language']) ?? 'fr-CD',
            timezone:
              (prefsRes.data.timezone as AppPreferences['timezone']) ?? 'Africa/Kinshasa',
            defaultProvince: String(prefsRes.data.default_province ?? 'CD10'),
            autoArchiveDays: Number(prefsRes.data.auto_archive_days ?? 30),
            mobilePreviewSize:
              (prefsRes.data.mobile_preview_size as AppPreferences['mobilePreviewSize']) ??
              'standard',
            pushByDefault: prefsRes.data.push_by_default !== false,
            soundAlerts: prefsRes.data.sound_alerts !== false,
            confirmBeforeClose: prefsRes.data.confirm_before_close !== false,
          }
        : null;

    const loadedSnicsDossiers: CriminalDossier[] | null = !snicsDossiersRes.error
      ? (snicsDossiersRes.data ?? []).map((row) => ({
          id: String(row.id),
          nationalFileNumber: String(row.national_file_number ?? ''),
          lastName: String(row.last_name ?? ''),
          postName: String(row.post_name ?? ''),
          firstName: String(row.first_name ?? ''),
          birthDate: String(row.birth_date ?? ''),
          birthPlace: String(row.birth_place ?? ''),
          nationality: String(row.nationality ?? 'Congolaise (RDC)'),
          photoUrl: String(row.photo_url ?? ''),
          aliases: Array.isArray(row.aliases_json) ? (row.aliases_json as string[]) : [],
          identityDocuments: Array.isArray(row.identity_docs_json)
            ? (row.identity_docs_json as string[])
            : [],
          procedureReferences: Array.isArray(row.procedure_refs_json)
            ? (row.procedure_refs_json as string[])
            : [],
          judicialStatus: (row.judicial_status as JudicialStatus) ?? 'denonce',
          responsibleInstitution: (row.responsible_institution as SnicsInstitution) ?? 'PNC',
          createdAt: String(row.created_at ?? new Date().toISOString()).slice(0, 10),
          updatedAt: String(row.updated_at ?? new Date().toISOString()).slice(0, 10),
          history: Array.isArray(row.history_json) ? (row.history_json as DossierHistoryEntry[]) : [],
          evidences: Array.isArray(row.evidences_json)
            ? (row.evidences_json as DossierEvidenceItem[])
            : [],
        }))
      : null;

    const loadedSnicsInvestigations: SnicsInvestigation[] | null = !snicsInvRes.error
      ? (snicsInvRes.data ?? []).map((row) => ({
          id: String(row.id),
          dossierNumber: String(row.dossier_number ?? ''),
          title: String(row.title ?? ''),
          opjName: String(row.opj_name ?? ''),
          assignedInvestigators: Array.isArray(row.assigned_investigators_json)
            ? (row.assigned_investigators_json as string[])
            : [],
          leadInstitution: (row.lead_institution as SnicsInstitution) ?? 'PNC',
          partnerInstitutions: Array.isArray(row.partner_institutions_json)
            ? (row.partner_institutions_json as SnicsInstitution[])
            : [],
          status: (row.status as SnicsInvestigation['status']) ?? 'Ouverte',
          openedAt: String(row.opened_at ?? ''),
          judicialDeadline: String(row.judicial_deadline ?? ''),
          closedAt: String(row.closed_at ?? '') || undefined,
          timeline: Array.isArray(row.timeline_json)
            ? (row.timeline_json as InvestigationTimelineEvent[])
            : [],
          partnerRequests: Array.isArray(row.partner_requests_json)
            ? (row.partner_requests_json as InvestigationPartnerRequest[])
            : [],
        }))
      : null;

    const loadedSnicsWarrants: WarrantRecord[] | null = !snicsWarrantsRes.error
      ? (snicsWarrantsRes.data ?? []).map((row) => ({
          id: String(row.id),
          reference: String(row.reference ?? ''),
          warrantType: (row.warrant_type as WarrantRecord['warrantType']) ?? "Mandat d'amener",
          subjectName: String(row.subject_name ?? ''),
          issuingAuthority: String(row.issuing_authority ?? ''),
          issuedAt: String(row.issued_at ?? ''),
          validUntil: String(row.valid_until ?? ''),
          status: (row.status as WarrantRecord['status']) ?? 'Actif',
          diffusionRestrictions: String(row.diffusion_restrictions ?? ''),
          institution: (row.institution as SnicsInstitution) ?? 'Justice',
        }))
      : null;

    const loadedSnicsConvictions: ConvictedRecord[] | null = !snicsConvictionsRes.error
      ? (snicsConvictionsRes.data ?? []).map((row) => ({
          id: String(row.id),
          judgmentNumber: String(row.judgment_number ?? ''),
          personName: String(row.person_name ?? ''),
          jurisdiction: String(row.jurisdiction ?? ''),
          offenseNature: String(row.offense_nature ?? ''),
          convictionDate: String(row.conviction_date ?? ''),
          sentence: String(row.sentence ?? ''),
          appealStatus: (row.appeal_status as ConvictedRecord['appealStatus']) ?? 'Définitif',
          currentSituation:
            (row.current_situation as ConvictedRecord['currentSituation']) ?? 'En détention',
        }))
      : null;

    const loadedSnicsIntel: UnconfirmedIntelRecord[] | null = !snicsIntelRes.error
      ? (snicsIntelRes.data ?? []).map((row) => ({
          id: String(row.id),
          reference: String(row.reference ?? ''),
          source: String(row.source ?? ''),
          receivedDate: String(row.received_date ?? ''),
          subjectSummary: String(row.subject_summary ?? ''),
          reliability: (row.reliability as UnconfirmedIntelRecord['reliability']) ?? 'À corroborer',
          verificationStatus:
            (row.verification_status as UnconfirmedIntelRecord['verificationStatus']) ??
            'En vérification',
          decisionNotes: String(row.decision_notes ?? ''),
          ownerInstitution: (row.owner_institution as SnicsInstitution) ?? 'ANR',
        }))
      : null;

    const loadedSnicsBorderChecks: BorderCheckLog[] | null = !snicsBorderRes.error
      ? (snicsBorderRes.data ?? []).map((row) => ({
          id: String(row.id),
          documentNumber: String(row.document_number ?? ''),
          documentType: (row.document_type as BorderCheckLog['documentType']) ?? 'Passeport',
          holderName: String(row.holder_name ?? ''),
          nationality: String(row.nationality ?? ''),
          borderPost: String(row.border_post ?? ''),
          documentAuthentic: row.document_authentic !== false,
          activeWarrantFound: Boolean(row.active_warrant_found),
          exitBanActive: Boolean(row.exit_ban_active),
          officialAlertActive: Boolean(row.official_alert_active),
          administrativeStayBan: Boolean(row.administrative_stay_ban),
          lostOrStolenDocument: Boolean(row.lost_or_stolen_document),
          issuingReference: String(row.issuing_reference ?? ''),
          humanVerificationRequired: row.human_verification_required !== false,
          verifiedByAgent: String(row.verified_by_agent ?? ''),
          decisionSummary: String(row.decision_summary ?? ''),
          checkedAt: String(row.checked_at ?? ''),
        }))
      : null;

    const loadedSnicsExchanges: InterInstitutionalExchange[] | null = !snicsExchangesRes.error
      ? (snicsExchangesRes.data ?? []).map((row) => ({
          id: String(row.id),
          reference: String(row.reference ?? ''),
          kind: (row.kind as InterInstitutionalExchange['kind']) ?? 'Demande officielle',
          fromInstitution: (row.from_institution as SnicsInstitution) ?? 'PNC',
          toInstitution: (row.to_institution as SnicsInstitution) ?? 'DGM',
          subject: String(row.subject ?? ''),
          content: String(row.content ?? ''),
          confidentiality:
            (row.confidentiality as InterInstitutionalExchange['confidentiality']) ?? 'Confidentiel',
          reliabilityLevel:
            (row.reliability_level as InterInstitutionalExchange['reliabilityLevel']) ??
            'Officiel provisoire',
          provenance: String(row.provenance ?? ''),
          reuseConditions: String(row.reuse_conditions ?? ''),
          expiresAt: String(row.expires_at ?? ''),
          status: (row.status as InterInstitutionalExchange['status']) ?? 'Validation requise',
          responseText: String(row.response_text ?? '') || undefined,
          approvedBy: String(row.approved_by ?? '') || undefined,
          createdAt: String(row.created_at_label ?? ''),
        }))
      : null;

    const loadedSnicsSpec: SnicsSpecializedRecord[] | null = !snicsSpecRes.error
      ? (snicsSpecRes.data ?? []).map((row) => ({
          id: String(row.id),
          category: (row.category as SnicsSpecializedCategory) ?? 'imei_vole',
          reference: String(row.reference ?? ''),
          title: String(row.title ?? ''),
          identifier: String(row.identifier ?? ''),
          institution: (row.institution as SnicsInstitution) ?? 'PNC',
          status: String(row.status ?? 'Enregistré'),
          details: String(row.details ?? ''),
          recordedAt: String(row.recorded_at ?? ''),
        }))
      : null;

    const loadedSnicsAudits: SnicsSensitiveAuditEntry[] | null = !snicsAuditsRes.error
      ? (snicsAuditsRes.data ?? []).map((row) => ({
          id: String(row.id),
          timestamp: String(row.timestamp_label ?? ''),
          operator: String(row.operator_name ?? ''),
          institution: (row.institution as SnicsInstitution) ?? 'PNC',
          accessLevel: (Number(row.access_level ?? 2) as SnicsAccessLevel),
          action: String(row.action ?? ''),
          targetRef: String(row.target_ref ?? ''),
          justification: String(row.justification ?? ''),
          outcome: (row.outcome as SnicsSensitiveAuditEntry['outcome']) ?? 'Autorisé',
        }))
      : null;

    setState((prev) => {
      const mergedGeoFacilities = !facilitiesRes.error
        ? (() => {
            const map = new Map<string, GeoFacility>();
            for (const f of geoFacilities) map.set(f.id, f);
            for (const f of prev.geoFacilities) {
              if (f.sourceCode === 'SICS_MOBILE_HUB' && !map.has(f.id)) map.set(f.id, f);
            }
            return Array.from(map.values());
          })()
        : prev.geoFacilities;

      return {
        ...prev,
      agents: !operatorsRes.error ? agents : prev.agents,
      geoFacilities: mergedGeoFacilities,
      duplicateCandidates,
      importBatches: !batchesRes.error ? importBatches : prev.importBatches,
      validationLogs: !valLogsRes.error ? validationLogs : prev.validationLogs,
      reports: !reportsRes.error ? reports : prev.reports,
      selectedAlertRef:
        prev.selectedAlertRef && reports.some((r) => r.reference === prev.selectedAlertRef)
          ? prev.selectedAlertRef
          : reports[0]?.reference ?? prev.selectedAlertRef,
      officialAlerts: !officialRes.error ? officialAlerts : prev.officialAlerts,
      patrolUnits: !patrolsRes.error ? patrolUnits : prev.patrolUnits,
      missions: !missionsRes.error ? missions : prev.missions,
      selectedMissionId:
        prev.selectedMissionId && missions.some((m) => m.id === prev.selectedMissionId)
          ? prev.selectedMissionId
          : missions[0]?.id ?? prev.selectedMissionId,
      complaints: !complaintsRes.error ? complaints : prev.complaints,
      summonses: !summonsRes.error ? summonses : prev.summonses,
      fines: !finesRes.error ? fines : prev.fines,
      missingPersons: !missingRes.error ? missingPersons : prev.missingPersons,
      vehicles: !vehiclesRes.error ? vehicles : prev.vehicles,
      auditLogs: !auditsRes.error ? auditLogs : prev.auditLogs,
      conversations: loadedConversations !== null ? loadedConversations : prev.conversations,
      reviews: loadedReviews !== null ? loadedReviews : prev.reviews,
      serviceIntegrations:
        loadedServices !== null ? loadedServices : prev.serviceIntegrations,
      appPreferences: loadedPreferences !== null ? loadedPreferences : prev.appPreferences,
      snicsDossiers: loadedSnicsDossiers !== null ? loadedSnicsDossiers : prev.snicsDossiers,
      snicsInvestigations:
        loadedSnicsInvestigations !== null ? loadedSnicsInvestigations : prev.snicsInvestigations,
      snicsWarrants: loadedSnicsWarrants !== null ? loadedSnicsWarrants : prev.snicsWarrants,
      snicsConvictions:
        loadedSnicsConvictions !== null ? loadedSnicsConvictions : prev.snicsConvictions,
      snicsUnconfirmedIntel:
        loadedSnicsIntel !== null ? loadedSnicsIntel : prev.snicsUnconfirmedIntel,
      snicsBorderChecks:
        loadedSnicsBorderChecks !== null ? loadedSnicsBorderChecks : prev.snicsBorderChecks,
      snicsExchanges: loadedSnicsExchanges !== null ? loadedSnicsExchanges : prev.snicsExchanges,
      snicsSpecializedRecords:
        loadedSnicsSpec !== null ? loadedSnicsSpec : prev.snicsSpecializedRecords,
      snicsAccessAudits:
        loadedSnicsAudits !== null ? loadedSnicsAudits : prev.snicsAccessAudits,
      };
    });
  };

  const syncBridgeItem = async (
    type:
      | 'exchange'
      | 'border_check'
      | 'anr_note'
      | 'audit'
      | 'suspect_track'
      | 'chat_message'
      | 'investigation'
      | 'sos_report'
      | 'official_alert'
      | 'geo_facility',
    payload: unknown
  ) => {
    if (!activeAccessToken) return;
    try {
      await fetch('/api/sics/bridge/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeAccessToken}`,
        },
        body: JSON.stringify({ type, payload }),
      });
    } catch {
      // Non-blocking cross-portal relay
    }
  };

  const refreshSicsAdminData = async () => {
    if (!activeAccessToken) return;
    try {
      const headers = { Authorization: `Bearer ${activeAccessToken}` };
      const bridgeRes = await fetch('/api/sics/bridge/snapshot', { headers });
      if (bridgeRes.ok) {
        const snap = (await bridgeRes.json()) as {
          exchanges?: InterInstitutionalExchange[];
          borderChecks?: BorderCheckLog[];
          anrNotes?: AnrSecureNote[];
          audits?: SnicsSensitiveAuditEntry[];
          suspectTracks?: SuspectTrackRecord[];
          chatMessages?: InterServiceChatMessage[];
          investigations?: SnicsInvestigation[];
          sosReports?: AlertReport[];
          officialAlerts?: OfficialAlert[];
          geoFacilities?: GeoFacility[];
        };
        setState((prev) => {
          const mergeById = <T extends { id: string }>(local: T[], remote: T[] = []): T[] => {
            const map = new Map<string, T>();
            for (const r of remote) map.set(r.id, r);
            for (const l of local) {
              if (!map.has(l.id)) map.set(l.id, l);
            }
            return Array.from(map.values());
          };
          const mergedChats = mergeById(prev.interServiceMessages, snap.chatMessages).sort((a, b) =>
            a.id.localeCompare(b.id)
          );
          return {
            ...prev,
            snicsExchanges: mergeById(prev.snicsExchanges, snap.exchanges),
            snicsBorderChecks: mergeById(prev.snicsBorderChecks, snap.borderChecks),
            anrSecureNotes: mergeById(prev.anrSecureNotes, snap.anrNotes),
            snicsAccessAudits: mergeById(prev.snicsAccessAudits, snap.audits),
            suspectTracks: mergeById(prev.suspectTracks, snap.suspectTracks),
            interServiceMessages: mergedChats,
            snicsInvestigations: mergeById(prev.snicsInvestigations, snap.investigations),
            reports: mergeById(prev.reports, snap.sosReports),
            officialAlerts: mergeById(prev.officialAlerts, snap.officialAlerts),
            geoFacilities: mergeById(prev.geoFacilities, snap.geoFacilities),
          };
        });
      }

      if (portalMode === 'super_admin') {
        const [accRes, logsRes] = await Promise.all([
          fetch('/api/sics/accounts', { headers }),
          fetch('/api/sics/logs', { headers }),
        ]);
        if (accRes.ok) {
          const accJson = (await accRes.json()) as { accounts?: ManagedAccountRecord[] };
          if (Array.isArray(accJson.accounts)) {
            setState((prev) => ({ ...prev, managedAccounts: accJson.accounts! }));
          }
        }
        if (logsRes.ok) {
          const logsJson = (await logsRes.json()) as { logs?: ConnectionAuditLog[] };
          if (Array.isArray(logsJson.logs)) {
            setState((prev) => ({ ...prev, connectionLogs: logsJson.logs! }));
          }
        }
      }
    } catch {
      // Ignore transient bridge errors
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    if (session?.access_token) {
      void loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);
    }
    void refreshSicsAdminData();

    const channel = session?.access_token
      ? supabase
          .channel('pnc-command-sync')
          .on('postgres_changes', { event: '*', schema: 'public' }, () => {
            void loadAllOperationalData(
              currentUser.uid,
              currentUser.email,
              currentUser.displayName
            );
          })
          .subscribe()
      : null;

    const pollTimer = window.setInterval(() => {
      if (session?.access_token) {
        void loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);
      }
      void refreshSicsAdminData();
    }, 15_000);

    return () => {
      window.clearInterval(pollTimer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, currentUser?.uid, activeAccessToken, portalMode]);

  const reloadNow = async () => {
    if (!currentUser) return;
    if (session?.access_token) {
      await loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);
    }
    await refreshSicsAdminData();
  };

  const writeAuditLog = async (action: string) => {
    if (!currentUser) return;
    const logId = makeDocId('aud');
    const timestamp = nowTimeString();
    const operatorName = (currentUser.displayName || currentUser.email || 'Opérateur').slice(0, 160);
    const cleanAction = action.slice(0, 300);
    setState((prev) => ({
      ...prev,
      auditLogs: [{ id: logId, timestamp, operator: operatorName, action: cleanAction }, ...prev.auditLogs].slice(0, 150),
    }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_audit_logs').insert({
        id: logId,
        timestamp,
        operator: operatorName,
        action: cleanAction,
        created_by_uid: currentUser.uid,
      });
      if (error && !isMissingRelationError(error)) {
        console.warn('Supabase audit log skipped:', error.message);
      }
    }
  };

  const defaultScreenForMode = (mode: PortalAccessMode): ScreenId => {
    if (mode === 'dgm') return 'dgm-dashboard';
    if (mode === 'anr') return 'anr-dashboard';
    return 'dashboard';
  };

  const defaultInstForMode = (mode: PortalAccessMode): SnicsInstitution => {
    if (mode === 'dgm') return 'DGM';
    if (mode === 'anr') return 'ANR';
    return 'PNC';
  };

  const signInWithPassword = async (email: string, password: string) => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = "Le portail est en cours de configuration. Contactez l'administrateur du centre.";
      setAuthError(msg);
      throw new Error(msg);
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setAuthError('Identifiants invalides ou accès non autorisé.');
      throw error;
    }
    if (data.session?.access_token) {
      void fetch('/api/sics/logs/record', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          loginId: email.trim(),
          institution: portalMode === 'super_admin' ? 'SICS_ADMIN' : defaultInstForMode(portalMode),
          portalMode,
          eventType: 'CONNEXION_REUSSIE',
          detail: `Connexion Supabase validée (${portalMode.toUpperCase()})`,
        }),
      }).catch(() => undefined);
    }
  };

  const signInInstitutional = async (
    targetMode: PortalAccessMode,
    identifier: string,
    password: string
  ) => {
    setAuthError(null);
    setPortalMode(targetMode);

    const response = await fetch('/api/sics/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portalMode: targetMode,
        identifier: identifier.trim(),
        password,
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        token: string;
        account: ManagedAccountRecord;
      };
      setSicsSession({ token: data.token, account: data.account });
      setState((prev) => ({
        ...prev,
        activeScreen: defaultScreenForMode(targetMode),
        snicsInstitution: defaultInstForMode(targetMode),
        snicsAccessLevel: data.account.accessLevel,
      }));
      // Try background Supabase Auth login if provisioned there too
      if (isSupabaseConfigured && data.account.email) {
        void supabase.auth
          .signInWithPassword({ email: data.account.email, password })
          .catch(() => undefined);
      }
      return;
    }

    const errJson = (await response.json().catch(() => ({}))) as { error?: string };
    if (response.status === 404 && errJson.error === 'USE_SUPABASE_FALLBACK') {
      await signInWithPassword(identifier, password);
      setState((prev) => ({
        ...prev,
        activeScreen: defaultScreenForMode(targetMode),
        snicsInstitution: defaultInstForMode(targetMode),
      }));
      return;
    }

    // Also allow existing Supabase operator on PNC tab if they already had a Supabase account
    if (response.status === 404 && targetMode === 'pnc' && identifier.includes('@')) {
      try {
        await signInWithPassword(identifier, password);
        setState((prev) => ({
          ...prev,
          activeScreen: 'dashboard',
          snicsInstitution: 'PNC',
        }));
        return;
      } catch {
        // Keep institutional error below
      }
    }

    const message = errJson.error || 'Identifiants invalides ou accès refusé.';
    setAuthError(message);
    throw new Error(message);
  };

  const signUpWithEmail = async (email: string, password: string, fullName: string) => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = "Le portail est en cours de configuration. Contactez l'administrateur du centre.";
      setAuthError(msg);
      throw new Error(msg);
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() || email.trim() },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      setAuthError("Impossible de créer le compte pour le moment. Vérifiez l'adresse e-mail.");
      throw error;
    }
    return { needsConfirmation: !data.session };
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = "Le portail est en cours de configuration. Contactez l'administrateur du centre.";
      setAuthError(msg);
      throw new Error(msg);
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      setAuthError('Connexion professionnelle temporairement indisponible.');
      throw error;
    }
  };

  const signOutCloud = async () => {
    if (activeAccessToken && currentUser) {
      void fetch('/api/sics/logs/record', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeAccessToken}`,
        },
        body: JSON.stringify({
          loginId: sicsSession?.account.loginId || currentUser.email || currentUser.uid,
          institution: sicsSession?.account.institution || (portalMode === 'super_admin' ? 'SICS_ADMIN' : defaultInstForMode(portalMode)),
          portalMode,
          eventType: 'DECONNEXION',
          detail: 'Déconnexion volontaire',
        }),
      }).catch(() => undefined);
    }
    setSicsSession(null);
    setState(getInitialEmptyState());
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
  };

  const logout = async () => {
    await signOutCloud();
  };

  const navigate = (
    screen: ScreenId,
    opts?: { alertRef?: string; missionId?: string; snicsTab?: SnicsTabId }
  ) => {
    setState((prev) => ({
      ...prev,
      activeScreen: screen,
      activeSnicsTab: opts?.snicsTab ?? prev.activeSnicsTab,
      selectedAlertRef: opts?.alertRef ?? prev.selectedAlertRef,
      selectedMissionId: opts?.missionId ?? prev.selectedMissionId,
    }));
  };

  const createReport = async (input: CreateReportInput) => {
    if (!currentUser) return;
    const id = makeDocId('rep');
    const reference = `SOS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    const dateTime = nowDateTimeLabel();
    const localReport: AlertReport = {
      id,
      reference,
      typeLabel: input.typeLabel,
      isSos: input.isSos,
      commune: input.commune,
      provinceCode: input.provinceCode,
      location: input.location,
      dateTime,
      statusKey: 'attente',
      statusLabel: 'En attente',
      priority: input.priority,
      reporter: input.reporter,
      gps: input.gps,
      nearestStation: input.nearestStation,
      description: input.description,
      assignedUnit: '',
      eta: '',
      observations: [],
    };
    setState((prev) => ({
      ...prev,
      reports: [localReport, ...prev.reports],
      selectedAlertRef: reference,
    }));
    void syncBridgeItem('sos_report', localReport);

    if (session?.access_token) {
      const { error } = await supabase.from('pnc_reports').insert({
        id,
        reference,
        type_label: input.typeLabel.slice(0, 120),
        is_sos: input.isSos,
        commune: input.commune.slice(0, 100),
        province_code: input.provinceCode.slice(0, 16),
        location: input.location.slice(0, 200),
        date_time: dateTime,
        status_key: 'attente',
        status_label: 'En attente',
        priority: input.priority,
        reporter: input.reporter.slice(0, 160),
        gps: input.gps.slice(0, 120),
        nearest_station: input.nearestStation.slice(0, 160),
        description: input.description.slice(0, 1500),
        assigned_unit: '',
        eta: '',
        created_by_uid: currentUser.uid,
      });
      if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_reports');
      await reloadNow();
    }
    await writeAuditLog(`Enregistrement signalement ${reference} (${input.typeLabel})`);
  };

  const dispatchPatrolFromDashboard = async (reference: string, unitLabel: string) => {
    if (!currentUser) return;
    const target = state.reports.find((r) => r.reference === reference);
    if (!target) return;
    const updatedReport: AlertReport = {
      ...target,
      statusKey: 'encours',
      statusLabel: 'Patrouille en route',
      assignedUnit: unitLabel,
      eta: 'En route',
    };
    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) => (r.reference === reference ? updatedReport : r)),
    }));
    void syncBridgeItem('sos_report', updatedReport);

    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_reports')
        .update({
          status_key: 'encours',
          status_label: 'Patrouille en route',
          assigned_unit: unitLabel.slice(0, 100),
          eta: 'En route',
          updated_at: new Date().toISOString(),
        })
        .eq('id', target.id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_reports');
      await reloadNow();
    }
    await writeAuditLog(`Affectation ${unitLabel} sur ${reference}`);
  };

  const updateReportStatus = async (
    reference: string,
    statusKey: ReportStatusKey,
    customLabel?: string
  ) => {
    if (!currentUser) return;
    const target = state.reports.find((r) => r.reference === reference);
    if (!target) return;
    const labelMap: Record<ReportStatusKey, string> = {
      attente: 'En attente',
      encours: 'Patrouille en route',
      cloturee: 'Clôturée',
    };
    const nextLabel = (customLabel ?? labelMap[statusKey]).slice(0, 80);
    const updatedReport: AlertReport = {
      ...target,
      statusKey,
      statusLabel: nextLabel,
    };
    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) => (r.reference === reference ? updatedReport : r)),
    }));
    void syncBridgeItem('sos_report', updatedReport);

    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_reports')
        .update({
          status_key: statusKey,
          status_label: nextLabel,
          updated_at: new Date().toISOString(),
        })
        .eq('id', target.id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_reports');
      await reloadNow();
    }
    await writeAuditLog(`Statut ${reference} modifié en « ${nextLabel} »`);
  };

  const qualifyAlert = async (
    reference: string,
    statusLabel: string,
    statusKey: ReportStatusKey,
    logMessage: string
  ) => {
    await updateReportStatus(reference, statusKey, statusLabel);
    await writeAuditLog(`${reference} : ${logMessage}`);
    await reloadNow();
  };

  const addAlertObservation = (reference: string, text: string) => {
    const author = currentUser?.displayName || currentUser?.email || 'Opérateur';
    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.reference === reference
          ? {
              ...r,
              observations: [
                { id: makeDocId('obs'), text, timestamp: nowTimeString(), author },
                ...r.observations,
              ],
            }
          : r
      ),
    }));
    void writeAuditLog(`Observation sur ${reference} : ${text}`).then(() => reloadNow());
  };

  const publishOfficialAlert = async (input: PublishOfficialAlertInput) => {
    if (!currentUser) return;
    const id = makeDocId('off');
    const publishedAt = nowDateTimeLabel();

    const richPayload = {
      id,
      category: input.category,
      urgency: input.urgency,
      zone: input.zone.slice(0, 140),
      title: input.title.slice(0, 180),
      subtitle: (input.subtitle ?? '').slice(0, 200),
      message: input.message.slice(0, 1500),
      guidance: (input.guidance ?? '').slice(0, 600),
      contact_phone: (input.contactPhone ?? '112').slice(0, 40),
      image_url: input.imageUrl ?? '',
      push_enabled: input.pushEnabled !== false,
      pinned: Boolean(input.pinned),
      expires_label: (input.expiresLabel ?? '48 heures').slice(0, 60),
      published_at: publishedAt,
      created_by_uid: currentUser.uid,
    };

    const alertItem: OfficialAlert = {
      id,
      category: input.category,
      urgency: input.urgency,
      zone: input.zone,
      title: input.title,
      subtitle: input.subtitle,
      message: input.message,
      guidance: input.guidance,
      contactPhone: input.contactPhone,
      imageUrl: input.imageUrl,
      pushEnabled: input.pushEnabled,
      pinned: input.pinned,
      expiresLabel: input.expiresLabel,
      associatedServices: input.associatedServices?.length ? input.associatedServices : ['PNC'],
      publishedAt,
    };

    if (session?.access_token) {
      const { error } = await supabase.from('pnc_official_alerts').insert(richPayload);
      if (error) {
        const { error: baseErr } = await supabase.from('pnc_official_alerts').insert({
          id,
          category: input.category,
          title: input.title.slice(0, 180),
          message: input.message.slice(0, 1000),
          published_at: publishedAt,
          created_by_uid: currentUser.uid,
        });
        if (baseErr) {
          handleSupabaseError(baseErr, OperationType.CREATE, 'pnc_official_alerts');
        }
        setState((prev) => ({
          ...prev,
          officialAlerts: [alertItem, ...prev.officialAlerts],
        }));
      } else {
        await reloadNow();
      }
    } else {
      setState((prev) => ({
        ...prev,
        officialAlerts: [alertItem, ...prev.officialAlerts],
      }));
    }
    void syncBridgeItem('official_alert', alertItem);

    // Coherent cross-service alert propagation to associated DGM / ANR portals
    const partners = (input.associatedServices ?? []).filter((s) => s !== 'PNC');
    for (const partner of partners) {
      await createInterInstitutionalExchange({
        kind: 'Alerte administrative',
        fromInstitution: 'PNC',
        toInstitution: partner,
        subject: `[ALERTE COORDONNÉE] ${input.title}`,
        content: `${input.message}${input.guidance ? ` | Consignes : ${input.guidance}` : ''} | Zone : ${input.zone}`,
        confidentiality: input.urgency === 'Critique' ? 'Confidentiel' : 'Restreint',
        reliabilityLevel: 'Vérifié',
        provenance: 'PNC COMMAND — Diffusion coordonnée',
        reuseConditions: 'Coordination opérationnelle interservices (PNC–DGM–ANR)',
        expiresAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 10),
      });
    }

    await writeAuditLog(
      `Publication alerte officielle « ${input.title} » (${input.zone}) [${(input.associatedServices ?? ['PNC']).join('+')}]`
    );
  };

  const removeOfficialAlert = async (id: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      officialAlerts: prev.officialAlerts.filter((a) => a.id !== id),
    }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_official_alerts').delete().eq('id', id);
      if (error) handleSupabaseError(error, OperationType.DELETE, 'pnc_official_alerts');
      await reloadNow();
    }
    await writeAuditLog(`Retrait alerte officielle (${id})`);
  };

  const createMissingPerson = async (input: CreateMissingPersonInput) => {
    if (!currentUser) return;
    const id = makeDocId('mp');
    const details = `${input.since} · ${input.commune}`.slice(0, 300);
    const localMissing: MissingPerson = {
      id,
      name: input.name,
      commune: input.commune,
      since: input.since,
      photoUrl: input.photoUrl ?? '',
      ageGender: input.ageGender,
      description: input.description,
      contactPhone: input.contactPhone,
      priority: input.priority ?? 'Urgent',
      found: false,
    };

    if (session?.access_token) {
      const { error } = await supabase.from('pnc_missing_persons').insert({
        id,
        name: input.name.slice(0, 140),
        details,
        photo_url: input.photoUrl ?? '',
        age_gender: (input.ageGender ?? '').slice(0, 80),
        description: (input.description ?? '').slice(0, 800),
        contact_phone: (input.contactPhone ?? '112').slice(0, 40),
        priority: input.priority ?? 'Urgent',
        found: false,
        created_by_uid: currentUser.uid,
      });

      if (error) {
        const { error: baseErr } = await supabase.from('pnc_missing_persons').insert({
          id,
          name: input.name.slice(0, 140),
          details,
          found: false,
          created_by_uid: currentUser.uid,
        });
        if (baseErr) handleSupabaseError(baseErr, OperationType.CREATE, 'pnc_missing_persons');
        setState((prev) => ({
          ...prev,
          missingPersons: [localMissing, ...prev.missingPersons],
        }));
      } else {
        await reloadNow();
      }
    } else {
      setState((prev) => ({
        ...prev,
        missingPersons: [localMissing, ...prev.missingPersons],
      }));
    }
    await writeAuditLog(`Publication avis de disparition : ${input.name}`);
  };

  const markMissingPersonFound = async (id: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      missingPersons: prev.missingPersons.map((m) => (m.id === id ? { ...m, found: true } : m)),
    }));
    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_missing_persons')
        .update({ found: true, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_missing_persons');
      await reloadNow();
    }
    await writeAuditLog(`Avis de disparition clôturé (${id})`);
  };

  const createVehicleRecord = async (input: CreateVehicleInput) => {
    if (!currentUser) return;
    const id = makeDocId('veh');
    const plate = input.plate.toUpperCase().slice(0, 40);
    const localVeh: VehicleRecord = {
      id,
      plate,
      model: input.model,
      photoUrl: input.photoUrl ?? '',
      lastSeen: input.lastSeen ?? '',
      notes: input.notes ?? '',
      status: input.status,
    };
    setState((prev) => ({ ...prev, vehicles: [localVeh, ...prev.vehicles] }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_vehicles').insert({
        id,
        plate,
        model: input.model.slice(0, 120),
        status_label: input.status.slice(0, 80),
        photo_url: input.photoUrl ?? '',
        last_seen: (input.lastSeen ?? '').slice(0, 140),
        notes: (input.notes ?? '').slice(0, 400),
        created_by_uid: currentUser.uid,
      });
      if (error) {
        const { error: baseErr } = await supabase.from('pnc_vehicles').insert({
          id,
          plate,
          model: input.model.slice(0, 120),
          status_label: input.status.slice(0, 80),
          created_by_uid: currentUser.uid,
        });
        if (baseErr) handleSupabaseError(baseErr, OperationType.CREATE, 'pnc_vehicles');
      }
      await reloadNow();
    }
    await writeAuditLog(`Véhicule enregistré : ${plate} (${input.status})`);
  };

  const updateVehicleStatus = async (id: string, status: VehicleRecord['status']) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, status } : v)),
    }));
    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_vehicles')
        .update({ status_label: status })
        .eq('id', id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_vehicles');
      await reloadNow();
    }
    await writeAuditLog(`Statut véhicule ${id} -> ${status}`);
  };

  const createPatrolUnit = async (callsign: string, leader: string, sector: string) => {
    if (!currentUser) return;
    const id = makeDocId('unit');
    const localUnit: PatrolUnit = {
      id,
      callsign: callsign.toUpperCase(),
      leader,
      sector,
      linkedIntervention: '-',
      status: 'dispo',
    };
    setState((prev) => ({ ...prev, patrolUnits: [localUnit, ...prev.patrolUnits] }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_patrol_units').insert({
        id,
        callsign: callsign.toUpperCase().slice(0, 64),
        leader: leader.slice(0, 120),
        sector: sector.slice(0, 100),
        mission_ref: '-',
        status: 'dispo',
        created_by_uid: currentUser.uid,
      });
      if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_patrol_units');
      await reloadNow();
    }
    await writeAuditLog(`Création unité de patrouille ${callsign.toUpperCase()}`);
  };

  const updatePatrolUnitStatus = async (id: string, status: UnitStatus) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      patrolUnits: prev.patrolUnits.map((u) => (u.id === id ? { ...u, status } : u)),
    }));
    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_patrol_units')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_patrol_units');
      await reloadNow();
    }
    await writeAuditLog(`Statut unité ${id} -> ${status}`);
  };

  const createComplaint = async (input: CreateComplaintInput) => {
    if (!currentUser) return;
    const id = makeDocId('cmp');
    const reference = `PL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const localComplaint: Complaint = {
      id,
      reference,
      complainant: input.complainant,
      phone: input.phone ?? '',
      commune: input.commune ?? '',
      category: input.category ?? 'Général',
      reason: input.reason,
      details: input.details ?? '',
      priority: input.priority ?? 'Normale',
      attachmentUrl: input.attachmentUrl ?? '',
      notes: '',
      status: 'instruction',
    };
    setState((prev) => ({ ...prev, complaints: [localComplaint, ...prev.complaints] }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_complaints').insert({
        id,
        reference,
        citizen: input.complainant.slice(0, 140),
        phone: (input.phone ?? '').slice(0, 40),
        commune: (input.commune ?? '').slice(0, 100),
        category: (input.category ?? 'Général').slice(0, 80),
        subject: input.reason.slice(0, 240),
        details: (input.details ?? '').slice(0, 1500),
        priority: input.priority ?? 'Normale',
        attachment_url: input.attachmentUrl ?? '',
        notes: '',
        status: 'instruction',
        created_by_uid: currentUser.uid,
      });
      if (error) {
        const { error: baseErr } = await supabase.from('pnc_complaints').insert({
          id,
          reference,
          citizen: input.complainant.slice(0, 140),
          subject: input.reason.slice(0, 240),
          status: 'instruction',
          created_by_uid: currentUser.uid,
        });
        if (baseErr) handleSupabaseError(baseErr, OperationType.CREATE, 'pnc_complaints');
      }
      await reloadNow();
    }
    await writeAuditLog(`Enregistrement plainte ${reference} (${input.complainant})`);
  };

  const updateComplaintStatus = async (
    id: string,
    status: Complaint['status'],
    notes?: string
  ) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) =>
        c.id === id ? { ...c, status, ...(notes !== undefined ? { notes } : {}) } : c
      ),
    }));
    if (session?.access_token) {
      const payload: Record<string, unknown> = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (notes !== undefined) {
        payload.notes = notes.slice(0, 1200);
      }
      const { error } = await supabase.from('pnc_complaints').update(payload).eq('id', id);
      if (error) {
        const fallbackStatus = status === 'convoquee' ? 'instruction' : status;
        const { error: baseErr } = await supabase
          .from('pnc_complaints')
          .update({ status: fallbackStatus, updated_at: new Date().toISOString() })
          .eq('id', id);
        if (baseErr) handleSupabaseError(baseErr, OperationType.UPDATE, 'pnc_complaints');
      } else {
        await reloadNow();
      }
    }
    await writeAuditLog(`Dossier plainte ${id} mis à jour (${status})`);
  };

  const issueSummons = async (
    citizen: string,
    placeAndDate: string,
    complaintRef?: string,
    notes?: string
  ) => {
    if (!currentUser) return;
    const id = makeDocId('sum');
    const localSummons: Summons = {
      id,
      citizen,
      placeAndDate,
      complaintRef,
      notes,
      status: 'Notifiée',
    };
    setState((prev) => ({ ...prev, summonses: [localSummons, ...prev.summonses] }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_summonses').insert({
        id,
        citizen: citizen.slice(0, 140),
        place_and_date: placeAndDate.slice(0, 160),
        complaint_ref: (complaintRef ?? '').slice(0, 64),
        notes: (notes ?? '').slice(0, 400),
        status: 'Notifiée',
        created_by_uid: currentUser.uid,
      });
      if (error) {
        const { error: baseErr } = await supabase.from('pnc_summonses').insert({
          id,
          citizen: citizen.slice(0, 140),
          place_and_date: placeAndDate.slice(0, 160),
          status: 'Notifiée',
          created_by_uid: currentUser.uid,
        });
        if (baseErr) handleSupabaseError(baseErr, OperationType.CREATE, 'pnc_summonses');
      }
      await reloadNow();
    }
    await writeAuditLog(`Convocation émise pour ${citizen}`);
  };

  const updateSummonsStatus = async (id: string, status: Summons['status']) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      summonses: prev.summonses.map((s) => (s.id === id ? { ...s, status } : s)),
    }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_summonses').update({ status }).eq('id', id);
      if (!error) {
        await reloadNow();
      }
    }
    await writeAuditLog(`Convocation ${id} -> ${status}`);
  };

  const createConversation = async (input: CreateConversationInput): Promise<string> => {
    const convId = makeDocId('conv');
    const msgId = makeDocId('msg');
    const timeLabel = nowTimeString();
    const sender = input.sender ?? 'citizen';
    const senderName =
      sender === 'operator'
        ? currentUser?.displayName || 'Assistant PNC'
        : input.name.trim();

    const newConv: CitizenConversation = {
      id: convId,
      name: input.name.trim(),
      commune: input.commune.trim() || 'Kinshasa',
      phone: input.phone?.trim() || '',
      topic: input.topic.trim() || 'Assistance citoyenne',
      status: 'ouverte',
      unreadCount: sender === 'citizen' ? 1 : 0,
      avatarUrl: '',
      online: true,
      messages: [
        {
          id: msgId,
          sender,
          senderName,
          text: input.initialMessage.trim(),
          time: timeLabel,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      conversations: [newConv, ...prev.conversations],
    }));

    if (currentUser && session?.access_token) {
      const { error: convErr } = await supabase.from('pnc_conversations').insert({
        id: convId,
        name: newConv.name.slice(0, 140),
        commune: newConv.commune.slice(0, 100),
        phone: (newConv.phone ?? '').slice(0, 40),
        topic: (newConv.topic ?? '').slice(0, 180),
        status: 'ouverte',
        unread_count: newConv.unreadCount ?? 0,
        online: true,
        created_by_uid: currentUser.uid,
      });
      if (!convErr) {
        await supabase.from('pnc_chat_messages').insert({
          id: msgId,
          conversation_id: convId,
          sender,
          sender_name: senderName.slice(0, 120),
          text: input.initialMessage.trim().slice(0, 1500),
          attachment_url: '',
          time_label: timeLabel,
          created_by_uid: currentUser.uid,
        });
      }
    }
    if (currentUser) {
      await writeAuditLog(`Ouverture discussion citoyenne : ${newConv.name}`);
    }
    return convId;
  };

  const sendChatReply = async (
    conversationId: string,
    text: string,
    attachmentUrl?: string,
    sender: 'operator' | 'citizen' = 'operator'
  ) => {
    const msgId = makeDocId('msg');
    const timeLabel = nowTimeString();
    const senderName =
      sender === 'operator'
        ? currentUser?.displayName || currentUser?.email || 'Assistant PNC'
        : state.conversations.find((c) => c.id === conversationId)?.name || 'Citoyen';

    const newMsg: ChatMessage = {
      id: msgId,
      sender,
      senderName,
      text: text.trim(),
      attachmentUrl,
      time: timeLabel,
    };

    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((conv) =>
        conv.id === conversationId
          ? {
              ...conv,
              status: sender === 'operator' && conv.status === 'ouverte' ? 'en_cours' : conv.status,
              unreadCount: sender === 'operator' ? 0 : (conv.unreadCount ?? 0) + 1,
              messages: [...conv.messages, newMsg],
            }
          : conv
      ),
    }));

    if (currentUser && session?.access_token) {
      const { error } = await supabase.from('pnc_chat_messages').insert({
        id: msgId,
        conversation_id: conversationId,
        sender,
        sender_name: senderName.slice(0, 120),
        text: text.trim().slice(0, 1500),
        attachment_url: attachmentUrl ?? '',
        time_label: timeLabel,
        created_by_uid: currentUser.uid,
      });
      if (!error) {
        await supabase
          .from('pnc_conversations')
          .update({
            status: sender === 'operator' ? 'en_cours' : 'ouverte',
            unread_count: sender === 'operator' ? 0 : 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', conversationId);
      }
    }
  };

  const updateConversationStatus = async (
    conversationId: string,
    status: NonNullable<CitizenConversation['status']>
  ) => {
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId ? { ...c, status, unreadCount: 0 } : c
      ),
    }));
    if (currentUser && session?.access_token) {
      await supabase
        .from('pnc_conversations')
        .update({ status, unread_count: 0, updated_at: new Date().toISOString() })
        .eq('id', conversationId);
    }
    if (currentUser) {
      await writeAuditLog(`Discussion citoyenne ${conversationId} -> ${status}`);
    }
  };

  const createCitizenReview = async (input: {
    citizen: string;
    commune?: string;
    rating: number;
    comment: string;
  }) => {
    const id = makeDocId('rev');
    const review: CitizenReview = {
      id,
      citizen: input.citizen.trim(),
      commune: input.commune?.trim() || '',
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      comment: input.comment.trim(),
      response: '',
    };
    setState((prev) => ({ ...prev, reviews: [review, ...prev.reviews] }));
    if (currentUser && session?.access_token) {
      await supabase.from('pnc_citizen_reviews').insert({
        id,
        citizen: review.citizen.slice(0, 140),
        commune: (review.commune ?? '').slice(0, 100),
        rating: review.rating,
        comment: review.comment.slice(0, 800),
        response: '',
        created_by_uid: currentUser.uid,
      });
    }
  };

  const replyToCitizenReview = async (id: string, response: string) => {
    setState((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) => (r.id === id ? { ...r, response } : r)),
    }));
    if (currentUser && session?.access_token) {
      await supabase
        .from('pnc_citizen_reviews')
        .update({ response: response.slice(0, 600) })
        .eq('id', id);
    }
    if (currentUser) {
      await writeAuditLog(`Réponse publiée sur avis citoyen (${id})`);
    }
  };

  const createFine = async (input: CreateFineInput) => {
    if (!currentUser) return;
    const id = makeDocId('fine');
    const reference = `AM-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const localFine: FineRecord = {
      id,
      reference,
      plate: input.plate.toUpperCase(),
      offense: input.offense,
      amountFc: Math.max(0, Math.floor(input.amountFc)),
      paid: false,
      statusLabel: 'En attente',
    };
    setState((prev) => ({ ...prev, fines: [localFine, ...prev.fines] }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_fines').insert({
        id,
        reference,
        plate: input.plate.toUpperCase().slice(0, 40),
        offense: input.offense.slice(0, 200),
        amount_fc: Math.max(0, Math.floor(input.amountFc)),
        paid: false,
        status_label: 'En attente',
        created_by_uid: currentUser.uid,
      });
      if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_fines');
      await reloadNow();
    }
    await writeAuditLog(`Contravention ${reference} enregistrée (${input.plate.toUpperCase()})`);
  };

  const markFinePaid = async (id: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      fines: prev.fines.map((f) => (f.id === id ? { ...f, paid: true, statusLabel: 'Payée' } : f)),
    }));
    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_fines')
        .update({
          paid: true,
          status_label: 'Payée',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_fines');
      await reloadNow();
    }
    await writeAuditLog(`Contravention ${id} marquée payée`);
  };

  const createMission = async (alertRef: string, team: string, sector: string) => {
    if (!currentUser) return;
    const id = makeDocId('mis');
    const ref = `INT-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const localMission: Mission = {
      id,
      reference: ref,
      team,
      sector: sector || 'Kinshasa',
      stepIndex: 3,
      stepLabel: 'Affectée',
      alertRef,
    };
    setState((prev) => ({
      ...prev,
      missions: [localMission, ...prev.missions],
      selectedMissionId: id,
    }));
    if (session?.access_token) {
      const { error } = await supabase.from('pnc_missions').insert({
        id,
        reference: ref,
        team: team.slice(0, 120),
        sector: (sector || 'Kinshasa').slice(0, 120),
        step_index: 3,
        step_label: 'Affectée',
        alert_ref: alertRef.slice(0, 64),
        created_by_uid: currentUser.uid,
      });
      if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_missions');
      await reloadNow();
    }
    await writeAuditLog(`Mission ${ref} créée (${team})`);
  };

  const selectMission = (id: string) => {
    setState((prev) => ({ ...prev, selectedMissionId: id }));
  };

  const advanceMissionStep = async (id: string, stepIndex: number) => {
    if (!currentUser) return;
    const stepLabels: Record<number, string> = {
      1: 'Nouvelle',
      2: 'Vérifiée',
      3: 'Affectée',
      4: 'Acceptée',
      5: 'Départ vers le lieu',
      6: 'Intervention en cours',
      7: 'Rapport déposé',
      8: 'Clôturée',
    };
    const label = (stepLabels[stepIndex] ?? LIFECYCLE_STEPS[stepIndex - 1] ?? 'En cours').slice(0, 80);
    setState((prev) => ({
      ...prev,
      missions: prev.missions.map((m) =>
        m.id === id ? { ...m, stepIndex, stepLabel: label } : m
      ),
    }));
    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_missions')
        .update({
          step_index: stepIndex,
          step_label: label,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_missions');
      await reloadNow();
    }
    await writeAuditLog(`Mission ${id} -> étape ${stepIndex} (${label})`);
  };

  const updateOperatorAccess = async (
    uid: string,
    updates: Partial<Pick<AgentAccount, 'role' | 'provinceCode' | 'communeName' | 'active'>>
  ) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      agents: prev.agents.map((a) => (a.id === uid ? { ...a, ...updates } : a)),
    }));
    if (session?.access_token) {
      const { error } = await supabase
        .from('pnc_operators')
        .update({
          ...(updates.role ? { role: updates.role } : {}),
          ...(updates.provinceCode ? { province_code: updates.provinceCode.slice(0, 16) } : {}),
          ...(updates.communeName !== undefined
            ? { commune_name: updates.communeName.slice(0, 100) }
            : {}),
          ...(updates.active !== undefined ? { active: updates.active } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('uid', uid);
      if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_operators');
      await reloadNow();
    }
    await writeAuditLog(`Habilitation utilisateur mise à jour (${uid})`);
  };

  const toggleSecuritySetting = (key: keyof SecuritySettings) => {
    setState((prev) => ({
      ...prev,
      securitySettings: { ...prev.securitySettings, [key]: !prev.securitySettings[key] },
    }));
  };

  const updateOwnProfile = async (updates: {
    displayName: string;
    provinceCode?: string;
    communeName?: string;
  }) => {
    if (!currentUser) return;
    const cleanName = updates.displayName.trim().slice(0, 120);
    if (session?.access_token) {
      const { error: authUpdErr } = await supabase.auth.updateUser({
        data: { full_name: cleanName },
      });
      if (authUpdErr) {
        throw new Error('Impossible de mettre à jour le nom du compte.');
      }

      await supabase
        .from('pnc_operators')
        .update({
          display_name: cleanName,
          ...(updates.provinceCode ? { province_code: updates.provinceCode.slice(0, 16) } : {}),
          ...(updates.communeName !== undefined
            ? { commune_name: updates.communeName.slice(0, 100) }
            : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('uid', currentUser.uid);
      await reloadNow();
    } else if (sicsSession) {
      setSicsSession((prev) =>
        prev
          ? {
              ...prev,
              account: {
                ...prev.account,
                displayName: cleanName,
                ...(updates.provinceCode ? { provinceCode: updates.provinceCode } : {}),
                ...(updates.communeName !== undefined ? { communeName: updates.communeName } : {}),
              },
            }
          : prev
      );
    }

    await writeAuditLog(`Mise à jour du profil opérateur (${cleanName})`);
  };

  const updateOwnPassword = async (newPassword: string) => {
    if (!currentUser) return;
    if (newPassword.length < 8) {
      throw new Error('Le nouveau mot de passe doit contenir au moins 8 caractères.');
    }
    if (!session?.access_token) {
      throw new Error("La réinitialisation du mot de passe d'un compte institutionnel s'effectue via SICS ADMIN.");
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error('Impossible de modifier le mot de passe pour le moment.');
    }
    await writeAuditLog('Mot de passe du compte opérateur modifié');
  };

  const updateAppPreferences = async (updates: Partial<AppPreferences>) => {
    const nextPrefs: AppPreferences = { ...state.appPreferences, ...updates };
    setState((prev) => ({ ...prev, appPreferences: nextPrefs }));
    if (currentUser && session?.access_token) {
      await supabase.from('pnc_app_preferences').upsert({
        uid: currentUser.uid,
        language: nextPrefs.language,
        timezone: nextPrefs.timezone,
        default_province: nextPrefs.defaultProvince,
        auto_archive_days: nextPrefs.autoArchiveDays,
        mobile_preview_size: nextPrefs.mobilePreviewSize,
        push_by_default: nextPrefs.pushByDefault,
        sound_alerts: nextPrefs.soundAlerts,
        confirm_before_close: nextPrefs.confirmBeforeClose,
        updated_at: new Date().toISOString(),
      });
    }
    if (currentUser) {
      await writeAuditLog("Mise à jour des paramètres généraux de l'application");
    }
  };

  const addServiceIntegration = async (input: CreateServiceIntegrationInput) => {
    const id = makeDocId('srv');
    const created: ServiceIntegration = {
      id,
      name: input.name.trim(),
      category: input.category,
      organization: input.organization.trim(),
      description: input.description.trim(),
      endpointHint: input.endpointHint?.trim() || 'Liaison partenaire sécurisée',
      status: 'actif',
      canPublishAlerts: input.canPublishAlerts,
      canReceiveSos: input.canReceiveSos,
      eventsCount: 0,
    };
    setState((prev) => ({
      ...prev,
      serviceIntegrations: [created, ...prev.serviceIntegrations],
    }));

    if (currentUser && session?.access_token) {
      await supabase.from('pnc_service_integrations').insert({
        id,
        name: created.name.slice(0, 140),
        category: created.category,
        organization: created.organization.slice(0, 140),
        description: created.description.slice(0, 400),
        endpoint_hint: created.endpointHint.slice(0, 120),
        status: 'actif',
        can_publish_alerts: created.canPublishAlerts,
        can_receive_sos: created.canReceiveSos,
        events_count: 0,
        created_by_uid: currentUser.uid,
      });
    }
    if (currentUser) {
      await writeAuditLog(`Ajout service partenaire : ${created.name}`);
    }
  };

  const updateServiceIntegration = async (
    id: string,
    updates: Partial<
      Pick<ServiceIntegration, 'status' | 'canPublishAlerts' | 'canReceiveSos' | 'description'>
    >
  ) => {
    const existing = state.serviceIntegrations.find((s) => s.id === id);
    if (!existing) return;
    const updated = { ...existing, ...updates };
    setState((prev) => ({
      ...prev,
      serviceIntegrations: prev.serviceIntegrations.map((s) => (s.id === id ? updated : s)),
    }));
    if (currentUser && session?.access_token) {
      await supabase.from('pnc_service_integrations').upsert({
        id: updated.id,
        name: updated.name.slice(0, 140),
        category: updated.category,
        organization: updated.organization.slice(0, 140),
        description: updated.description.slice(0, 400),
        endpoint_hint: updated.endpointHint.slice(0, 120),
        status: updated.status,
        can_publish_alerts: updated.canPublishAlerts,
        can_receive_sos: updated.canReceiveSos,
        events_count: updated.eventsCount,
        created_by_uid: currentUser.uid,
        updated_at: new Date().toISOString(),
      });
    }
    if (currentUser) {
      await writeAuditLog(`Service partenaire « ${updated.name} » mis à jour (${updated.status})`);
    }
  };

  const removeServiceIntegration = async (id: string) => {
    setState((prev) => ({
      ...prev,
      serviceIntegrations: prev.serviceIntegrations.filter((s) => s.id !== id),
    }));
    if (currentUser && session?.access_token) {
      await supabase.from('pnc_service_integrations').delete().eq('id', id);
    }
    if (currentUser) {
      await writeAuditLog(`Suppression service partenaire (${id})`);
    }
  };

  const isAdminUser = useMemo(() => {
    if (portalMode === 'super_admin') return true;
    const myProfile = state.agents.find((a) => a.id === currentUser?.uid);
    return myProfile?.role === 'superviseur_national';
  }, [state.agents, currentUser?.uid, portalMode]);

  const ingestGeoBatch = async (
    batch: ImportBatchSummary,
    incomingFacilities: GeoFacility[],
    incomingDuplicates: DuplicateCandidate[]
  ) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      importBatches: [batch, ...prev.importBatches],
      geoFacilities: [...incomingFacilities, ...prev.geoFacilities],
      duplicateCandidates: [...incomingDuplicates, ...prev.duplicateCandidates],
    }));

    if (session?.access_token) {
      const safeBatchId = batch.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
      const { error: batchErr } = await supabase.from('pnc_import_batches').insert({
        id: safeBatchId,
        source_code: batch.sourceCode.slice(0, 64),
        file_name: batch.fileName.slice(0, 200),
        file_format: batch.fileFormat,
        records_read: Math.max(0, Math.floor(batch.recordsRead)),
        records_inserted: Math.max(0, Math.floor(batch.recordsInserted)),
        records_rejected: Math.max(0, Math.floor(batch.recordsRejected)),
        records_duplicate: Math.max(0, Math.floor(batch.recordsDuplicate)),
        created_by_uid: currentUser.uid,
      });
      if (batchErr) handleSupabaseError(batchErr, OperationType.CREATE, 'pnc_import_batches');

      const rows = incomingFacilities.slice(0, 50).map((f) => {
        const safeId = f.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
        const safeStatus: VerificationStatus = isAdminUser ? f.verificationStatus : 'a_verifier';
        const safeOfficial = isAdminUser ? f.isOfficialPnc : false;
        return {
          id: safeId,
          external_source_id: f.externalSourceId.slice(0, 128),
          name: f.name.slice(0, 200),
          category: f.category,
          sub_type: f.subType.slice(0, 100),
          province_code: f.provinceCode.slice(0, 16),
          province_name: f.provinceName.slice(0, 100),
          city_or_territory: f.cityOrTerritory.slice(0, 120),
          commune_or_sector: f.communeOrSector.slice(0, 120),
          quarter_or_village: f.quarterOrVillage.slice(0, 120),
          address: f.address.slice(0, 240),
          latitude: f.latitude,
          longitude: f.longitude,
          source_code: f.sourceCode.slice(0, 64),
          import_batch_id: safeBatchId,
          origin_type: f.originType,
          is_official_pnc:
            f.originType === 'communautaire_osm' && safeStatus === 'a_verifier'
              ? false
              : safeOfficial,
          verification_status: safeStatus,
          phone_number: f.phoneNumber.slice(0, 64),
          created_by_uid: currentUser.uid,
          verified_by_uid: safeOfficial ? currentUser.uid : '',
        };
      });

      if (rows.length > 0) {
        const { error: facErr } = await supabase.from('pnc_facilities').upsert(rows);
        if (facErr) handleSupabaseError(facErr, OperationType.WRITE, 'pnc_facilities');
      }
      await reloadNow();
    }

    await writeAuditLog(`Import géographique ${batch.fileName} (${incomingFacilities.length} entités)`);
  };

  const validateGeoFacility = async (
    facilityId: string,
    nextStatus: VerificationStatus,
    isOfficialPnc: boolean,
    reason: string,
    updates?: Partial<
      Pick<
        GeoFacility,
        | 'name'
        | 'address'
        | 'communeOrSector'
        | 'quarterOrVillage'
        | 'cityOrTerritory'
        | 'latitude'
        | 'longitude'
        | 'phoneNumber'
      >
    >
  ) => {
    if (!currentUser) return;
    const target = state.geoFacilities.find((f) => f.id === facilityId);
    if (!target) return;

    const enforcedOfficial =
      target.originType === 'communautaire_osm' && nextStatus === 'a_verifier'
        ? false
        : nextStatus === 'desactive'
        ? false
        : isOfficialPnc;

    setState((prev) => ({
      ...prev,
      geoFacilities: prev.geoFacilities.map((f) =>
        f.id === facilityId
          ? {
              ...f,
              ...(updates ?? {}),
              verificationStatus: nextStatus,
              isOfficialPnc: enforcedOfficial,
            }
          : f
      ),
    }));

    if (session?.access_token) {
      const safeId = facilityId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
      const logId = makeDocId('vlog');

      const { error: updErr } = await supabase
        .from('pnc_facilities')
        .update({
          ...(updates?.name ? { name: updates.name.slice(0, 200) } : {}),
          ...(updates?.address ? { address: updates.address.slice(0, 240) } : {}),
          ...(updates?.communeOrSector !== undefined
            ? { commune_or_sector: updates.communeOrSector.slice(0, 120) }
            : {}),
          ...(updates?.quarterOrVillage !== undefined
            ? { quarter_or_village: updates.quarterOrVillage.slice(0, 120) }
            : {}),
          ...(updates?.cityOrTerritory !== undefined
            ? { city_or_territory: updates.cityOrTerritory.slice(0, 120) }
            : {}),
          ...(updates?.latitude !== undefined ? { latitude: updates.latitude } : {}),
          ...(updates?.longitude !== undefined ? { longitude: updates.longitude } : {}),
          ...(updates?.phoneNumber !== undefined
            ? { phone_number: updates.phoneNumber.slice(0, 64) }
            : {}),
          verification_status: nextStatus,
          is_official_pnc: enforcedOfficial,
          verified_by_uid: currentUser.uid,
          updated_at: new Date().toISOString(),
        })
        .eq('id', safeId);

      if (updErr) handleSupabaseError(updErr, OperationType.UPDATE, 'pnc_facilities');

      const { error: logErr } = await supabase.from('pnc_facility_validation_logs').insert({
        id: logId,
        facility_id: safeId,
        previous_status: target.verificationStatus,
        new_status: nextStatus,
        reason: (reason || `Statut modifié en ${nextStatus}`).slice(0, 300),
        created_by_uid: currentUser.uid,
      });
      if (logErr) handleSupabaseError(logErr, OperationType.CREATE, 'pnc_facility_validation_logs');
      await reloadNow();
    }

    await writeAuditLog(`Validation infrastructure « ${target.name} » -> ${nextStatus}`);
  };

  const resolveDuplicateCandidate = async (
    duplicateId: string,
    action: 'merge' | 'distinct',
    keepFacilityId?: string
  ) => {
    const dup = state.duplicateCandidates.find((d) => d.id === duplicateId);
    if (!dup) return;

    if (action === 'merge') {
      const dropId = keepFacilityId === dup.facilityBId ? dup.facilityAId : dup.facilityBId;
      await validateGeoFacility(dropId, 'desactive', false, `Fusion doublon (${duplicateId})`);
    }
    setState((prev) => ({
      ...prev,
      duplicateCandidates: prev.duplicateCandidates.map((d) =>
        d.id === duplicateId
          ? { ...d, resolutionStatus: action === 'merge' ? 'merged' : 'distinct' }
          : d
      ),
    }));
  };

  const refreshCommandGateway = async () => {
    if (!activeAccessToken) return;
    try {
      const headers = { Authorization: `Bearer ${activeAccessToken}` };
      const [statusRes, eventsRes, citizensRes] = await Promise.all([
        fetch('/api/command/status', { headers }),
        fetch('/api/command/events', { headers }),
        fetch('/api/command/citizens', { headers }),
      ]);
      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as CommandGatewayStatus;
        setCommandGatewayStatus(statusData);
      }
      if (eventsRes.ok) {
        const eventsData = (await eventsRes.json()) as { events?: MobileWebhookEvent[] };
        if (Array.isArray(eventsData.events)) {
          setMobileWebhookEvents(eventsData.events);
        }
      }
      if (citizensRes.ok) {
        const citizensData = (await citizensRes.json()) as { citizens?: MobileCitizenRecord[] };
        if (Array.isArray(citizensData.citizens)) {
          setMobileCitizens(citizensData.citizens);
        }
      }
    } catch {
      // Ignore transient network errors during gateway polling
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !activeAccessToken) return;
    void refreshCommandGateway();
    const timer = window.setInterval(() => {
      void refreshCommandGateway();
    }, 10_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, activeAccessToken]);

  const ingestMobileEventToDb = async (eventId: string) => {
    if (!currentUser || !activeAccessToken) return;
    const ev = mobileWebhookEvents.find((item) => item.id === eventId);
    if (!ev) return;

    await createReport({
      typeLabel: ev.typeLabel,
      isSos: ev.isSos,
      provinceCode: ev.provinceCode,
      commune: ev.commune,
      location: ev.location,
      priority: ev.priority,
      reporter: ev.reporter,
      gps: ev.gps,
      nearestStation: commissariats[0]?.name || 'Commissariat Central Kinshasa',
      description: ev.description,
    });

    try {
      await fetch(`/api/command/events/${encodeURIComponent(eventId)}/ack`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeAccessToken}` },
      });
      await refreshCommandGateway();
    } catch {
      // Ignore ack failure if report was saved
    }
  };

  const activeClearance = useMemo<OperatorClearance>(() => {
    const myProfile = state.agents.find((a) => a.id === currentUser?.uid);
    if (isAdminUser || myProfile?.role === 'superviseur_national') {
      return {
        id: myProfile?.id ?? 'national',
        label: 'Superviseur National PNC (26 provinces)',
        role: 'superviseur_national',
        provinceCode: 'ALL',
        communeName: 'ALL',
        canValidateFacilities: true,
      };
    }
    const role: OperatorRole = myProfile?.role ?? 'operateur_communal';
    const provCode = myProfile?.provinceCode || 'CD10';
    const provName = DRC_26_PROVINCES.find((p) => p.pcode === provCode)?.name ?? provCode;
    return {
      id: currentUser?.uid ?? 'operator',
      label:
        role === 'commandement_provincial'
          ? `Commandement Provincial — ${provName} (${provCode})`
          : `Opérateur — ${myProfile?.communeName || provName}`,
      role,
      provinceCode: provCode,
      communeName: role === 'commandement_provincial' ? 'ALL' : myProfile?.communeName || 'ALL',
      canValidateFacilities: role === 'commandement_provincial',
    };
  }, [state.agents, currentUser, isAdminUser]);

  const commissariats = useMemo<Commissariat[]>(() => {
    return state.geoFacilities
      .filter((f) => f.category === 'commissariat_police' && f.verificationStatus === 'verifie')
      .map((f) => ({
        id: f.id,
        name: f.name,
        address: f.address,
        sector: f.communeOrSector || f.cityOrTerritory || f.provinceName,
        online: true,
      }));
  }, [state.geoFacilities]);

  const activities = useMemo<OperatorActivity[]>(() => {
    return state.auditLogs.slice(0, 6).map((log) => ({
      id: log.id,
      text: `${log.operator} — ${log.action}`,
      timeLabel: log.timestamp,
      tone: 'primary' as const,
    }));
  }, [state.auditLogs]);

  const collectedBaseFc = useMemo<number>(() => {
    return state.fines.filter((f) => f.paid).reduce((sum, f) => sum + f.amountFc, 0);
  }, [state.fines]);

  const setSnicsInstitution = (inst: SnicsInstitution) => {
    setState((prev) => ({ ...prev, snicsInstitution: inst }));
  };

  const setSnicsAccessLevel = (level: SnicsAccessLevel) => {
    setState((prev) => ({ ...prev, snicsAccessLevel: level }));
  };

  const recordSnicsAudit = async (
    action: string,
    targetRef: string,
    justification: string,
    outcome: SnicsSensitiveAuditEntry['outcome'] = 'Autorisé'
  ) => {
    const entry: SnicsSensitiveAuditEntry = {
      id: makeDocId('saud'),
      timestamp: nowDateTimeLabel(),
      operator: currentUser?.displayName || currentUser?.email || 'Opérateur SNICS',
      institution: state.snicsInstitution,
      accessLevel: state.snicsAccessLevel,
      action,
      targetRef,
      justification: justification || 'Consultation dans le cadre des missions habilitées',
      outcome,
    };
    setState((prev) => ({
      ...prev,
      snicsAccessAudits: [entry, ...prev.snicsAccessAudits],
    }));
    if (currentUser && session?.access_token) {
      await supabase.from('snics_access_audits').insert({
        id: entry.id,
        timestamp_label: entry.timestamp,
        operator_name: entry.operator.slice(0, 140),
        institution: entry.institution,
        access_level: entry.accessLevel,
        action: entry.action.slice(0, 200),
        target_ref: entry.targetRef.slice(0, 120),
        justification: entry.justification.slice(0, 400),
        outcome: entry.outcome,
        created_by_uid: currentUser.uid,
      });
    }
    void syncBridgeItem('audit', entry);
  };

  const createCriminalDossier = async (input: {
    lastName: string;
    postName: string;
    firstName: string;
    birthDate: string;
    birthPlace: string;
    nationality: string;
    photoUrl?: string;
    aliases: string[];
    identityDocuments: string[];
    procedureReferences: string[];
    judicialStatus: JudicialStatus;
    responsibleInstitution: SnicsInstitution;
    initialSummary: string;
    authority: string;
  }) => {
    if (state.snicsAccessLevel === 5) return;
    const id = makeDocId('dos');
    const today = new Date().toISOString().slice(0, 10);
    const nationalFileNumber = `SNICS-RDC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    const initialHistory: DossierHistoryEntry = {
      id: makeDocId('hist'),
      kind: input.judicialStatus === 'condamne' ? 'Condamnation confirmée' : 'Procédure ouverte',
      date: today,
      reference: input.procedureReferences[0] || nationalFileNumber,
      summary: input.initialSummary || 'Ouverture de fiche individuelle SNICS',
      authority: input.authority || input.responsibleInstitution,
    };
    const dossier: CriminalDossier = {
      id,
      nationalFileNumber,
      lastName: input.lastName.trim(),
      postName: input.postName.trim(),
      firstName: input.firstName.trim(),
      birthDate: input.birthDate.trim(),
      birthPlace: input.birthPlace.trim(),
      nationality: input.nationality.trim() || 'Congolaise (RDC)',
      photoUrl: input.photoUrl ?? '',
      aliases: input.aliases.filter(Boolean),
      identityDocuments: input.identityDocuments.filter(Boolean),
      procedureReferences: input.procedureReferences.filter(Boolean),
      judicialStatus: input.judicialStatus,
      responsibleInstitution: input.responsibleInstitution,
      createdAt: today,
      updatedAt: today,
      history: [initialHistory],
      evidences: [],
    };
    setState((prev) => ({
      ...prev,
      snicsDossiers: [dossier, ...prev.snicsDossiers],
    }));
    if (currentUser) {
      await supabase.from('snics_criminal_dossiers').insert({
        id: dossier.id,
        national_file_number: dossier.nationalFileNumber,
        last_name: dossier.lastName.slice(0, 120),
        post_name: dossier.postName.slice(0, 120),
        first_name: dossier.firstName.slice(0, 120),
        birth_date: dossier.birthDate.slice(0, 40),
        birth_place: dossier.birthPlace.slice(0, 140),
        nationality: dossier.nationality.slice(0, 80),
        photo_url: dossier.photoUrl,
        aliases_json: dossier.aliases,
        identity_docs_json: dossier.identityDocuments,
        procedure_refs_json: dossier.procedureReferences,
        judicial_status: dossier.judicialStatus,
        responsible_institution: dossier.responsibleInstitution,
        history_json: dossier.history,
        evidences_json: dossier.evidences,
        created_by_uid: currentUser.uid,
      });
    }
    await recordSnicsAudit(
      'Création fiche individuelle nationale',
      dossier.nationalFileNumber,
      `Création sous statut « ${dossier.judicialStatus} » (${dossier.responsibleInstitution})`
    );
  };

  const updateDossierJudicialStatus = async (
    dossierId: string,
    nextStatus: JudicialStatus,
    reference: string,
    summary: string,
    authority: string
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const target = state.snicsDossiers.find((d) => d.id === dossierId);
    if (!target) return;
    const kindMap: Record<JudicialStatus, DossierHistoryEntry['kind']> = {
      denonce: 'Plainte',
      suspect: 'Procédure ouverte',
      instruction: 'Décision judiciaire',
      condamne: 'Condamnation confirmée',
      acquitte: 'Acquittement',
      classe_sans_suite: 'Classement sans suite',
      rehabilite: 'Réhabilitation / Rectification',
    };
    const today = new Date().toISOString().slice(0, 10);
    const newEntry: DossierHistoryEntry = {
      id: makeDocId('hist'),
      kind: kindMap[nextStatus],
      date: today,
      reference: reference || target.nationalFileNumber,
      summary: summary || `Statut judiciaire actualisé vers ${nextStatus}`,
      authority: authority || state.snicsInstitution,
    };
    const nextHistory = [newEntry, ...target.history];
    setState((prev) => ({
      ...prev,
      snicsDossiers: prev.snicsDossiers.map((d) =>
        d.id === dossierId
          ? { ...d, judicialStatus: nextStatus, updatedAt: today, history: nextHistory }
          : d
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_criminal_dossiers')
        .update({
          judicial_status: nextStatus,
          history_json: nextHistory,
          updated_at: new Date().toISOString(),
        })
        .eq('id', dossierId);
    }
    await recordSnicsAudit(
      `Changement statut judiciaire -> ${nextStatus}`,
      target.nationalFileNumber,
      summary || 'Décision procédurale enregistrée'
    );
  };

  const addDossierHistoryEntry = async (
    dossierId: string,
    entry: Omit<DossierHistoryEntry, 'id'>
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const target = state.snicsDossiers.find((d) => d.id === dossierId);
    if (!target) return;
    const nextEntry: DossierHistoryEntry = { ...entry, id: makeDocId('hist') };
    const nextHistory = [nextEntry, ...target.history];
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      snicsDossiers: prev.snicsDossiers.map((d) =>
        d.id === dossierId ? { ...d, updatedAt: today, history: nextHistory } : d
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_criminal_dossiers')
        .update({ history_json: nextHistory, updated_at: new Date().toISOString() })
        .eq('id', dossierId);
    }
    await recordSnicsAudit(
      `Ajout historique (${entry.kind})`,
      target.nationalFileNumber,
      entry.summary
    );
  };

  const addDossierEvidence = async (
    dossierId: string,
    evidence: Omit<DossierEvidenceItem, 'id' | 'addedAt'>
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const target = state.snicsDossiers.find((d) => d.id === dossierId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextItem: DossierEvidenceItem = {
      ...evidence,
      id: makeDocId('ev'),
      addedAt: nowDateTimeLabel(),
    };
    const nextEvidences = [nextItem, ...target.evidences];
    setState((prev) => ({
      ...prev,
      snicsDossiers: prev.snicsDossiers.map((d) =>
        d.id === dossierId ? { ...d, updatedAt: today, evidences: nextEvidences } : d
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_criminal_dossiers')
        .update({ evidences_json: nextEvidences, updated_at: new Date().toISOString() })
        .eq('id', dossierId);
    }
    await recordSnicsAudit(
      `Ajout pièce/scellé (${evidence.sealNumber})`,
      target.nationalFileNumber,
      evidence.title
    );
  };

  const createSnicsInvestigation = async (input: {
    title: string;
    opjName: string;
    assignedInvestigators: string[];
    leadInstitution: SnicsInstitution;
    partnerInstitutions: SnicsInstitution[];
    judicialDeadline: string;
    initialEvidence?: Omit<DossierEvidenceItem, 'id' | 'addedAt'>;
  }) => {
    if (state.snicsAccessLevel === 5) return;
    const id = makeDocId('enq');
    const dossierNumber = `ENQ-SNICS-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const today = new Date().toISOString().slice(0, 10);
    const initialTimeline: InvestigationTimelineEvent = {
      id: makeDocId('tl'),
      kind: 'Ouverture',
      date: today,
      summary: `Ouverture de l'enquête sous la direction de ${input.opjName}`,
      author: currentUser?.displayName || input.opjName,
      institution: input.leadInstitution,
    };
    const initialEvidences: DossierEvidenceItem[] = input.initialEvidence
      ? [
          {
            ...input.initialEvidence,
            id: makeDocId('ev'),
            addedAt: nowDateTimeLabel(),
          },
        ]
      : [];
    const inv: SnicsInvestigation = {
      id,
      dossierNumber,
      title: input.title.trim(),
      opjName: input.opjName.trim(),
      assignedInvestigators: input.assignedInvestigators.filter(Boolean),
      leadInstitution: input.leadInstitution,
      partnerInstitutions: input.partnerInstitutions,
      status: 'Ouverte',
      openedAt: today,
      judicialDeadline: input.judicialDeadline,
      timeline: [initialTimeline],
      partnerRequests: [],
      evidences: initialEvidences,
    };
    setState((prev) => ({
      ...prev,
      snicsInvestigations: [inv, ...prev.snicsInvestigations],
    }));
    void syncBridgeItem('investigation', inv);
    if (currentUser && session?.access_token) {
      await supabase.from('snics_investigations').insert({
        id: inv.id,
        dossier_number: inv.dossierNumber,
        title: inv.title.slice(0, 200),
        opj_name: inv.opjName.slice(0, 140),
        assigned_investigators_json: inv.assignedInvestigators,
        lead_institution: inv.leadInstitution,
        partner_institutions_json: inv.partnerInstitutions,
        status: inv.status,
        opened_at: inv.openedAt,
        judicial_deadline: inv.judicialDeadline,
        timeline_json: inv.timeline,
        partner_requests_json: inv.partnerRequests,
        created_by_uid: currentUser.uid,
      });
    }
    await recordSnicsAudit('Ouverture enquête nationale', inv.dossierNumber, inv.title);
  };

  const addInvestigationEvidence = async (
    investigationId: string,
    evidence: Omit<DossierEvidenceItem, 'id' | 'addedAt'>
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const inv = state.snicsInvestigations.find((i) => i.id === investigationId);
    if (!inv) return;
    const item: DossierEvidenceItem = {
      ...evidence,
      id: makeDocId('ev'),
      addedAt: nowDateTimeLabel(),
    };
    const nextEvidences = [item, ...(inv.evidences ?? [])];
    const nextTimeline: InvestigationTimelineEvent[] = [
      ...inv.timeline,
      {
        id: makeDocId('tl'),
        kind: 'Pièce versée',
        date: new Date().toISOString().slice(0, 10),
        summary: `Preuve ajoutée : ${item.title} (${item.type} · Scellé ${item.sealNumber})`,
        author: currentUser?.displayName || item.addedByInstitution,
        institution: state.snicsInstitution,
      },
    ];
    const updated: SnicsInvestigation = {
      ...inv,
      evidences: nextEvidences,
      timeline: nextTimeline,
    };
    setState((prev) => ({
      ...prev,
      snicsInvestigations: prev.snicsInvestigations.map((i) =>
        i.id === investigationId ? updated : i
      ),
    }));
    void syncBridgeItem('investigation', updated);
    if (currentUser && session?.access_token) {
      await supabase
        .from('snics_investigations')
        .update({ timeline_json: nextTimeline, updated_at: new Date().toISOString() })
        .eq('id', investigationId);
    }
    await recordSnicsAudit(
      `Pièce versée à l'enquête (${item.sealNumber})`,
      inv.dossierNumber,
      item.title
    );
  };

  const updateSnicsInvestigationStatus = async (
    investigationId: string,
    status: SnicsInvestigation['status']
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const inv = state.snicsInvestigations.find((i) => i.id === investigationId);
    if (!inv) return;
    const closedAt = status === 'Clôturée' ? new Date().toISOString().slice(0, 10) : inv.closedAt;
    setState((prev) => ({
      ...prev,
      snicsInvestigations: prev.snicsInvestigations.map((i) =>
        i.id === investigationId ? { ...i, status, closedAt } : i
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_investigations')
        .update({
          status,
          closed_at: closedAt || '',
          updated_at: new Date().toISOString(),
        })
        .eq('id', investigationId);
    }
    await recordSnicsAudit(`Statut enquête -> ${status}`, inv.dossierNumber, inv.title);
  };

  const addInvestigationTimelineEvent = async (
    investigationId: string,
    event: Omit<InvestigationTimelineEvent, 'id'>
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const inv = state.snicsInvestigations.find((i) => i.id === investigationId);
    if (!inv) return;
    const nextTimeline = [...inv.timeline, { ...event, id: makeDocId('tl') }];
    setState((prev) => ({
      ...prev,
      snicsInvestigations: prev.snicsInvestigations.map((i) =>
        i.id === investigationId ? { ...i, timeline: nextTimeline } : i
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_investigations')
        .update({ timeline_json: nextTimeline, updated_at: new Date().toISOString() })
        .eq('id', investigationId);
    }
    await recordSnicsAudit(`Acte d'enquête (${event.kind})`, inv.dossierNumber, event.summary);
  };

  const addInvestigationPartnerRequest = async (
    investigationId: string,
    req: Omit<InvestigationPartnerRequest, 'id' | 'createdAt' | 'status' | 'responseSummary'>
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const inv = state.snicsInvestigations.find((i) => i.id === investigationId);
    if (!inv) return;
    const nextReq: InvestigationPartnerRequest = {
      ...req,
      id: makeDocId('preq'),
      createdAt: nowDateTimeLabel(),
      status: state.snicsAccessLevel >= 3 ? 'Transmise' : 'En attente validation',
      responseSummary: '',
      validatedBy:
        state.snicsAccessLevel >= 3
          ? currentUser?.displayName || 'Responsable habilité'
          : undefined,
    };
    const nextRequests = [nextReq, ...inv.partnerRequests];
    setState((prev) => ({
      ...prev,
      snicsInvestigations: prev.snicsInvestigations.map((i) =>
        i.id === investigationId ? { ...i, partnerRequests: nextRequests } : i
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_investigations')
        .update({ partner_requests_json: nextRequests, updated_at: new Date().toISOString() })
        .eq('id', investigationId);
    }
    await recordSnicsAudit(
      `${req.requestType} -> ${req.targetInstitution}`,
      inv.dossierNumber,
      req.subject
    );
  };

  const respondInvestigationPartnerRequest = async (
    investigationId: string,
    requestId: string,
    status: InvestigationPartnerRequest['status'],
    responseSummary: string
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const inv = state.snicsInvestigations.find((i) => i.id === investigationId);
    if (!inv) return;
    const nextRequests = inv.partnerRequests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status,
            responseSummary,
            validatedBy: r.validatedBy || currentUser?.displayName || 'Responsable',
          }
        : r
    );
    setState((prev) => ({
      ...prev,
      snicsInvestigations: prev.snicsInvestigations.map((i) =>
        i.id === investigationId ? { ...i, partnerRequests: nextRequests } : i
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_investigations')
        .update({ partner_requests_json: nextRequests, updated_at: new Date().toISOString() })
        .eq('id', investigationId);
    }
    await recordSnicsAudit(
      `Réponse / Validation échange interinstitutionnel`,
      inv.dossierNumber,
      responseSummary || status
    );
  };

  const createWarrantRecord = async (input: Omit<WarrantRecord, 'id'>) => {
    if (state.snicsAccessLevel === 5) return;
    const rec: WarrantRecord = { ...input, id: makeDocId('man') };
    setState((prev) => ({ ...prev, snicsWarrants: [rec, ...prev.snicsWarrants] }));
    if (currentUser) {
      await supabase.from('snics_warrants').insert({
        id: rec.id,
        reference: rec.reference,
        warrant_type: rec.warrantType,
        subject_name: rec.subjectName,
        issuing_authority: rec.issuingAuthority,
        issued_at: rec.issuedAt,
        valid_until: rec.validUntil,
        status: rec.status,
        diffusion_restrictions: rec.diffusionRestrictions,
        institution: rec.institution,
        created_by_uid: currentUser.uid,
      });
    }
    await recordSnicsAudit('Enregistrement mandat judiciaire', rec.reference, rec.issuingAuthority);
  };

  const updateWarrantStatus = async (id: string, status: WarrantRecord['status']) => {
    if (state.snicsAccessLevel === 5) return;
    const target = state.snicsWarrants.find((w) => w.id === id);
    setState((prev) => ({
      ...prev,
      snicsWarrants: prev.snicsWarrants.map((w) => (w.id === id ? { ...w, status } : w)),
    }));
    if (currentUser) {
      await supabase
        .from('snics_warrants')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id);
    }
    await recordSnicsAudit(
      `Statut mandat -> ${status}`,
      target?.reference || id,
      'Mise à jour par autorité habilitée'
    );
  };

  const createConvictedRecord = async (input: Omit<ConvictedRecord, 'id'>) => {
    if (state.snicsAccessLevel === 5) return;
    const rec: ConvictedRecord = { ...input, id: makeDocId('cond') };
    setState((prev) => ({ ...prev, snicsConvictions: [rec, ...prev.snicsConvictions] }));
    if (currentUser) {
      await supabase.from('snics_convictions').insert({
        id: rec.id,
        judgment_number: rec.judgmentNumber,
        person_name: rec.personName,
        jurisdiction: rec.jurisdiction,
        offense_nature: rec.offenseNature,
        conviction_date: rec.convictionDate,
        sentence: rec.sentence,
        appeal_status: rec.appealStatus,
        current_situation: rec.currentSituation,
        created_by_uid: currentUser.uid,
      });
    }
    await recordSnicsAudit(
      'Inscription jugement vérifié',
      rec.judgmentNumber,
      `${rec.jurisdiction} (${rec.appealStatus})`
    );
  };

  const createUnconfirmedIntel = async (
    input: Omit<UnconfirmedIntelRecord, 'id' | 'reference' | 'verificationStatus' | 'decisionNotes'>
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const rec: UnconfirmedIntelRecord = {
      ...input,
      id: makeDocId('intel'),
      reference: `RENS-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`,
      verificationStatus: 'En vérification',
      decisionNotes: '',
    };
    setState((prev) => ({
      ...prev,
      snicsUnconfirmedIntel: [rec, ...prev.snicsUnconfirmedIntel],
    }));
    if (currentUser) {
      await supabase.from('snics_unconfirmed_intel').insert({
        id: rec.id,
        reference: rec.reference,
        source: rec.source,
        received_date: rec.receivedDate,
        subject_summary: rec.subjectSummary,
        reliability: rec.reliability,
        verification_status: rec.verificationStatus,
        decision_notes: '',
        owner_institution: rec.ownerInstitution,
        created_by_uid: currentUser.uid,
      });
    }
    await recordSnicsAudit(
      'Enregistrement renseignement isolé',
      rec.reference,
      `Source : ${rec.source}`
    );
  };

  const decideUnconfirmedIntel = async (
    id: string,
    verificationStatus: UnconfirmedIntelRecord['verificationStatus'],
    decisionNotes: string
  ) => {
    if (state.snicsAccessLevel === 5) return;
    const target = state.snicsUnconfirmedIntel.find((i) => i.id === id);
    setState((prev) => ({
      ...prev,
      snicsUnconfirmedIntel: prev.snicsUnconfirmedIntel.map((i) =>
        i.id === id ? { ...i, verificationStatus, decisionNotes } : i
      ),
    }));
    if (currentUser) {
      await supabase
        .from('snics_unconfirmed_intel')
        .update({
          verification_status: verificationStatus,
          decision_notes: decisionNotes,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
    }
    await recordSnicsAudit(
      `Décision renseignement -> ${verificationStatus}`,
      target?.reference || id,
      decisionNotes || 'Arbitrage responsable'
    );
  };

  const recordBorderCheck = async (
    input: Omit<BorderCheckLog, 'id' | 'checkedAt' | 'humanVerificationRequired'>
  ) => {
    const rec: BorderCheckLog = {
      ...input,
      id: makeDocId('dgm'),
      humanVerificationRequired: true,
      checkedAt: nowDateTimeLabel(),
    };
    setState((prev) => ({ ...prev, snicsBorderChecks: [rec, ...prev.snicsBorderChecks] }));
    if (currentUser && session?.access_token) {
      await supabase.from('snics_border_checks').insert({
        id: rec.id,
        document_number: rec.documentNumber,
        document_type: rec.documentType,
        holder_name: rec.holderName,
        nationality: rec.nationality,
        border_post: rec.borderPost,
        document_authentic: rec.documentAuthentic,
        active_warrant_found: rec.activeWarrantFound,
        exit_ban_active: rec.exitBanActive,
        official_alert_active: rec.officialAlertActive,
        administrative_stay_ban: rec.administrativeStayBan,
        lost_or_stolen_document: rec.lostOrStolenDocument,
        issuing_reference: rec.issuingReference,
        human_verification_required: true,
        verified_by_agent: rec.verifiedByAgent,
        decision_summary: rec.decisionSummary,
        checked_at: rec.checkedAt,
        created_by_uid: currentUser.uid,
      });
    }
    void syncBridgeItem('border_check', rec);
    await recordSnicsAudit(
      `Contrôle frontalier DGM-PNC (${rec.borderPost})`,
      rec.documentNumber,
      rec.decisionSummary
    );
  };

  const createInterInstitutionalExchange = async (
    input: Omit<InterInstitutionalExchange, 'id' | 'reference' | 'status' | 'createdAt'>
  ) => {
    const needsSupervisor =
      input.confidentiality === 'Très Confidentiel' && state.snicsAccessLevel < 3;
    const rec: InterInstitutionalExchange = {
      ...input,
      id: makeDocId('ech'),
      reference: `ECH-${input.fromInstitution}-${input.toInstitution}-${String(Date.now()).slice(-4)}`,
      status: needsSupervisor ? 'Validation requise' : 'Transmis',
      approvedBy: needsSupervisor ? undefined : currentUser?.displayName || 'Responsable',
      createdAt: nowDateTimeLabel(),
    };
    setState((prev) => ({ ...prev, snicsExchanges: [rec, ...prev.snicsExchanges] }));
    if (currentUser && session?.access_token) {
      await supabase.from('snics_exchanges').insert({
        id: rec.id,
        reference: rec.reference,
        kind: rec.kind,
        from_institution: rec.fromInstitution,
        to_institution: rec.toInstitution,
        subject: rec.subject,
        content: rec.content,
        confidentiality: rec.confidentiality,
        reliability_level: rec.reliabilityLevel,
        provenance: rec.provenance,
        reuse_conditions: rec.reuseConditions,
        expires_at: rec.expiresAt,
        status: rec.status,
        approved_by: rec.approvedBy || '',
        created_at_label: rec.createdAt,
        created_by_uid: currentUser.uid,
      });
    }
    void syncBridgeItem('exchange', rec);
    await recordSnicsAudit(
      `Échange ${rec.fromInstitution} -> ${rec.toInstitution} (${rec.kind})`,
      rec.reference,
      `${rec.subject} [${rec.confidentiality}]`,
      needsSupervisor ? 'Validation requise' : 'Autorisé'
    );
  };

  const updateExchangeStatus = async (
    id: string,
    status: InterInstitutionalExchange['status'],
    responseText?: string
  ) => {
    const target = state.snicsExchanges.find((e) => e.id === id);
    const approver = currentUser?.displayName || 'Autorité habilitée';
    const updatedTarget: InterInstitutionalExchange | undefined = target
      ? {
          ...target,
          status,
          responseText: responseText ?? target.responseText,
          approvedBy: target.approvedBy || approver,
        }
      : undefined;
    setState((prev) => ({
      ...prev,
      snicsExchanges: prev.snicsExchanges.map((e) => (e.id === id && updatedTarget ? updatedTarget : e)),
    }));
    if (currentUser && session?.access_token) {
      await supabase
        .from('snics_exchanges')
        .update({
          status,
          ...(responseText !== undefined ? { response_text: responseText } : {}),
          approved_by: target?.approvedBy || approver,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
    }
    if (updatedTarget) void syncBridgeItem('exchange', updatedTarget);
    await recordSnicsAudit(
      `Mise à jour échange (${status})`,
      target?.reference || id,
      responseText || 'Traitement interinstitutionnel'
    );
  };

  const createSpecializedRecord = async (
    input: Omit<SnicsSpecializedRecord, 'id' | 'reference' | 'recordedAt'>
  ) => {
    const rec: SnicsSpecializedRecord = {
      ...input,
      id: makeDocId('spec'),
      reference: `REG-${String(Date.now()).slice(-6)}`,
      recordedAt: nowDateTimeLabel(),
    };
    setState((prev) => ({
      ...prev,
      snicsSpecializedRecords: [rec, ...prev.snicsSpecializedRecords],
    }));
    if (currentUser) {
      await supabase.from('snics_specialized_records').insert({
        id: rec.id,
        category: rec.category,
        reference: rec.reference,
        title: rec.title,
        identifier: rec.identifier,
        institution: rec.institution,
        status: rec.status,
        details: rec.details,
        recorded_at: rec.recordedAt,
        created_by_uid: currentUser.uid,
      });
    }
    await recordSnicsAudit(
      `Inscription registre spécialisé (${rec.category})`,
      rec.reference,
      rec.title
    );
  };

  const createManagedAccount = async (input: {
    institution: SicsPlatformInstitution;
    displayName?: string;
    loginId?: string;
    email?: string;
    password?: string;
    role: OperatorRole;
    accessLevel: SnicsAccessLevel;
    provinceCode: string;
    communeName: string;
    requireOnboarding?: boolean;
  }) => {
    const res = await fetch('/api/sics/accounts/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(activeAccessToken ? { Authorization: `Bearer ${activeAccessToken}` } : {}),
      },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as {
      account?: ManagedAccountRecord;
      issuedCredentials?: {
        loginId: string;
        email: string;
        password: string;
        institution: SicsPlatformInstitution;
      };
      error?: string;
    };
    if (!res.ok || !data.account || !data.issuedCredentials) {
      throw new Error(data.error || 'Impossible de créer le compte institutionnel.');
    }
    setState((prev) => ({
      ...prev,
      managedAccounts: [data.account!, ...prev.managedAccounts],
    }));
    await refreshSicsAdminData();
    return { account: data.account, issuedCredentials: data.issuedCredentials };
  };

  const completeOwnOnboardingProfile = async (input: {
    displayName: string;
    grade: string;
    phone: string;
    email: string;
    provinceCode: string;
    communeName: string;
    newPassword: string;
  }) => {
    const res = await fetch('/api/sics/account/complete-profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(activeAccessToken ? { Authorization: `Bearer ${activeAccessToken}` } : {}),
      },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as {
      token?: string;
      account?: ManagedAccountRecord;
      error?: string;
    };
    if (!res.ok || !data.token || !data.account) {
      throw new Error(data.error || 'Impossible de finaliser votre fiche opérateur.');
    }
    setSicsSession({ token: data.token, account: data.account });
    setState((prev) => ({
      ...prev,
      managedAccounts: prev.managedAccounts.map((a) =>
        a.id === data.account!.id ? data.account! : a
      ),
    }));
    await refreshSicsAdminData();
  };

  const resetManagedAccountPassword = async (accountId: string, newPassword?: string) => {
    const res = await fetch(`/api/sics/accounts/${encodeURIComponent(accountId)}/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(activeAccessToken ? { Authorization: `Bearer ${activeAccessToken}` } : {}),
      },
      body: JSON.stringify(newPassword ? { newPassword } : {}),
    });
    const data = (await res.json()) as {
      account?: ManagedAccountRecord;
      issuedCredentials?: {
        loginId: string;
        email: string;
        password: string;
        institution: SicsPlatformInstitution;
      };
      error?: string;
    };
    if (!res.ok || !data.account || !data.issuedCredentials) {
      throw new Error(data.error || 'Impossible de réinitialiser le mot de passe.');
    }
    await refreshSicsAdminData();
    return { account: data.account, issuedCredentials: data.issuedCredentials };
  };

  const updateManagedAccountScope = async (
    accountId: string,
    updates: Partial<
      Pick<
        ManagedAccountRecord,
        | 'displayName'
        | 'grade'
        | 'phone'
        | 'email'
        | 'communeName'
        | 'active'
        | 'accessLevel'
        | 'role'
        | 'institution'
        | 'provinceCode'
      >
    >
  ) => {
    const res = await fetch(`/api/sics/accounts/${encodeURIComponent(accountId)}/update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(activeAccessToken ? { Authorization: `Bearer ${activeAccessToken}` } : {}),
      },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Impossible de mettre à jour le compte.');
    }
    const { account } = (await res.json()) as { account: ManagedAccountRecord };
    setState((prev) => ({
      ...prev,
      managedAccounts: prev.managedAccounts.map((a) => (a.id === accountId ? account : a)),
    }));
    await refreshSicsAdminData();
  };

  const deleteManagedAccount = async (accountId: string) => {
    const res = await fetch(`/api/sics/accounts/${encodeURIComponent(accountId)}`, {
      method: 'DELETE',
      headers: activeAccessToken ? { Authorization: `Bearer ${activeAccessToken}` } : {},
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Impossible de supprimer le compte.');
    }
    setState((prev) => ({
      ...prev,
      managedAccounts: prev.managedAccounts.filter((a) => a.id !== accountId),
    }));
    await refreshSicsAdminData();
  };

  const forceLogoutManagedAccount = async (accountId: string) => {
    const res = await fetch(`/api/sics/accounts/${encodeURIComponent(accountId)}/force-logout`, {
      method: 'POST',
      headers: activeAccessToken ? { Authorization: `Bearer ${activeAccessToken}` } : {},
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Impossible de déconnecter ce compte.');
    }
    const { account } = (await res.json()) as { account: ManagedAccountRecord };
    setState((prev) => ({
      ...prev,
      managedAccounts: prev.managedAccounts.map((a) => (a.id === accountId ? account : a)),
    }));
    await refreshSicsAdminData();
  };

  const createAnrSecureNote = async (input: {
    title: string;
    declassifiedSummary: string;
    internalSourceRef?: string;
    reliabilityLevel: AnrSecureNote['reliabilityLevel'];
    targetInstitution: AnrSecureNote['targetInstitution'];
    designatedInvestigator: string;
    expiresAt: string;
    singleRead: boolean;
    preventPrint: boolean;
  }) => {
    const note: AnrSecureNote = {
      id: makeDocId('anrnote'),
      reference: `ANR-DECL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`,
      title: input.title.trim(),
      declassifiedSummary: input.declassifiedSummary.trim(),
      internalSourceRef: input.internalSourceRef?.trim() || undefined,
      reliabilityLevel: input.reliabilityLevel,
      targetInstitution: input.targetInstitution,
      designatedInvestigator: input.designatedInvestigator.trim() || 'OPJ Affaires Majeures PNC',
      expiresAt: input.expiresAt,
      singleRead: input.singleRead,
      readCount: 0,
      locked: false,
      preventPrint: input.preventPrint,
      createdAt: nowDateTimeLabel(),
    };
    setState((prev) => ({ ...prev, anrSecureNotes: [note, ...prev.anrSecureNotes] }));
    if (currentUser && session?.access_token) {
      void supabase.from('sics_anr_secure_notes').insert({
        id: note.id,
        reference: note.reference,
        title: note.title,
        declassified_summary: note.declassifiedSummary,
        internal_source_ref: note.internalSourceRef || '',
        reliability_level: note.reliabilityLevel,
        target_institution: note.targetInstitution,
        designated_investigator: note.designatedInvestigator,
        expires_at: note.expiresAt,
        single_read: note.singleRead,
        read_count: 0,
        locked: false,
        prevent_print: note.preventPrint,
        created_at_label: note.createdAt,
        created_by_uid: currentUser.uid,
      });
    }
    // Mask internalSourceRef before sharing across bridge
    const shareableCopy: AnrSecureNote = { ...note, internalSourceRef: undefined };
    void syncBridgeItem('anr_note', shareableCopy);
    await recordSnicsAudit(
      `Note déclassifiée ANR -> ${note.targetInstitution}`,
      note.reference,
      `Destinataire : ${note.designatedInvestigator} (source masquée)`
    );
  };

  const readAnrSecureNote = async (noteId: string) => {
    const target = state.anrSecureNotes.find((n) => n.id === noteId);
    if (!target || target.locked) return;
    const nextReadCount = target.readCount + 1;
    const shouldLock = target.singleRead || (target.expiresAt ? new Date() > new Date(target.expiresAt) : false);
    const updated: AnrSecureNote = {
      ...target,
      readCount: nextReadCount,
      locked: shouldLock,
    };
    setState((prev) => ({
      ...prev,
      anrSecureNotes: prev.anrSecureNotes.map((n) => (n.id === noteId ? updated : n)),
    }));
    if (currentUser && session?.access_token) {
      void supabase
        .from('sics_anr_secure_notes')
        .update({
          read_count: nextReadCount,
          locked: shouldLock,
          updated_at: new Date().toISOString(),
        })
        .eq('id', noteId);
    }
    void syncBridgeItem('anr_note', { ...updated, internalSourceRef: undefined });
    await recordSnicsAudit(
      `Lecture note ANR (${shouldLock ? 'Autodestruction / Verrouillée' : 'Ouverte'})`,
      target.reference,
      `Consultation par ${currentUser?.displayName || 'Opérateur'}`
    );
  };

  const lockAnrSecureNote = async (noteId: string) => {
    const target = state.anrSecureNotes.find((n) => n.id === noteId);
    if (!target) return;
    const updated: AnrSecureNote = { ...target, locked: true };
    setState((prev) => ({
      ...prev,
      anrSecureNotes: prev.anrSecureNotes.map((n) => (n.id === noteId ? updated : n)),
    }));
    if (currentUser && session?.access_token) {
      void supabase
        .from('sics_anr_secure_notes')
        .update({ locked: true, updated_at: new Date().toISOString() })
        .eq('id', noteId);
    }
    void syncBridgeItem('anr_note', { ...updated, internalSourceRef: undefined });
    await recordSnicsAudit('Verrouillage manuel note ANR', target.reference, 'Révocation d’accès');
  };

  const createSuspectTrack = async (input: {
    fullName: string;
    status: SuspectTrackRecord['status'];
    originInstitution: SuspectTrackRecord['originInstitution'];
    lastLocation: string;
    provinceCode: string;
    directionOrVehicle: string;
    urgency: SuspectTrackRecord['urgency'];
    details: string;
    sharedWithPnc: boolean;
  }) => {
    const item: SuspectTrackRecord = {
      id: makeDocId('track'),
      reference: `TRK-${input.originInstitution}-${String(Date.now()).slice(-5)}`,
      fullName: input.fullName.trim(),
      status: input.status,
      originInstitution: input.originInstitution,
      lastLocation: input.lastLocation.trim(),
      provinceCode: input.provinceCode.trim().toUpperCase(),
      directionOrVehicle: input.directionOrVehicle.trim() || 'À pied / Non précisé',
      urgency: input.urgency,
      details: input.details.trim(),
      sharedWithPnc: input.sharedWithPnc,
      updatedAt: nowDateTimeLabel(),
    };
    setState((prev) => ({ ...prev, suspectTracks: [item, ...prev.suspectTracks] }));
    void syncBridgeItem('suspect_track', item);
    if (item.sharedWithPnc && item.originInstitution !== 'PNC') {
      await createInterInstitutionalExchange({
        kind: 'Alerte administrative',
        fromInstitution: item.originInstitution,
        toInstitution: 'PNC',
        subject: `[SUIVI ${item.status.toUpperCase()}] ${item.fullName} — ${item.lastLocation}`,
        content: `${item.directionOrVehicle} · ${item.details}`,
        confidentiality: item.urgency === 'Critique' ? 'Très Confidentiel' : 'Confidentiel',
        reliabilityLevel: 'Vérifié',
        provenance: `${item.originInstitution} — Suivi terrain`,
        reuseConditions: 'Poursuite, interception ou surveillance coordonnée PNC',
        expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString().slice(0, 10),
      });
    }
    await recordSnicsAudit(
      `Suivi suspect (${item.status})`,
      item.reference,
      `${item.fullName} · ${item.lastLocation}`
    );
  };

  const updateSuspectTrackStatus = async (
    id: string,
    status: SuspectTrackRecord['status'],
    lastLocation?: string
  ) => {
    const existing = state.suspectTracks.find((s) => s.id === id);
    if (!existing) return;
    const updated: SuspectTrackRecord = {
      ...existing,
      status,
      lastLocation: lastLocation?.trim() ? lastLocation.trim() : existing.lastLocation,
      updatedAt: nowDateTimeLabel(),
    };
    setState((prev) => ({
      ...prev,
      suspectTracks: prev.suspectTracks.map((s) => (s.id === id ? updated : s)),
    }));
    void syncBridgeItem('suspect_track', updated);
    await recordSnicsAudit(
      `Mise à jour suivi suspect -> ${status}`,
      updated.reference,
      updated.lastLocation
    );
  };

  const sendInterServiceMessage = async (input: {
    channelId: ChatChannelId;
    kind: InterServiceChatMessage['kind'];
    text: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    fileName?: string;
    fileRef?: string;
    latitude?: number;
    longitude?: number;
    locationLabel?: string;
  }) => {
    const senderInstitution: SicsPlatformInstitution =
      portalMode === 'dgm'
        ? 'DGM'
        : portalMode === 'anr'
        ? 'ANR'
        : portalMode === 'super_admin'
        ? 'SICS_ADMIN'
        : 'PNC';
    const msg: InterServiceChatMessage = {
      id: `${Date.now()}-${makeDocId('chat')}`,
      channelId: input.channelId,
      senderName: currentUser?.displayName || senderInstitution,
      senderInstitution,
      kind: input.kind,
      text: input.text.trim(),
      audioDataUrl: input.audioDataUrl,
      audioDurationSec: input.audioDurationSec,
      fileName: input.fileName,
      fileRef: input.fileRef,
      latitude: input.latitude,
      longitude: input.longitude,
      locationLabel: input.locationLabel,
      timestamp: nowTimeString(),
    };
    setState((prev) => ({
      ...prev,
      interServiceMessages: [...prev.interServiceMessages, msg],
    }));
    void syncBridgeItem('chat_message', msg);
  };

  const triggerPartnerSosToPnc = async (input: {
    originInstitution: 'DGM' | 'ANR';
    postOrSector: string;
    provinceCode: string;
    gps: string;
    summary: string;
    suspectName?: string;
  }) => {
    const id = makeDocId('rep');
    const reference = `SOS-${input.originInstitution}-${String(Date.now()).slice(-5)}`;
    const report: AlertReport = {
      id,
      reference,
      typeLabel: `SOS URGENCE ${input.originInstitution}${input.suspectName ? ` — ${input.suspectName}` : ''}`,
      isSos: true,
      provinceCode: input.provinceCode,
      commune: input.postOrSector,
      location: input.postOrSector,
      dateTime: nowDateTimeLabel(),
      statusKey: 'attente',
      statusLabel: 'En attente',
      priority: 'Critique',
      reporter: `${input.originInstitution} · ${currentUser?.displayName || 'Officier de garde'}`,
      gps: input.gps,
      nearestStation: 'PNC COMMAND — Permanence Centrale',
      description: input.summary,
      observations: [],
    };
    setState((prev) => ({ ...prev, reports: [report, ...prev.reports] }));
    void syncBridgeItem('sos_report', report);

    if (currentUser && session?.access_token) {
      void supabase.from('pnc_reports').insert({
        id,
        reference,
        type_label: report.typeLabel.slice(0, 120),
        is_sos: true,
        commune: report.commune.slice(0, 100),
        province_code: (report.provinceCode || 'CD10').slice(0, 16),
        location: report.location.slice(0, 200),
        date_time: report.dateTime,
        status_key: 'attente',
        status_label: 'En attente',
        priority: 'Critique',
        reporter: report.reporter.slice(0, 160),
        gps: report.gps.slice(0, 120),
        nearest_station: report.nearestStation.slice(0, 160),
        description: report.description.slice(0, 1500),
        assigned_unit: '',
        eta: '',
        created_by_uid: currentUser.uid,
      });
    }

    await createInterInstitutionalExchange({
      kind: 'Alerte administrative',
      fromInstitution: input.originInstitution,
      toInstitution: 'PNC',
      subject: `[SOS URGENCE POLICE] ${reference} — ${input.postOrSector}`,
      content: `${input.summary}${input.suspectName ? ` | Cible : ${input.suspectName}` : ''} | GPS : ${input.gps}`,
      confidentiality: 'Très Confidentiel',
      reliabilityLevel: 'Vérifié',
      provenance: `${input.originInstitution} — Appel d'urgence`,
      reuseConditions: 'Intervention policière immédiate PNC',
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10),
    });

    await sendInterServiceMessage({
      channelId: input.originInstitution === 'DGM' ? 'pnc_dgm' : 'pnc_anr',
      kind: 'location',
      text: `SOS URGENCE (${reference}) : ${input.summary}`,
      locationLabel: input.postOrSector,
    });

    return reference;
  };

  const addMobileEmergencyFacility = async (input: {
    name: string;
    category: FacilityCategoryCode;
    provinceCode: string;
    cityOrTerritory: string;
    address: string;
    phoneNumber: string;
    latitude: number;
    longitude: number;
  }) => {
    const prov = resolveProvince(input.provinceCode, input.latitude, input.longitude);
    const id = makeDocId('fac-urg');
    const fac: GeoFacility = {
      id,
      externalSourceId: `SICS-${Date.now()}`,
      name: input.name.trim(),
      category: input.category,
      subType: input.category === 'hopital_sante' ? 'Hôpital / Urgences' : input.category === 'commissariat_police' ? 'Poste de Police' : 'Service d’urgence',
      provinceCode: prov.pcode,
      provinceName: prov.name,
      cityOrTerritory: input.cityOrTerritory.trim() || prov.capital,
      communeOrSector: input.cityOrTerritory.trim() || prov.capital,
      quarterOrVillage: '',
      address: input.address.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      sourceCode: 'SICS_MOBILE_HUB',
      importBatchId: `hub-${Date.now()}`,
      originType: input.category === 'commissariat_police' ? 'officiel_pnc' : 'institutionnel',
      isOfficialPnc: input.category === 'commissariat_police',
      verificationStatus: 'verifie',
      phoneNumber: input.phoneNumber.trim() || '112',
      lastVerifiedAt: new Date().toISOString().slice(0, 10),
      verifiedBy: currentUser?.displayName || 'SICS ADMIN',
    };
    setState((prev) => ({ ...prev, geoFacilities: [fac, ...prev.geoFacilities] }));
    void syncBridgeItem('geo_facility', fac);
    if (currentUser && session?.access_token) {
      void supabase.from('pnc_facilities').upsert({
        id: fac.id,
        external_source_id: fac.externalSourceId,
        name: fac.name.slice(0, 200),
        category: fac.category,
        sub_type: fac.subType.slice(0, 100),
        province_code: fac.provinceCode.slice(0, 16),
        province_name: fac.provinceName.slice(0, 100),
        city_or_territory: fac.cityOrTerritory.slice(0, 120),
        commune_or_sector: fac.communeOrSector.slice(0, 120),
        quarter_or_village: fac.quarterOrVillage.slice(0, 120),
        address: fac.address.slice(0, 240),
        latitude: fac.latitude,
        longitude: fac.longitude,
        source_code: fac.sourceCode.slice(0, 64),
        import_batch_id: fac.importBatchId,
        origin_type: fac.originType,
        is_official_pnc: fac.isOfficialPnc,
        verification_status: fac.verificationStatus,
        phone_number: fac.phoneNumber.slice(0, 64),
        created_by_uid: currentUser.uid,
        verified_by_uid: currentUser.uid,
      });
    }
    await writeAuditLog(`Ajout service urgence mobile : ${fac.name} (${fac.provinceName})`);
  };

  return (
    <PncContext.Provider
      value={{
        ...state,
        isAuthenticated,
        supabaseConfigured: isSupabaseConfigured,
        currentUser,
        authReady,
        authError,
        schemaNotice,
        cloudSyncActive: isAuthenticated && !schemaNotice,
        isAdminUser,
        activeClearance,
        commissariats,
        activities,
        collectedBaseFc,
        sessionAccessToken: activeAccessToken,
        signInWithPassword,
        signInInstitutional,
        signUpWithEmail,
        signInWithGoogle,
        signOutCloud,
        logout,
        portalMode,
        setPortalMode,
        sicsAccount: sicsSession?.account ?? null,
        navigate,
        createReport,
        dispatchPatrolFromDashboard,
        updateReportStatus,
        qualifyAlert,
        addAlertObservation,
        publishOfficialAlert,
        removeOfficialAlert,
        createMissingPerson,
        markMissingPersonFound,
        createVehicleRecord,
        updateVehicleStatus,
        createPatrolUnit,
        updatePatrolUnitStatus,
        createComplaint,
        updateComplaintStatus,
        issueSummons,
        updateSummonsStatus,
        createConversation,
        sendChatReply,
        updateConversationStatus,
        createCitizenReview,
        replyToCitizenReview,
        createFine,
        markFinePaid,
        createMission,
        selectMission,
        advanceMissionStep,
        updateOperatorAccess,
        toggleSecuritySetting,
        updateOwnProfile,
        updateOwnPassword,
        updateAppPreferences,
        addServiceIntegration,
        updateServiceIntegration,
        removeServiceIntegration,
        ingestGeoBatch,
        validateGeoFacility,
        resolveDuplicateCandidate,
        mobileWebhookEvents,
        mobileCitizens,
        registeredCitizensCount: commandGatewayStatus?.registeredCitizensCount ?? mobileCitizens.length,
        commandGatewayStatus,
        refreshCommandGateway,
        ingestMobileEventToDb,
        setSnicsInstitution,
        setSnicsAccessLevel,
        recordSnicsAudit,
        createCriminalDossier,
        updateDossierJudicialStatus,
        addDossierHistoryEntry,
        addDossierEvidence,
        createSnicsInvestigation,
        addInvestigationEvidence,
        updateSnicsInvestigationStatus,
        addInvestigationTimelineEvent,
        addInvestigationPartnerRequest,
        respondInvestigationPartnerRequest,
        createWarrantRecord,
        updateWarrantStatus,
        createConvictedRecord,
        createUnconfirmedIntel,
        decideUnconfirmedIntel,
        recordBorderCheck,
        createInterInstitutionalExchange,
        updateExchangeStatus,
        createSpecializedRecord,
        refreshSicsAdminData,
        createManagedAccount,
        completeOwnOnboardingProfile,
        resetManagedAccountPassword,
        updateManagedAccountScope,
        deleteManagedAccount,
        forceLogoutManagedAccount,
        createAnrSecureNote,
        readAnrSecureNote,
        lockAnrSecureNote,
        createSuspectTrack,
        updateSuspectTrackStatus,
        sendInterServiceMessage,
        triggerPartnerSosToPnc,
        addMobileEmergencyFacility,
      }}
    >
      {children}
    </PncContext.Provider>
  );
};

export function usePnc(): PncContextValue {
  const ctx = useContext(PncContext);
  if (!ctx) throw new Error('usePnc must be used within PncProvider');
  return ctx;
}
