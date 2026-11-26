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
  AuditLogEntry,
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
  geoFacilities: GeoFacility[];
  importBatches: ImportBatchSummary[];
  duplicateCandidates: DuplicateCandidate[];
  validationLogs: ValidationAuditLog[];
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
  // Real Supabase Operational Actions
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
  publishOfficialAlert: (
    category: OfficialAlert['category'],
    title: string,
    message: string
  ) => Promise<void>;
  removeOfficialAlert: (id: string) => Promise<void>;
  createMissingPerson: (
    name: string,
    commune: string,
    since: string,
    photoUrl?: string
  ) => Promise<void>;
  markMissingPersonFound: (id: string) => Promise<void>;
  createVehicleRecord: (
    plate: string,
    model: string,
    status: VehicleRecord['status']
  ) => Promise<void>;
  createPatrolUnit: (callsign: string, leader: string, sector: string) => Promise<void>;
  updatePatrolUnitStatus: (id: string, status: UnitStatus) => Promise<void>;
  createComplaint: (complainant: string, reason: string) => Promise<void>;
  updateComplaintStatus: (id: string, status: 'instruction' | 'traitee') => Promise<void>;
  issueSummons: (citizen: string, placeAndDate: string) => Promise<void>;
  sendChatReply: (conversationId: string, text: string) => void;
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

    // 1. Ensure operator profile exists in pnc_operators
    const { data: existingOp, error: opErr } = await supabase
      .from('pnc_operators')
      .select('*')
      .eq('uid', uid)
      .maybeSingle();

    if (opErr) {
      if (opErr.code === '42P01' || opErr.message.includes('does not exist')) {
        setSchemaNotice(
          'Les tables Supabase ne sont pas encore créées. Exécutez db/supabase_web_command.sql dans le SQL Editor de Supabase.'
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
      } else {
        await supabase
          .from('pnc_operators')
          .update({
            display_name: userDisplayName.slice(0, 120),
            updated_at: new Date().toISOString(),
          })
          .eq('uid', uid);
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
      sourceCode: String(row.source_code ?? 'OSM_GEOFABRIK'),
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
      title: String(row.title ?? ''),
      message: String(row.message ?? ''),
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
      reason: String(row.subject ?? ''),
      status: (row.status as Complaint['status']) ?? 'instruction',
    }));

    const summonses: Summons[] = (summonsRes.data ?? []).map((row) => ({
      id: String(row.id),
      citizen: String(row.citizen ?? ''),
      placeAndDate: String(row.place_and_date ?? ''),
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
        photoUrl: '',
        since: sincePart || '-',
        commune: communePart || '-',
        found: Boolean(row.found),
      };
    });

    const vehicles: VehicleRecord[] = (vehiclesRes.data ?? []).map((row) => ({
      id: String(row.id),
      plate: String(row.plate ?? ''),
      model: String(row.model ?? ''),
      status: (row.status_label as VehicleRecord['status']) ?? 'Signalé volé',
    }));

    const auditLogs: AuditLogEntry[] = (auditsRes.data ?? []).map((row) => ({
      id: String(row.id),
      timestamp: String(row.timestamp ?? ''),
      operator: String(row.operator ?? ''),
      action: String(row.action ?? ''),
    }));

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
    }));
  };

  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    void loadAllOperationalData(currentUser.uid, currentUser.email, currentUser.displayName);

    const channel = supabase
      .channel('pnc-command-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          void loadAllOperationalData(
            currentUser.uid,
            currentUser.email,
            currentUser.displayName
          );
        }
      )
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
    if (error) {
      handleSupabaseError(error, OperationType.CREATE, 'pnc_audit_logs');
    }
  };

  const signInWithPassword = async (email: string, password: string) => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = 'Variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes.';
      setAuthError(msg);
      throw new Error(msg);
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
  };

  const signUpWithEmail = async (email: string, password: string, fullName: string) => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = 'Variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes.';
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
      setAuthError(error.message);
      throw error;
    }
    return { needsConfirmation: !data.session };
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      const msg = 'Variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes.';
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
      setAuthError(error.message);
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

  const publishOfficialAlert = async (
    category: OfficialAlert['category'],
    title: string,
    message: string
  ) => {
    if (!currentUser) return;
    const id = makeDocId('off');
    const { error } = await supabase.from('pnc_official_alerts').insert({
      id,
      category,
      title: title.slice(0, 180),
      message: message.slice(0, 1000),
      published_at: nowDateTimeLabel(),
      created_by_uid: currentUser.uid,
    });
    if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_official_alerts');
    await writeAuditLog(`Publication alerte officielle « ${title} »`);
    await reloadNow();
  };

  const removeOfficialAlert = async (id: string) => {
    if (!currentUser) return;
    const { error } = await supabase.from('pnc_official_alerts').delete().eq('id', id);
    if (error) handleSupabaseError(error, OperationType.DELETE, 'pnc_official_alerts');
    await writeAuditLog(`Suppression alerte officielle ${id}`);
    await reloadNow();
  };

  const createMissingPerson = async (name: string, commune: string, since: string) => {
    if (!currentUser) return;
    const id = makeDocId('mp');
    const { error } = await supabase.from('pnc_missing_persons').insert({
      id,
      name: name.slice(0, 140),
      details: `${since} · ${commune}`.slice(0, 300),
      found: false,
      created_by_uid: currentUser.uid,
    });
    if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_missing_persons');
    await writeAuditLog(`Enregistrement avis de disparition : ${name}`);
    await reloadNow();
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

  const createVehicleRecord = async (
    plate: string,
    model: string,
    status: VehicleRecord['status']
  ) => {
    if (!currentUser) return;
    const id = makeDocId('veh');
    const { error } = await supabase.from('pnc_vehicles').insert({
      id,
      plate: plate.toUpperCase().slice(0, 40),
      model: model.slice(0, 120),
      status_label: status.slice(0, 80),
      created_by_uid: currentUser.uid,
    });
    if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_vehicles');
    await writeAuditLog(`Véhicule enregistré : ${plate.toUpperCase()} (${status})`);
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

  const createComplaint = async (complainant: string, reason: string) => {
    if (!currentUser) return;
    const id = makeDocId('cmp');
    const reference = `PL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const { error } = await supabase.from('pnc_complaints').insert({
      id,
      reference,
      citizen: complainant.slice(0, 140),
      subject: reason.slice(0, 240),
      status: 'instruction',
      created_by_uid: currentUser.uid,
    });
    if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_complaints');
    await writeAuditLog(`Enregistrement plainte ${reference}`);
    await reloadNow();
  };

  const updateComplaintStatus = async (id: string, status: 'instruction' | 'traitee') => {
    if (!currentUser) return;
    const { error } = await supabase
      .from('pnc_complaints')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) handleSupabaseError(error, OperationType.UPDATE, 'pnc_complaints');
    await writeAuditLog(`Plainte ${id} -> ${status}`);
    await reloadNow();
  };

  const issueSummons = async (citizen: string, placeAndDate: string) => {
    if (!currentUser) return;
    const id = makeDocId('sum');
    const { error } = await supabase.from('pnc_summonses').insert({
      id,
      citizen: citizen.slice(0, 140),
      place_and_date: placeAndDate.slice(0, 160),
      status: 'Notifiée',
      created_by_uid: currentUser.uid,
    });
    if (error) handleSupabaseError(error, OperationType.CREATE, 'pnc_summonses');
    await writeAuditLog(`Convocation émise pour ${citizen}`);
    await reloadNow();
  };

  const sendChatReply = (conversationId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((conv) =>
        conv.id === conversationId
          ? {
              ...conv,
              messages: [
                ...conv.messages,
                { id: makeDocId('msg'), sender: 'operator', text, time: nowTimeString() },
              ],
            }
          : conv
      ),
    }));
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
        createPatrolUnit,
        updatePatrolUnitStatus,
        createComplaint,
        updateComplaintStatus,
        issueSummons,
        sendChatReply,
        createFine,
        markFinePaid,
        createMission,
        selectMission,
        advanceMissionStep,
        updateOperatorAccess,
        toggleSecuritySetting,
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
