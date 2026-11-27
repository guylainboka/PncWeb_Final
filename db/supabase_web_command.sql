-- ============================================================================
-- PNC ALERTE (RDC) — SCHÉMA SUPABASE COMPLET POUR LE CENTRE DE COMMANDEMENT WEB
-- Compatible Supabase PostgreSQL 15+ (API REST, Auth & Realtime)
-- Exécutez ce script dans Supabase -> SQL Editor -> New query -> Run
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. RÉPERTOIRE DES OPÉRATEURS & RBAC
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pnc_operators (
  uid UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operateur_communal'
    CHECK (role IN ('superviseur_national', 'commandement_provincial', 'operateur_communal')),
  province_code TEXT NOT NULL DEFAULT 'CD10',
  commune_name TEXT NOT NULL DEFAULT 'Gombe',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fonction helper SECURITY DEFINER pour éviter la récursion infinie dans les politiques RLS
CREATE OR REPLACE FUNCTION public.is_pnc_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.pnc_operators
     WHERE uid = auth.uid()
       AND active = TRUE
       AND role = 'superviseur_national'
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. RÉFÉRENTIEL GÉOGRAPHIQUE NATIONAL (INFRASTRUCTURES & IMPORTATIONS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pnc_import_batches (
  id TEXT PRIMARY KEY,
  source_code TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_format TEXT NOT NULL CHECK (
    file_format IN ('CSV', 'GeoJSON', 'Shapefile', 'GeoPackage', 'OSM_PBF', 'ArcGIS_REST', 'GeoTIFF')
  ),
  records_read INTEGER NOT NULL DEFAULT 0 CHECK (records_read >= 0),
  records_inserted INTEGER NOT NULL DEFAULT 0 CHECK (records_inserted >= 0),
  records_rejected INTEGER NOT NULL DEFAULT 0 CHECK (records_rejected >= 0),
  records_duplicate INTEGER NOT NULL DEFAULT 0 CHECK (records_duplicate >= 0),
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_facilities (
  id TEXT PRIMARY KEY,
  external_source_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'commissariat_police', 'hopital_sante', 'ambulance', 'pompiers',
      'protection_civile', 'ecole_universite', 'marche_commerce',
      'route_pont_carrefour', 'batiment_administratif', 'transport'
    )
  ),
  sub_type TEXT NOT NULL DEFAULT '',
  province_code TEXT NOT NULL,
  province_name TEXT NOT NULL,
  city_or_territory TEXT NOT NULL DEFAULT '',
  commune_or_sector TEXT NOT NULL DEFAULT '',
  quarter_or_village TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  source_code TEXT NOT NULL,
  import_batch_id TEXT NOT NULL DEFAULT '',
  origin_type TEXT NOT NULL CHECK (
    origin_type IN ('officiel_pnc', 'institutionnel', 'communautaire_osm', 'terrain')
  ),
  is_official_pnc BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL DEFAULT 'a_verifier'
    CHECK (verification_status IN ('a_verifier', 'verifie', 'desactive')),
  phone_number TEXT NOT NULL DEFAULT '',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  verified_by_uid TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pnc_fac_drc_bounds CHECK (
    latitude BETWEEN -13.5 AND 5.5
    AND longitude BETWEEN 12.0 AND 31.5
    AND NOT (latitude = 0 AND longitude = 0)
  ),
  CONSTRAINT chk_pnc_fac_osm_guard CHECK (
    NOT (origin_type = 'communautaire_osm' AND verification_status = 'a_verifier' AND is_official_pnc = TRUE)
  )
);

CREATE TABLE IF NOT EXISTS public.pnc_facility_validation_logs (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES public.pnc_facilities(id) ON DELETE CASCADE,
  previous_status TEXT NOT NULL CHECK (previous_status IN ('a_verifier', 'verifie', 'desactive')),
  new_status TEXT NOT NULL CHECK (new_status IN ('a_verifier', 'verifie', 'desactive')),
  reason TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. OPÉRATIONS DU CENTRE DE COMMANDEMENT
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pnc_reports (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  type_label TEXT NOT NULL,
  is_sos BOOLEAN NOT NULL DEFAULT FALSE,
  commune TEXT NOT NULL DEFAULT '',
  province_code TEXT NOT NULL DEFAULT 'CD10',
  location TEXT NOT NULL,
  date_time TEXT NOT NULL,
  status_key TEXT NOT NULL DEFAULT 'attente' CHECK (status_key IN ('attente', 'encours', 'cloturee')),
  status_label TEXT NOT NULL DEFAULT 'En attente',
  priority TEXT NOT NULL DEFAULT 'Normale' CHECK (priority IN ('Critique', 'Élevée', 'Normale')),
  reporter TEXT NOT NULL DEFAULT '',
  gps TEXT NOT NULL DEFAULT '',
  nearest_station TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  assigned_unit TEXT NOT NULL DEFAULT '',
  eta TEXT NOT NULL DEFAULT '',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_official_alerts (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('Sécurité', 'Avis', 'Info')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  published_at TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_patrol_units (
  id TEXT PRIMARY KEY,
  callsign TEXT NOT NULL,
  leader TEXT NOT NULL,
  sector TEXT NOT NULL,
  mission_ref TEXT NOT NULL DEFAULT '-',
  status TEXT NOT NULL DEFAULT 'dispo' CHECK (status IN ('dispo', 'inter', 'pause')),
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_missions (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  team TEXT NOT NULL,
  sector TEXT NOT NULL,
  step_index INTEGER NOT NULL DEFAULT 1 CHECK (step_index BETWEEN 1 AND 8),
  step_label TEXT NOT NULL,
  alert_ref TEXT NOT NULL DEFAULT '',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_complaints (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  citizen TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'instruction' CHECK (status IN ('instruction', 'traitee')),
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_summonses (
  id TEXT PRIMARY KEY,
  citizen TEXT NOT NULL,
  place_and_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Notifiée' CHECK (status IN ('Notifiée', 'Confirmée')),
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_fines (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  plate TEXT NOT NULL,
  offense TEXT NOT NULL,
  amount_fc INTEGER NOT NULL DEFAULT 0 CHECK (amount_fc >= 0),
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  status_label TEXT NOT NULL DEFAULT 'En attente',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_missing_persons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  details TEXT NOT NULL,
  found BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_vehicles (
  id TEXT PRIMARY KEY,
  plate TEXT NOT NULL,
  model TEXT NOT NULL,
  status_label TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  operator TEXT NOT NULL,
  action TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) STRICT
-- ----------------------------------------------------------------------------
ALTER TABLE public.pnc_operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_facility_validation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_official_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_patrol_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_summonses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_fines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_missing_persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_any_pnc_operator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.pnc_operators);
$$;

CREATE OR REPLACE FUNCTION public.get_own_operator_flags()
RETURNS TABLE(role TEXT, active BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT op.role, op.active FROM public.pnc_operators op WHERE op.uid = auth.uid();
$$;

-- pnc_operators : lecture propre ou admin ; auto-création limitée au rôle communal (sauf tout premier opérateur)
DROP POLICY IF EXISTS pnc_operators_select ON public.pnc_operators;
CREATE POLICY pnc_operators_select ON public.pnc_operators
  FOR SELECT USING (auth.uid() = uid OR public.is_pnc_admin());

DROP POLICY IF EXISTS pnc_operators_insert ON public.pnc_operators;
CREATE POLICY pnc_operators_insert ON public.pnc_operators
  FOR INSERT WITH CHECK (
    auth.uid() = uid
    AND (
      role = 'operateur_communal'
      OR NOT public.has_any_pnc_operator()
    )
  );

DROP POLICY IF EXISTS pnc_operators_update ON public.pnc_operators;
CREATE POLICY pnc_operators_update ON public.pnc_operators
  FOR UPDATE USING (auth.uid() = uid OR public.is_pnc_admin())
  WITH CHECK (
    public.is_pnc_admin()
    OR (
      auth.uid() = uid
      AND role = (SELECT f.role FROM public.get_own_operator_flags() f LIMIT 1)
      AND active = (SELECT f.active FROM public.get_own_operator_flags() f LIMIT 1)
    )
  );

-- Politiques standard (propriétaire ou superviseur national) pour les tables opérationnelles
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'pnc_import_batches',
    'pnc_facilities',
    'pnc_facility_validation_logs',
    'pnc_reports',
    'pnc_official_alerts',
    'pnc_patrol_units',
    'pnc_missions',
    'pnc_complaints',
    'pnc_summonses',
    'pnc_fines',
    'pnc_missing_persons',
    'pnc_vehicles',
    'pnc_audit_logs'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_select', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_select', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_insert', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (auth.uid() = created_by_uid)',
      tbl || '_insert', tbl
    );

    IF tbl NOT IN ('pnc_import_batches', 'pnc_facility_validation_logs', 'pnc_summonses', 'pnc_audit_logs') THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_update', tbl);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE USING (auth.uid() = created_by_uid OR public.is_pnc_admin()) WITH CHECK (auth.uid() = created_by_uid OR public.is_pnc_admin())',
        tbl || '_update', tbl
      );

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_delete', tbl);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE USING (auth.uid() = created_by_uid OR public.is_pnc_admin())',
        tbl || '_delete', tbl
      );
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 5. EXTENSIONS RICHES (PHOTOS, MESSAGERIE CITOYENNE, PLAINTES, INTÉGRATIONS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.pnc_official_alerts
  ADD COLUMN IF NOT EXISTS urgency TEXT NOT NULL DEFAULT 'Élevé',
  ADD COLUMN IF NOT EXISTS zone TEXT NOT NULL DEFAULT 'Toutes les provinces',
  ADD COLUMN IF NOT EXISTS subtitle TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS guidance TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT '112',
  ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS expires_label TEXT NOT NULL DEFAULT '48 heures';

ALTER TABLE public.pnc_missing_persons
  ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS age_gender TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT '112',
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'Urgent';

ALTER TABLE public.pnc_vehicles
  ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_seen TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

ALTER TABLE public.pnc_vehicles DROP CONSTRAINT IF EXISTS pnc_vehicles_status_check;

ALTER TABLE public.pnc_complaints
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS commune TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Général',
  ADD COLUMN IF NOT EXISTS details TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'Normale',
  ADD COLUMN IF NOT EXISTS attachment_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

ALTER TABLE public.pnc_complaints DROP CONSTRAINT IF EXISTS pnc_complaints_status_check;
ALTER TABLE public.pnc_complaints
  ADD CONSTRAINT pnc_complaints_status_check CHECK (status IN ('instruction', 'convoquee', 'traitee'));

ALTER TABLE public.pnc_summonses
  ADD COLUMN IF NOT EXISTS complaint_ref TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

ALTER TABLE public.pnc_summonses DROP CONSTRAINT IF EXISTS pnc_summonses_status_check;
ALTER TABLE public.pnc_summonses
  ADD CONSTRAINT pnc_summonses_status_check CHECK (status IN ('Notifiée', 'Confirmée', 'Honorée'));

DROP POLICY IF EXISTS pnc_summonses_update ON public.pnc_summonses;
CREATE POLICY pnc_summonses_update ON public.pnc_summonses
  FOR UPDATE USING (auth.uid() = created_by_uid OR public.is_pnc_admin())
  WITH CHECK (auth.uid() = created_by_uid OR public.is_pnc_admin());

DROP POLICY IF EXISTS pnc_summonses_delete ON public.pnc_summonses;
CREATE POLICY pnc_summonses_delete ON public.pnc_summonses
  FOR DELETE USING (auth.uid() = created_by_uid OR public.is_pnc_admin());

CREATE TABLE IF NOT EXISTS public.pnc_conversations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  commune TEXT NOT NULL DEFAULT 'Kinshasa',
  phone TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT 'Assistance citoyenne',
  status TEXT NOT NULL DEFAULT 'ouverte' CHECK (status IN ('ouverte', 'en_cours', 'resolue')),
  unread_count INTEGER NOT NULL DEFAULT 0,
  online BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.pnc_conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('citizen', 'operator')),
  sender_name TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  attachment_url TEXT NOT NULL DEFAULT '',
  time_label TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_citizen_reviews (
  id TEXT PRIMARY KEY,
  citizen TEXT NOT NULL,
  commune TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  response TEXT NOT NULL DEFAULT '',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_service_integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  organization TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  endpoint_hint TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'actif' CHECK (status IN ('actif', 'pause', 'attente')),
  can_publish_alerts BOOLEAN NOT NULL DEFAULT FALSE,
  can_receive_sos BOOLEAN NOT NULL DEFAULT TRUE,
  events_count INTEGER NOT NULL DEFAULT 0,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pnc_app_preferences (
  uid UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'fr-CD',
  timezone TEXT NOT NULL DEFAULT 'Africa/Kinshasa',
  default_province TEXT NOT NULL DEFAULT 'CD10',
  auto_archive_days INTEGER NOT NULL DEFAULT 30,
  mobile_preview_size TEXT NOT NULL DEFAULT 'standard',
  push_by_default BOOLEAN NOT NULL DEFAULT TRUE,
  sound_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  confirm_before_close BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pnc_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_citizen_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_service_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_app_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pnc_app_preferences_own ON public.pnc_app_preferences;
CREATE POLICY pnc_app_preferences_own ON public.pnc_app_preferences
  FOR ALL USING (auth.uid() = uid) WITH CHECK (auth.uid() = uid);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'pnc_conversations',
    'pnc_chat_messages',
    'pnc_citizen_reviews',
    'pnc_service_integrations'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_select', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_select', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_insert', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (auth.uid() = created_by_uid)',
      tbl || '_insert', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_update', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE USING (auth.uid() = created_by_uid OR public.is_pnc_admin()) WITH CHECK (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_update', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_delete', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE USING (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_delete', tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 6. PÔLE NATIONAL D'INTERCONNEXION SNICS (PNC – DGM – ANR – JUSTICE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.snics_criminal_dossiers (
  id TEXT PRIMARY KEY,
  national_file_number TEXT NOT NULL UNIQUE,
  last_name TEXT NOT NULL,
  post_name TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  birth_place TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT 'Congolaise (RDC)',
  photo_url TEXT NOT NULL DEFAULT '',
  aliases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  identity_docs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  procedure_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  judicial_status TEXT NOT NULL DEFAULT 'denonce' CHECK (
    judicial_status IN ('denonce', 'suspect', 'instruction', 'condamne', 'acquitte', 'classe_sans_suite', 'rehabilite')
  ),
  responsible_institution TEXT NOT NULL DEFAULT 'PNC' CHECK (
    responsible_institution IN ('PNC', 'DGM', 'ANR', 'Justice')
  ),
  history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidences_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_investigations (
  id TEXT PRIMARY KEY,
  dossier_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  opj_name TEXT NOT NULL,
  assigned_investigators_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  lead_institution TEXT NOT NULL DEFAULT 'PNC' CHECK (
    lead_institution IN ('PNC', 'DGM', 'ANR', 'Justice')
  ),
  partner_institutions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'Ouverte',
  opened_at TEXT NOT NULL,
  judicial_deadline TEXT NOT NULL DEFAULT '',
  closed_at TEXT NOT NULL DEFAULT '',
  timeline_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  partner_requests_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_warrants (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  warrant_type TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  issuing_authority TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Actif' CHECK (status IN ('Actif', 'Suspendu', 'Exécuté', 'Annulé')),
  diffusion_restrictions TEXT NOT NULL DEFAULT '',
  institution TEXT NOT NULL DEFAULT 'Justice' CHECK (institution IN ('PNC', 'DGM', 'ANR', 'Justice')),
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_convictions (
  id TEXT PRIMARY KEY,
  judgment_number TEXT NOT NULL,
  person_name TEXT NOT NULL,
  jurisdiction TEXT NOT NULL,
  offense_nature TEXT NOT NULL,
  conviction_date TEXT NOT NULL,
  sentence TEXT NOT NULL,
  appeal_status TEXT NOT NULL DEFAULT 'Définitif',
  current_situation TEXT NOT NULL DEFAULT 'En détention',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_unconfirmed_intel (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  source TEXT NOT NULL,
  received_date TEXT NOT NULL,
  subject_summary TEXT NOT NULL,
  reliability TEXT NOT NULL DEFAULT 'À corroborer',
  verification_status TEXT NOT NULL DEFAULT 'En vérification',
  decision_notes TEXT NOT NULL DEFAULT '',
  owner_institution TEXT NOT NULL DEFAULT 'ANR' CHECK (owner_institution IN ('PNC', 'DGM', 'ANR', 'Justice')),
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_border_checks (
  id TEXT PRIMARY KEY,
  document_number TEXT NOT NULL,
  document_type TEXT NOT NULL,
  holder_name TEXT NOT NULL,
  nationality TEXT NOT NULL DEFAULT '',
  border_post TEXT NOT NULL,
  document_authentic BOOLEAN NOT NULL DEFAULT TRUE,
  active_warrant_found BOOLEAN NOT NULL DEFAULT FALSE,
  exit_ban_active BOOLEAN NOT NULL DEFAULT FALSE,
  official_alert_active BOOLEAN NOT NULL DEFAULT FALSE,
  administrative_stay_ban BOOLEAN NOT NULL DEFAULT FALSE,
  lost_or_stolen_document BOOLEAN NOT NULL DEFAULT FALSE,
  issuing_reference TEXT NOT NULL DEFAULT '',
  human_verification_required BOOLEAN NOT NULL DEFAULT TRUE,
  verified_by_agent TEXT NOT NULL,
  decision_summary TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_exchanges (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  kind TEXT NOT NULL,
  from_institution TEXT NOT NULL CHECK (from_institution IN ('PNC', 'DGM', 'ANR', 'Justice')),
  to_institution TEXT NOT NULL CHECK (to_institution IN ('PNC', 'DGM', 'ANR', 'Justice')),
  subject TEXT NOT NULL,
  content TEXT NOT NULL,
  confidentiality TEXT NOT NULL DEFAULT 'Confidentiel',
  reliability_level TEXT NOT NULL DEFAULT 'Officiel provisoire',
  provenance TEXT NOT NULL DEFAULT '',
  reuse_conditions TEXT NOT NULL DEFAULT 'Usage strictement limité à la procédure visée',
  expires_at TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Validation requise',
  response_text TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  created_at_label TEXT NOT NULL DEFAULT '',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.snics_specialized_records (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (
    category IN (
      'imei_vole', 'document_falsifie', 'objet_saisi',
      'criminalistique', 'demande_judiciaire', 'cooperation_intl', 'archive_judiciaire'
    )
  ),
  reference TEXT NOT NULL,
  title TEXT NOT NULL,
  identifier TEXT NOT NULL DEFAULT '',
  institution TEXT NOT NULL DEFAULT 'PNC' CHECK (institution IN ('PNC', 'DGM', 'ANR', 'Justice')),
  status TEXT NOT NULL DEFAULT 'Enregistré',
  details TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Journal immuable SNICS (INSERT + SELECT uniquement, aucune modification ni suppression autorisée)
CREATE TABLE IF NOT EXISTS public.snics_access_audits (
  id TEXT PRIMARY KEY,
  timestamp_label TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  institution TEXT NOT NULL,
  access_level INTEGER NOT NULL CHECK (access_level BETWEEN 1 AND 5),
  action TEXT NOT NULL,
  target_ref TEXT NOT NULL DEFAULT '',
  justification TEXT NOT NULL,
  outcome TEXT NOT NULL,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.snics_criminal_dossiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_investigations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_warrants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_convictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_unconfirmed_intel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_border_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_specialized_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snics_access_audits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS snics_access_audits_select ON public.snics_access_audits;
CREATE POLICY snics_access_audits_select ON public.snics_access_audits
  FOR SELECT USING (auth.uid() = created_by_uid OR public.is_pnc_admin());

DROP POLICY IF EXISTS snics_access_audits_insert ON public.snics_access_audits;
CREATE POLICY snics_access_audits_insert ON public.snics_access_audits
  FOR INSERT WITH CHECK (auth.uid() = created_by_uid);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'snics_criminal_dossiers',
    'snics_investigations',
    'snics_warrants',
    'snics_convictions',
    'snics_unconfirmed_intel',
    'snics_border_checks',
    'snics_exchanges',
    'snics_specialized_records'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_select', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_select', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_insert', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (auth.uid() = created_by_uid)',
      tbl || '_insert', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_update', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE USING (auth.uid() = created_by_uid OR public.is_pnc_admin()) WITH CHECK (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_update', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_delete', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE USING (auth.uid() = created_by_uid OR public.is_pnc_admin())',
      tbl || '_delete', tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 7. SICS ADMIN (COMPTES INSTITUTIONNELS, LOGS DE CONNEXION, SAS ANR)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sics_managed_accounts (
  id TEXT PRIMARY KEY,
  login_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  grade TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  institution TEXT NOT NULL CHECK (institution IN ('PNC', 'DGM', 'ANR', 'SICS_ADMIN')),
  role TEXT NOT NULL DEFAULT 'operateur_communal'
    CHECK (role IN ('superviseur_national', 'commandement_provincial', 'operateur_communal')),
  access_level INTEGER NOT NULL DEFAULT 2 CHECK (access_level BETWEEN 1 AND 5),
  province_code TEXT NOT NULL DEFAULT 'CD10',
  commune_name TEXT NOT NULL DEFAULT 'Gombe',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
  profile_completed_at TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'SICS ADMIN',
  last_login_at TEXT NOT NULL DEFAULT '',
  created_by_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sics_managed_accounts ADD COLUMN IF NOT EXISTS grade TEXT NOT NULL DEFAULT '';
ALTER TABLE public.sics_managed_accounts ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.sics_managed_accounts ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.sics_managed_accounts ADD COLUMN IF NOT EXISTS profile_completed_at TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.pnc_mobile_citizens (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  province_code TEXT NOT NULL DEFAULT 'CD10',
  commune TEXT NOT NULL DEFAULT '',
  source_origin TEXT NOT NULL DEFAULT 'app_citoyen',
  registered_at TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sics_connection_logs (
  id TEXT PRIMARY KEY,
  timestamp_label TEXT NOT NULL,
  login_id TEXT NOT NULL,
  institution TEXT NOT NULL,
  portal_mode TEXT NOT NULL,
  event_type TEXT NOT NULL,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  detail TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sics_anr_secure_notes (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  declassified_summary TEXT NOT NULL,
  internal_source_ref TEXT NOT NULL DEFAULT '',
  reliability_level TEXT NOT NULL DEFAULT 'Corroboré',
  target_institution TEXT NOT NULL DEFAULT 'PNC' CHECK (target_institution IN ('PNC', 'DGM', 'Justice')),
  designated_investigator TEXT NOT NULL,
  expires_at TEXT NOT NULL DEFAULT '',
  single_read BOOLEAN NOT NULL DEFAULT TRUE,
  read_count INTEGER NOT NULL DEFAULT 0,
  locked BOOLEAN NOT NULL DEFAULT FALSE,
  prevent_print BOOLEAN NOT NULL DEFAULT TRUE,
  created_at_label TEXT NOT NULL DEFAULT '',
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sics_managed_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_mobile_citizens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sics_connection_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sics_anr_secure_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sics_managed_accounts_admin_all ON public.sics_managed_accounts;
CREATE POLICY sics_managed_accounts_admin_all ON public.sics_managed_accounts
  FOR ALL USING (public.is_pnc_admin() OR auth.uid() = created_by_uid)
  WITH CHECK (public.is_pnc_admin() OR auth.uid() = created_by_uid);

DROP POLICY IF EXISTS pnc_mobile_citizens_select ON public.pnc_mobile_citizens;
CREATE POLICY pnc_mobile_citizens_select ON public.pnc_mobile_citizens
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS pnc_mobile_citizens_insert ON public.pnc_mobile_citizens;
CREATE POLICY pnc_mobile_citizens_insert ON public.pnc_mobile_citizens
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS sics_connection_logs_admin_select ON public.sics_connection_logs;
CREATE POLICY sics_connection_logs_admin_select ON public.sics_connection_logs
  FOR SELECT USING (public.is_pnc_admin());

DROP POLICY IF EXISTS sics_connection_logs_insert ON public.sics_connection_logs;
CREATE POLICY sics_connection_logs_insert ON public.sics_connection_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS sics_anr_secure_notes_select ON public.sics_anr_secure_notes;
CREATE POLICY sics_anr_secure_notes_select ON public.sics_anr_secure_notes
  FOR SELECT USING (auth.uid() = created_by_uid OR public.is_pnc_admin());

DROP POLICY IF EXISTS sics_anr_secure_notes_insert ON public.sics_anr_secure_notes;
CREATE POLICY sics_anr_secure_notes_insert ON public.sics_anr_secure_notes
  FOR INSERT WITH CHECK (auth.uid() = created_by_uid);

DROP POLICY IF EXISTS sics_anr_secure_notes_update ON public.sics_anr_secure_notes;
CREATE POLICY sics_anr_secure_notes_update ON public.sics_anr_secure_notes
  FOR UPDATE USING (auth.uid() = created_by_uid OR public.is_pnc_admin())
  WITH CHECK (auth.uid() = created_by_uid OR public.is_pnc_admin());

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

COMMIT;
