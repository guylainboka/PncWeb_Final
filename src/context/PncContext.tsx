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
  AppPreferences,
  AuditLogEntry,
  ChatMessage,
  CitizenConversation,
  CitizenReview,
  CommandGatewayStatus,
  Commissariat,
  Complaint,
  DuplicateCandidate,
  FineRecord,
  GeoFacility,
  ImportBatchSummary,
  MapMarker,
  MissingPerson,
  Mission,
  MobileWebhookEvent,
  OfficialAlert,
  OperatorActivity,
  OperatorClearance,
  OperatorRole,
  PatrolUnit,
  ReportStatusKey,
  ScreenId,
  SecuritySettings,
  ServiceIntegration,
  Summons,
  UnitStatus,
  ValidationAuditLog,
  VehicleRecord,
  VerificationStatus,
} from '../types/pnc';
import { detectDuplicatesAgainstExisting } from '../utils/geoImportEngine';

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
  signUpWithEmail: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ needsConfirmation: boolean }>;
  signInWithGoogle: () => Promise<void>;
  signOutCloud: () => Promise<void>;
  logout: () => Promise<void>;
  navigate: (screen: ScreenId, opts?: { alertRef?: string; missionId?: string }) => void;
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
  commandGatewayStatus: CommandGatewayStatus | null;
  refreshCommandGateway: () => Promise<void>;
  ingestMobileEventToDb: (eventId: string) => Promise<void>;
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
  const [commandGatewayStatus, setCommandGatewayStatus] = useState<CommandGatewayStatus | null>(null);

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
      if (!nextSession) {
        setState(getInitialEmptyState());
        setMobileWebhookEvents([]);
        setCommandGatewayStatus(null);
        setSchemaNotice(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const currentUser = useMemo(() => mapSessionUser(session), [session]);
  const isAuthenticated = Boolean(isSupabaseConfigured && authReady && currentUser);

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
        await supabase.from('pnc_operators').insert({
          uid,
          email: userEmail.slice(0, 160),
          display_name: userDisplayName.slice(0, 120),
          role: 'superviseur_national',
          province_code: 'ALL',
          commune_name: 'ALL',
          active: true,
        });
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

    setState((prev) => ({
      ...prev,
      agents,
      geoFacilities,
      duplicateCandidates,
      importBatches,
      validationLogs,
      reports,
      selectedAlertRef:
        prev.selectedAlertRef && reports.some((r) => r.reference === prev.selectedAlertRef)
          ? prev.selectedAlertRef
          : reports[0]?.reference ?? '',
      officialAlerts,
      patrolUnits,
      missions,
      selectedMissionId:
        prev.selectedMissionId && missions.some((m) => m.id === prev.selectedMissionId)
          ? prev.selectedMissionId
          : missions[0]?.id ?? '',
      complaints,
      summonses,
      fines,
      missingPersons,
      vehicles,
      auditLogs,
      conversations: loadedConversations !== null ? loadedConversations : prev.conversations,
      reviews: loadedReviews !== null ? loadedReviews : prev.reviews,
      serviceIntegrations:
        loadedServices !== null ? loadedServices : prev.serviceIntegrations,
      appPreferences: loadedPreferences !== null ? loadedPreferences : prev.appPreferences,
    }));
  };

  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    void loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);

    const channel = supabase
      .channel('pnc-command-sync')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => {
        void loadAllOperationalData(
          currentUser.uid,
          currentUser.email,
          currentUser.displayName
        );
      })
      .subscribe();

    const pollTimer = window.setInterval(() => {
      void loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);
    }, 15_000);

    return () => {
      window.clearInterval(pollTimer);
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, currentUser?.uid]);

  const reloadNow = async () => {
    if (!currentUser) return;
    await loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);
  };

  const writeAuditLog = async (action: string) => {
    if (!currentUser) return;
    const logId = makeDocId('aud');
    const operatorName = (currentUser.displayName || currentUser.email || 'Opérateur').slice(0, 160);
    const { error } = await supabase.from('pnc_audit_logs').insert({
      id: logId,
      timestamp: nowTimeString(),
      operator: operatorName,
      action: action.slice(0, 300),
      created_by_uid: currentUser.uid,
    });
    if (error && !isMissingRelationError(error)) {
      handleSupabaseError(error, OperationType.CREATE, 'pnc_audit_logs');
    }
  };

  const signInWithPassword = async (email: string, password: string) => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = "Le portail est en cours de configuration. Contactez l'administrateur du centre.";
      setAuthError(msg);
      throw new Error(msg);
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setAuthError('Identifiants invalides ou accès non autorisé.');
      throw error;
    }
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
    await supabase.auth.signOut();
  };

  const logout = async () => {
    await supabase.auth.signOut();
  };

  const navigate = (screen: ScreenId, opts?: { alertRef?: string; missionId?: string }) => {
    setState((prev) => ({
      ...prev,
      activeScreen: screen,
      selectedAlertRef: opts?.alertRef ?? prev.selectedAlertRef,
      selectedMissionId: opts?.missionId ?? prev.selectedMissionId,
    }));
  };

  const createReport = async (input: CreateReportInput) => {
    if (!currentUser) return;
    const id = makeDocId('rep');
    const reference = `SOS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    const { error } = await supabase.from('pnc_reports').insert({
      id,
      reference,
      type_label: input.typeLabel.slice(0, 120),
      is_sos: input.isSos,
      commune: input.commune.slice(0, 100),
      province_code: input.provinceCode.slice(0, 16),
      location: input.location.slice(0, 200),
      date_time: nowDateTimeLabel(),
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
    await writeAuditLog(`Enregistrement signalement ${reference} (${input.typeLabel})`);
    await reloadNow();
  };

  const dispatchPatrolFromDashboard = async (reference: string, unitLabel: string) => {
    if (!currentUser) return;
    const target = state.reports.find((r) => r.reference === reference);
    if (!target) return;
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
    await writeAuditLog(`Affectation ${unitLabel} sur ${reference}`);
    await reloadNow();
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
    const { error } = await supabase
      .from('pnc_reports')
      .update({
        status_key: statusKey,
        status_label: nextLabel,
        updated_at: new Date().toISOString(),
      })
      .eq('id', target.id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_reports');
    await writeAuditLog(`Statut ${reference} modifié en « ${nextLabel} »`);
    await reloadNow();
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

    const { error } = await supabase.from('pnc_official_alerts').insert(richPayload);
    if (error) {
      // Fallback to base columns if rich columns aren't migrated yet
      const { error: baseErr } = await supabase.from('pnc_official_alerts').insert({
        id,
        category: input.category,
        title: input.title.slice(0, 180),
        message: input.message.slice(0, 1000),
        published_at: publishedAt,
        created_by_uid: currentUser.uid,
      });
      if (baseErr) handleSupabaseError(baseErr, OperationType.CREATE, 'pnc_official_alerts');
      setState((prev) => ({
        ...prev,
        officialAlerts: [
          {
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
            publishedAt,
          },
          ...prev.officialAlerts,
        ],
      }));
    } else {
      await reloadNow();
    }
    await writeAuditLog(`Publication alerte officielle « ${input.title} » (${input.zone})`);
  };

  const removeOfficialAlert = async (id: string) => {
    if (!currentUser) return;
    const { error } = await supabase.from('pnc_official_alerts').delete().eq('id', id);
    if (error) handleSupabaseError(error, OperationType.DELETE, 'pnc_official_alerts');
    await writeAuditLog(`Retrait alerte officielle (${id})`);
    await reloadNow();
  };

  const createMissingPerson = async (input: CreateMissingPersonInput) => {
    if (!currentUser) return;
    const id = makeDocId('mp');
    const details = `${input.since} · ${input.commune}`.slice(0, 300);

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
        missingPersons: [
          {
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
          },
          ...prev.missingPersons,
        ],
      }));
    } else {
      await reloadNow();
    }
    await writeAuditLog(`Publication avis de disparition : ${input.name}`);
  };

  const markMissingPersonFound = async (id: string) => {
    if (!currentUser) return;
    const { error } = await supabase
      .from('pnc_missing_persons')
      .update({ found: true, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_missing_persons');
    await writeAuditLog(`Avis de disparition clôturé (${id})`);
    await reloadNow();
  };

  const createVehicleRecord = async (input: CreateVehicleInput) => {
    if (!currentUser) return;
    const id = makeDocId('veh');
    const plate = input.plate.toUpperCase().slice(0, 40);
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
    await writeAuditLog(`Véhicule enregistré : ${plate} (${input.status})`);
    await reloadNow();
  };

  const updateVehicleStatus = async (id: string, status: VehicleRecord['status']) => {
    if (!currentUser) return;
    const { error } = await supabase
      .from('pnc_vehicles')
      .update({ status_label: status })
      .eq('id', id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_vehicles');
    await writeAuditLog(`Statut véhicule ${id} -> ${status}`);
    await reloadNow();
  };

  const createPatrolUnit = async (callsign: string, leader: string, sector: string) => {
    if (!currentUser) return;
    const id = makeDocId('unit');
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
    await writeAuditLog(`Création unité de patrouille ${callsign.toUpperCase()}`);
    await reloadNow();
  };

  const updatePatrolUnitStatus = async (id: string, status: UnitStatus) => {
    if (!currentUser) return;
    const { error } = await supabase
      .from('pnc_patrol_units')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_patrol_units');
    await writeAuditLog(`Statut unité ${id} -> ${status}`);
    await reloadNow();
  };

  const createComplaint = async (input: CreateComplaintInput) => {
    if (!currentUser) return;
    const id = makeDocId('cmp');
    const reference = `PL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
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
    await writeAuditLog(`Enregistrement plainte ${reference} (${input.complainant})`);
    await reloadNow();
  };

  const updateComplaintStatus = async (
    id: string,
    status: Complaint['status'],
    notes?: string
  ) => {
    if (!currentUser) return;
    const payload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (notes !== undefined) {
      payload.notes = notes.slice(0, 1200);
    }
    const { error } = await supabase.from('pnc_complaints').update(payload).eq('id', id);
    if (error) {
      // Fallback if 'convoquee' constraint or 'notes' column isn't updated yet
      const fallbackStatus = status === 'convoquee' ? 'instruction' : status;
      const { error: baseErr } = await supabase
        .from('pnc_complaints')
        .update({ status: fallbackStatus, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (baseErr) handleSupabaseError(baseErr, OperationType.UPDATE, 'pnc_complaints');
      setState((prev) => ({
        ...prev,
        complaints: prev.complaints.map((c) =>
          c.id === id ? { ...c, status, ...(notes !== undefined ? { notes } : {}) } : c
        ),
      }));
    } else {
      await reloadNow();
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
    await writeAuditLog(`Convocation émise pour ${citizen}`);
    await reloadNow();
  };

  const updateSummonsStatus = async (id: string, status: Summons['status']) => {
    if (!currentUser) return;
    const { error } = await supabase.from('pnc_summonses').update({ status }).eq('id', id);
    if (error) {
      setState((prev) => ({
        ...prev,
        summonses: prev.summonses.map((s) => (s.id === id ? { ...s, status } : s)),
      }));
    } else {
      await reloadNow();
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

    if (currentUser) {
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
        await writeAuditLog(`Ouverture discussion citoyenne : ${newConv.name}`);
      }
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

    if (currentUser) {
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
    if (currentUser) {
      await supabase
        .from('pnc_conversations')
        .update({ status, unread_count: 0, updated_at: new Date().toISOString() })
        .eq('id', conversationId);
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
    if (currentUser) {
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
    if (currentUser) {
      await supabase
        .from('pnc_citizen_reviews')
        .update({ response: response.slice(0, 600) })
        .eq('id', id);
      await writeAuditLog(`Réponse publiée sur avis citoyen (${id})`);
    }
  };

  const createFine = async (input: CreateFineInput) => {
    if (!currentUser) return;
    const id = makeDocId('fine');
    const reference = `AM-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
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
    await writeAuditLog(`Contravention ${reference} enregistrée (${input.plate.toUpperCase()})`);
    await reloadNow();
  };

  const markFinePaid = async (id: string) => {
    if (!currentUser) return;
    const { error } = await supabase
      .from('pnc_fines')
      .update({
        paid: true,
        status_label: 'Payée',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_fines');
    await writeAuditLog(`Contravention ${id} marquée payée`);
    await reloadNow();
  };

  const createMission = async (alertRef: string, team: string, sector: string) => {
    if (!currentUser) return;
    const id = makeDocId('mis');
    const ref = `INT-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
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
    await writeAuditLog(`Mission ${ref} créée (${team})`);
    await reloadNow();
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
    const { error } = await supabase
      .from('pnc_missions')
      .update({
        step_index: stepIndex,
        step_label: label,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_missions');
    await writeAuditLog(`Mission ${id} -> étape ${stepIndex} (${label})`);
    await reloadNow();
  };

  const updateOperatorAccess = async (
    uid: string,
    updates: Partial<Pick<AgentAccount, 'role' | 'provinceCode' | 'communeName' | 'active'>>
  ) => {
    if (!currentUser) return;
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
    await writeAuditLog(`Habilitation utilisateur mise à jour (${uid})`);
    await reloadNow();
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

    await writeAuditLog(`Mise à jour du profil opérateur (${cleanName})`);
    await reloadNow();
  };

  const updateOwnPassword = async (newPassword: string) => {
    if (!currentUser) return;
    if (newPassword.length < 8) {
      throw new Error('Le nouveau mot de passe doit contenir au moins 8 caractères.');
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
    if (currentUser) {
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

    if (currentUser) {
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
    if (currentUser) {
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
      await writeAuditLog(`Service partenaire « ${updated.name} » mis à jour (${updated.status})`);
    }
  };

  const removeServiceIntegration = async (id: string) => {
    setState((prev) => ({
      ...prev,
      serviceIntegrations: prev.serviceIntegrations.filter((s) => s.id !== id),
    }));
    if (currentUser) {
      await supabase.from('pnc_service_integrations').delete().eq('id', id);
      await writeAuditLog(`Suppression service partenaire (${id})`);
    }
  };

  const isAdminUser = useMemo(() => {
    const myProfile = state.agents.find((a) => a.id === currentUser?.uid);
    return myProfile?.role === 'superviseur_national';
  }, [state.agents, currentUser?.uid]);

  const ingestGeoBatch = async (
    batch: ImportBatchSummary,
    incomingFacilities: GeoFacility[],
    _incomingDuplicates: DuplicateCandidate[]
  ) => {
    if (!currentUser) return;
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
          f.originType === 'communautaire_osm' && safeStatus === 'a_verifier' ? false : safeOfficial,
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

    await writeAuditLog(`Import géographique ${batch.fileName} (${incomingFacilities.length} entités)`);
    await reloadNow();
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

    await writeAuditLog(`Validation infrastructure « ${target.name} » -> ${nextStatus}`);
    await reloadNow();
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
    if (!session?.access_token) return;
    try {
      const headers = { Authorization: `Bearer ${session.access_token}` };
      const [statusRes, eventsRes] = await Promise.all([
        fetch('/api/command/status', { headers }),
        fetch('/api/command/events', { headers }),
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
    } catch {
      // Ignore transient network errors during gateway polling
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !session?.access_token) return;
    void refreshCommandGateway();
    const timer = window.setInterval(() => {
      void refreshCommandGateway();
    }, 10_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, session?.access_token]);

  const ingestMobileEventToDb = async (eventId: string) => {
    if (!currentUser || !session?.access_token) return;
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
        headers: { Authorization: `Bearer ${session.access_token}` },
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
        signInWithPassword,
        signUpWithEmail,
        signInWithGoogle,
        signOutCloud,
        logout,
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
        commandGatewayStatus,
        refreshCommandGateway,
        ingestMobileEventToDb,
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
