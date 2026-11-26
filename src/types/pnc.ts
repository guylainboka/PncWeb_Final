export type ScreenId =
  | 'dashboard'
  | 'reports'
  | 'alert-detail'
  | 'broadcast'
  | 'verifications'
  | 'patrols'
  | 'complaints'
  | 'messaging'
  | 'fines'
  | 'map'
  | 'referentiel'
  | 'interventions'
  | 'agents'
  | 'settings';

export type ReportStatusKey = 'attente' | 'encours' | 'cloturee';

export interface ObservationEntry {
  id: string;
  text: string;
  timestamp: string;
  author: string;
}

export interface AlertReport {
  id: string;
  reference: string;
  typeLabel: string;
  isSos: boolean;
  provinceCode?: string;
  commune: string;
  location: string;
  dateTime: string;
  statusKey: ReportStatusKey;
  statusLabel: string;
  priority: 'Critique' | 'Élevée' | 'Normale';
  reporter: string;
  gps: string;
  nearestStation: string;
  description: string;
  audioDuration?: string;
  assignedUnit?: string;
  eta?: string;
  observations: ObservationEntry[];
}

export interface OfficialAlert {
  id: string;
  category: 'Sécurité' | 'Avis' | 'Info';
  urgency?: 'Critique' | 'Élevé' | 'Normal';
  zone?: string;
  title: string;
  subtitle?: string;
  message: string;
  guidance?: string;
  contactPhone?: string;
  imageUrl?: string;
  pushEnabled?: boolean;
  pinned?: boolean;
  expiresLabel?: string;
  publishedAt: string;
}

export interface MissingPerson {
  id: string;
  name: string;
  photoUrl: string;
  since: string;
  commune: string;
  ageGender?: string;
  description?: string;
  contactPhone?: string;
  priority?: 'Urgent' | 'Normal';
  found: boolean;
}

export interface VehicleRecord {
  id?: string;
  plate: string;
  model: string;
  photoUrl?: string;
  lastSeen?: string;
  notes?: string;
  status: 'Signalé volé' | 'Contrôle requis' | 'En règle';
}

export interface Commissariat {
  id: string;
  name: string;
  address: string;
  sector: string;
  online: boolean;
}

export type UnitStatus = 'dispo' | 'inter' | 'pause';

export interface PatrolUnit {
  id: string;
  callsign: string;
  leader: string;
  sector: string;
  linkedIntervention: string;
  status: UnitStatus;
}

export interface Complaint {
  id: string;
  reference: string;
  complainant: string;
  phone?: string;
  commune?: string;
  category?: string;
  reason: string;
  details?: string;
  priority?: 'Urgente' | 'Normale';
  attachmentUrl?: string;
  notes?: string;
  status: 'instruction' | 'convoquee' | 'traitee';
}

export interface Summons {
  id: string;
  citizen: string;
  placeAndDate: string;
  complaintRef?: string;
  notes?: string;
  status: 'Notifiée' | 'Confirmée' | 'Honorée';
}

export interface ChatMessage {
  id: string;
  sender: 'citizen' | 'operator';
  senderName?: string;
  text: string;
  attachmentUrl?: string;
  time: string;
}

export interface CitizenConversation {
  id: string;
  name: string;
  commune: string;
  phone?: string;
  topic?: string;
  status?: 'ouverte' | 'en_cours' | 'resolue';
  unreadCount?: number;
  avatarUrl: string;
  online: boolean;
  messages: ChatMessage[];
}

export interface CitizenReview {
  id: string;
  citizen: string;
  commune?: string;
  rating: number;
  comment: string;
  response?: string;
}

export interface FineRecord {
  id: string;
  reference: string;
  plate: string;
  offense?: string;
  amountFc: number;
  paid: boolean;
  statusLabel: string;
}

export interface MapMarker {
  id: string;
  zone: 'kintambo' | 'gombe' | 'limete';
  provinceCode?: string;
  type: 'sos' | 'incident' | 'commissariat' | 'equipe';
  priority: 'Critique' | 'Élevée' | 'Normale';
  status: 'En attente' | 'En cours' | 'Clôturé';
  period: '24h' | '7d' | '30d';
  commune: string;
  label: string;
  icon: string;
  lat?: number;
  lng?: number;
  alertRef?: string;
}

export interface Mission {
  id: string;
  reference: string;
  team: string;
  sector: string;
  stepIndex: number; // 1..8
  stepLabel: string;
  alertRef?: string;
}

export interface AgentAccount {
  id: string;
  matricule: string;
  name: string;
  email?: string;
  role?: OperatorRole;
  provinceCode?: string;
  communeName?: string;
  stationAndRole: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  operator: string;
  action: string;
}

export interface OperatorActivity {
  id: string;
  text: string;
  timeLabel: string;
  tone: 'primary' | 'success' | 'warning';
}

export interface SecuritySettings {
  officialBroadcastSupervisors: boolean;
  mandatoryMfa: boolean;
  exportPdfCsv: boolean;
}

export interface ServiceIntegration {
  id: string;
  name: string;
  category: 'Mobile Citoyen' | 'Secours & Pompiers' | 'Santé & Hôpitaux' | 'Sécurité Routière' | 'Administration' | 'Autre Partenaire';
  organization: string;
  description: string;
  endpointHint: string;
  status: 'actif' | 'pause' | 'attente';
  canPublishAlerts: boolean;
  canReceiveSos: boolean;
  eventsCount: number;
}

export interface AppPreferences {
  language: 'fr-CD' | 'ln-CD' | 'sw-CD';
  timezone: 'Africa/Kinshasa' | 'Africa/Lubumbashi';
  defaultProvince: string;
  autoArchiveDays: number;
  mobilePreviewSize: 'compact' | 'standard' | 'large';
  pushByDefault: boolean;
  soundAlerts: boolean;
  confirmBeforeClose: boolean;
}

// ============================================================================
// RÉFÉRENTIEL NATIONAL RDC — 26 PROVINCES, INFRASTRUCTURES, IMPORT & RBAC
// ============================================================================

export type FacilityCategoryCode =
  | 'commissariat_police'
  | 'hopital_sante'
  | 'ambulance'
  | 'pompiers'
  | 'protection_civile'
  | 'ecole_universite'
  | 'marche_commerce'
  | 'route_pont_carrefour'
  | 'batiment_administratif'
  | 'transport';

export type VerificationStatus = 'a_verifier' | 'verifie' | 'desactive';

export type DataOriginType =
  | 'officiel_pnc'
  | 'institutionnel'
  | 'communautaire_osm'
  | 'terrain';

export interface DrcProvince {
  pcode: string;
  isoCode: string;
  name: string;
  capital: string;
  centroid: [number, number]; // [lat, lng]
  polygon: Array<[number, number]>; // [lat, lng][] ring
  citiesAndTerritories: string[];
  populationSourceNote: string;
}

export interface AdminSubdivision {
  id: string;
  pcode: string;
  name: string;
  level:
    | 'ville'
    | 'territoire'
    | 'commune'
    | 'secteur'
    | 'chefferie'
    | 'quartier'
    | 'groupement'
    | 'village';
  provinceCode: string;
  parentName: string;
  lat: number;
  lng: number;
  sourceCode: string;
}

export interface HealthZoneDivision {
  id: string;
  pcodeSante: string;
  name: string;
  provinceCode: string;
  intersectingAdminNames: string[];
  lat: number;
  lng: number;
  sourceCode: string;
}

export interface DataSourceCatalogItem {
  code: string;
  name: string;
  provider: string;
  url: string;
  categoriesCovered: string[];
  formats: string[];
  licenseCode: string;
  licenseSummary: string;
  attributionRequired: string;
  allowsRedistribution: boolean;
  requiresShareAlike: boolean;
  updateCadence: string;
  notes: string;
}

export interface MissingDataGapItem {
  category: string;
  coverageStatus: 'Complète (26 prov.)' | 'Partielle' | 'Critique / Manquante';
  availableSources: string;
  missingElements: string;
  actionRequired: string;
}

export interface GeoFacility {
  id: string;
  externalSourceId: string;
  name: string;
  category: FacilityCategoryCode;
  subType: string;
  provinceCode: string;
  provinceName: string;
  cityOrTerritory: string;
  communeOrSector: string;
  quarterOrVillage: string;
  address: string;
  latitude: number;
  longitude: number;
  sourceCode: string;
  importBatchId: string;
  originType: DataOriginType;
  isOfficialPnc: boolean;
  verificationStatus: VerificationStatus;
  phoneNumber: string;
  lastVerifiedAt: string;
  verifiedBy: string;
}

export interface DuplicateCandidate {
  id: string;
  facilityAId: string;
  facilityBId: string;
  distanceMeters: number;
  nameSimilarity: number;
  resolutionStatus: 'pending' | 'merged' | 'distinct';
}

export interface ValidationAuditLog {
  id: string;
  facilityId: string;
  facilityName: string;
  previousStatus: VerificationStatus;
  newStatus: VerificationStatus;
  reason: string;
  reviewer: string;
  reviewedAt: string;
}

export interface ImportBatchSummary {
  id: string;
  sourceCode: string;
  fileName: string;
  fileFormat: 'CSV' | 'GeoJSON' | 'Shapefile' | 'GeoPackage' | 'OSM_PBF' | 'ArcGIS_REST' | 'GeoTIFF';
  importedAt: string;
  importedBy: string;
  recordsRead: number;
  recordsInserted: number;
  recordsRejected: number;
  recordsDuplicate: number;
  warnings: string[];
}

export interface RoadNode {
  id: string;
  label: string;
  provinceCode: string;
  lat: number;
  lng: number;
}

export interface RoadEdge {
  from: string;
  to: string;
  roadName: string;
  roadClass: string;
  sourceCode: string;
  distanceKm: number;
  estimatedMinutes: number;
}

export type OperatorRole =
  | 'superviseur_national'
  | 'commandement_provincial'
  | 'operateur_communal';

export interface OperatorClearance {
  id: string;
  label: string;
  role: OperatorRole;
  provinceCode: string; // 'ALL' or 'CD10', etc.
  communeName: string; // 'ALL' or 'Gombe', etc.
  canValidateFacilities: boolean;
}

export interface MobileWebhookEvent {
  id: string;
  reference: string;
  eventType: string;
  typeLabel: string;
  isSos: boolean;
  priority: 'Critique' | 'Élevée' | 'Normale';
  provinceCode: string;
  commune: string;
  location: string;
  reporter: string;
  gps: string;
  latitude: number;
  longitude: number;
  description: string;
  receivedAt: string;
  acknowledged: boolean;
  sourceOrigin: string;
}

export interface CommandGatewayStatus {
  webhookPath: string;
  apiKeyConfigured: boolean;
  originConfigured: boolean;
  sessionSecretConfigured: boolean;
  receivedCount: number;
  pendingCount: number;
  connectedStreams: number;
}

