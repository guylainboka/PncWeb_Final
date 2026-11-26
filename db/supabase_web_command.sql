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

COMMIT;
