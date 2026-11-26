-- ============================================================================
-- PNC ALERTE (RDC) — SCHÉMA POSTGIS DE PRODUCTION, TRIGGERS, RPC & RLS
-- Compatible PostgreSQL 15+ / PostGIS 3.3+ / Supabase
-- Couverture nationale : 26 Provinces de la République Démocratique du Congo
-- Système de coordonnées géographiques : WGS84 (EPSG:4326)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 0. EXTENSIONS REQUISES
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ----------------------------------------------------------------------------
-- 0b. FONCTION UTILITAIRE D'IDENTIFICATION UTILISATEUR (Supabase + PG 15+)
--     Retourne l'UUID de l'utilisateur authentifié depuis le JWT ou la session.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_sub TEXT;
BEGIN
  -- Support natif Supabase (request.jwt.claim.sub / request.jwt.claims) et PostgreSQL standard (app.current_user_id)
  v_sub := COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), ''),
    NULLIF(current_setting('app.current_user_id', true), '')
  );

  IF v_sub IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN v_sub::uuid;
EXCEPTION
  WHEN invalid_text_representation THEN
    RETURN NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. HIÉRARCHIE ADMINISTRATIVE NATIONALE (EPSG:4326, MultiPolygon + GIST)
--    Note métier : Les Zones de Santé (ADM3 OCHA) ne doivent JAMAIS être
--    stockées dans communes_secteurs.
-- ----------------------------------------------------------------------------

-- 1.1 Provinces (26 provinces de la RDC, codes P-Code ONU/HDX)
CREATE TABLE IF NOT EXISTS public.provinces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nom VARCHAR(120) NOT NULL,
  code_pcode VARCHAR(32) NOT NULL UNIQUE,
  chef_lieu VARCHAR(120),
  source_donnee VARCHAR(64) NOT NULL DEFAULT 'OCHA_HDX',
  geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_provinces_srid CHECK (ST_SRID(geom) = 4326 AND ST_IsValid(geom))
);

CREATE INDEX IF NOT EXISTS idx_provinces_geom
  ON public.provinces USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_provinces_pcode
  ON public.provinces (code_pcode);

-- 1.2 Villes et Territoires (rattachés à une province)
CREATE TABLE IF NOT EXISTS public.villes_territoires (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  province_id UUID NOT NULL REFERENCES public.provinces(id) ON DELETE RESTRICT,
  nom VARCHAR(150) NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('ville', 'territoire')),
  code_pcode VARCHAR(32) UNIQUE,
  source_donnee VARCHAR(64) NOT NULL DEFAULT 'OCHA_HDX',
  geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_vt_srid CHECK (ST_SRID(geom) = 4326 AND ST_IsValid(geom))
);

CREATE INDEX IF NOT EXISTS idx_vt_geom
  ON public.villes_territoires USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_vt_province_id
  ON public.villes_territoires (province_id);

-- 1.3 Communes, Secteurs et Chefferies (rattachés à ville_territoire_id)
CREATE TABLE IF NOT EXISTS public.communes_secteurs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ville_territoire_id UUID NOT NULL REFERENCES public.villes_territoires(id) ON DELETE RESTRICT,
  nom VARCHAR(150) NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('commune', 'secteur', 'chefferie')),
  code_pcode VARCHAR(32) UNIQUE,
  source_donnee VARCHAR(64) NOT NULL DEFAULT 'OCHA_HDX',
  geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_cs_srid CHECK (ST_SRID(geom) = 4326 AND ST_IsValid(geom))
);

CREATE INDEX IF NOT EXISTS idx_cs_geom
  ON public.communes_secteurs USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_cs_vt_id
  ON public.communes_secteurs (ville_territoire_id);

-- 1.4 Quartiers et Groupements (rattachés à commune_secteur_id)
CREATE TABLE IF NOT EXISTS public.quartiers_groupements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  commune_secteur_id UUID NOT NULL REFERENCES public.communes_secteurs(id) ON DELETE RESTRICT,
  nom VARCHAR(150) NOT NULL,
  type VARCHAR(24) NOT NULL DEFAULT 'quartier' CHECK (type IN ('quartier', 'groupement', 'localite')),
  code_pcode VARCHAR(32) UNIQUE,
  source_donnee VARCHAR(64) NOT NULL DEFAULT 'GRID3',
  geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_qg_srid CHECK (ST_SRID(geom) = 4326 AND ST_IsValid(geom))
);

CREATE INDEX IF NOT EXISTS idx_qg_geom
  ON public.quartiers_groupements USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_qg_cs_id
  ON public.quartiers_groupements (commune_secteur_id);

-- ----------------------------------------------------------------------------
-- 2. INFRASTRUCTURES (Commissariats, Hôpitaux, Centres de santé, Pompiers)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.infrastructures (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nom VARCHAR(200) NOT NULL,
  categorie VARCHAR(64) NOT NULL CHECK (
    categorie IN (
      'commissariat',
      'hopital',
      'centre_sante',
      'pompiers',
      'protection_civile',
      'ambulance'
    )
  ),
  sous_categorie VARCHAR(100),
  telephone_urgence VARCHAR(64),
  adresse TEXT,
  commune_id UUID REFERENCES public.communes_secteurs(id) ON DELETE SET NULL,
  province_id UUID REFERENCES public.provinces(id) ON DELETE SET NULL,
  external_source_id VARCHAR(128),
  geom GEOMETRY(Point, 4326) NOT NULL,
  source_donnee VARCHAR(32) NOT NULL CHECK (source_donnee IN ('GRID3', 'OSM', 'PNC_OFFICIEL')),
  statut_validation VARCHAR(20) NOT NULL DEFAULT 'a_verifier'
    CHECK (statut_validation IN ('a_verifier', 'verifie', 'desactive')),
  date_verification TIMESTAMPTZ,
  verified_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Rejet strict des points (0,0) et coordonnées hors emprise nationale RDC
  CONSTRAINT chk_infra_bounds_drc CHECK (
    ST_SRID(geom) = 4326
    AND ST_X(geom) BETWEEN 12.0 AND 31.5
    AND ST_Y(geom) BETWEEN -13.5 AND 5.5
    AND NOT (ST_X(geom) = 0 AND ST_Y(geom) = 0)
  ),
  -- Garde-fou : un point OSM non validé ne doit pas porter de numéro d'urgence non vérifié
  CONSTRAINT chk_infra_osm_phone CHECK (
    NOT (source_donnee = 'OSM' AND statut_validation = 'a_verifier' AND telephone_urgence IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_infrastructures_geom
  ON public.infrastructures USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_infrastructures_geog
  ON public.infrastructures USING GIST ((geom::geography));

-- Index partiel optimisé pour le routage KNN vers les commissariats vérifiés uniquement
CREATE INDEX IF NOT EXISTS idx_infrastructures_commissariats_verifies
  ON public.infrastructures USING GIST (geom)
  WHERE statut_validation = 'verifie' AND categorie = 'commissariat';

CREATE INDEX IF NOT EXISTS idx_infrastructures_commune_statut
  ON public.infrastructures (commune_id, statut_validation, categorie);

CREATE INDEX IF NOT EXISTS idx_infrastructures_nom_trgm
  ON public.infrastructures USING GIN (nom gin_trgm_ops);

CREATE UNIQUE INDEX IF NOT EXISTS uq_infrastructures_source_ext
  ON public.infrastructures (source_donnee, external_source_id)
  WHERE external_source_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. AGENTS PNC (Référentiel d'habilitation territoriale pour RLS & API)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pnc_agents (
  id UUID PRIMARY KEY, -- Correspond à auth.uid() / sub JWT
  matricule VARCHAR(64) NOT NULL UNIQUE,
  nom_complet VARCHAR(160) NOT NULL,
  grade VARCHAR(64) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'agent_commissariat'
    CHECK (role IN ('agent_commissariat', 'commandement_provincial', 'superviseur_national')),
  province_id UUID REFERENCES public.provinces(id) ON DELETE SET NULL,
  commune_id UUID REFERENCES public.communes_secteurs(id) ON DELETE SET NULL,
  commissariat_id UUID REFERENCES public.infrastructures(id) ON DELETE SET NULL,
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pnc_agents_zone
  ON public.pnc_agents (province_id, commune_id, commissariat_id)
  WHERE actif = TRUE;

-- ----------------------------------------------------------------------------
-- 4. TABLE DES ALERTES CITOYENNES (Idempotence via UUID généré par le mobile)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alertes (
  id UUID PRIMARY KEY, -- UUID v4 généré côté application mobile pour idempotence hors-ligne
  citoyen_id UUID NOT NULL,
  type_incident VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  niveau_urgence VARCHAR(20) NOT NULL
    CHECK (niveau_urgence IN ('faible', 'moyen', 'eleve', 'critique')),
  geom GEOMETRY(Point, 4326) NOT NULL,
  commune_detectee_id UUID REFERENCES public.communes_secteurs(id) ON DELETE SET NULL,
  commissariat_assigne_id UUID REFERENCES public.infrastructures(id) ON DELETE SET NULL,
  statut VARCHAR(24) NOT NULL DEFAULT 'en_attente'
    CHECK (statut IN ('en_attente', 'pris_en_charge', 'resolu', 'fausse_alerte')),
  medias_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_agent_id UUID REFERENCES public.pnc_agents(id) ON DELETE SET NULL,
  commentaire_agent TEXT,
  created_at_device TIMESTAMPTZ NOT NULL,
  created_at_server TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_alertes_bounds_drc CHECK (
    ST_SRID(geom) = 4326
    AND ST_X(geom) BETWEEN 12.0 AND 31.5
    AND ST_Y(geom) BETWEEN -13.5 AND 5.5
    AND NOT (ST_X(geom) = 0 AND ST_Y(geom) = 0)
  ),
  CONSTRAINT chk_alertes_medias_array CHECK (jsonb_typeof(medias_urls) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_alertes_geom
  ON public.alertes USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_alertes_citoyen
  ON public.alertes (citoyen_id, created_at_server DESC);

CREATE INDEX IF NOT EXISTS idx_alertes_commune_statut
  ON public.alertes (commune_detectee_id, statut, created_at_server DESC);

CREATE INDEX IF NOT EXISTS idx_alertes_commissariat_statut
  ON public.alertes (commissariat_assigne_id, statut, created_at_server DESC);

-- Journal d'audit immuable des transitions de statut
CREATE TABLE IF NOT EXISTS public.alerte_historique_statuts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  alerte_id UUID NOT NULL REFERENCES public.alertes(id) ON DELETE CASCADE,
  ancien_statut VARCHAR(24) NOT NULL,
  nouveau_statut VARCHAR(24) NOT NULL,
  agent_id UUID REFERENCES public.pnc_agents(id) ON DELETE SET NULL,
  commentaire TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerte_hist_alerte_id
  ON public.alerte_historique_statuts (alerte_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. FONCTIONS SQL SPATIALES (TRIGGERS & RPC)
-- ----------------------------------------------------------------------------

-- 5.1 Trigger before_insert_alerte :
--     - Force le SRID 4326 et verrouille le statut initial à 'en_attente'
--     - Détecte automatiquement la commune/secteur via ST_Contains
--     - Assigne le commissariat vérifié le plus proche via opérateur KNN (<->)
CREATE OR REPLACE FUNCTION public.fn_before_insert_alerte()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_commune_id UUID;
  v_commissariat_id UUID;
BEGIN
  -- Normalisation du SRID
  IF ST_SRID(NEW.geom) = 0 THEN
    NEW.geom := ST_SetSRID(NEW.geom, 4326);
  ELSIF ST_SRID(NEW.geom) <> 4326 THEN
    NEW.geom := ST_Transform(NEW.geom, 4326);
  END IF;

  -- Verrouillage de l'état initial côté serveur
  NEW.statut := 'en_attente';
  NEW.created_at_server := NOW();
  NEW.updated_at := NOW();

  -- 1) Détection spatiale de la commune / secteur / chefferie contenant le point GPS
  SELECT c.id
    INTO v_commune_id
    FROM public.communes_secteurs c
   WHERE ST_Contains(c.geom, NEW.geom)
   LIMIT 1;

  NEW.commune_detectee_id := v_commune_id;

  -- 2) Assignation du commissariat vérifié le plus proche (index GIST KNN <->)
  --    On exclut explicitement les points 'OSM' non validés ('a_verifier') et 'desactive'.
  SELECT i.id
    INTO v_commissariat_id
    FROM public.infrastructures i
   WHERE i.categorie = 'commissariat'
     AND i.statut_validation = 'verifie'
   ORDER BY i.geom <-> NEW.geom
   LIMIT 1;

  NEW.commissariat_assigne_id := v_commissariat_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS before_insert_alerte ON public.alertes;
CREATE TRIGGER before_insert_alerte
  BEFORE INSERT ON public.alertes
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_before_insert_alerte();

-- 5.2 Trigger de notification temps réel PostgreSQL LISTEN/NOTIFY lors du changement de statut
CREATE OR REPLACE FUNCTION public.fn_after_update_alerte_statut()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.statut IS DISTINCT FROM OLD.statut THEN
    NEW.updated_at := NOW();
    PERFORM pg_notify(
      'alerte_statut_changed',
      json_build_object(
        'alerte_id', NEW.id,
        'citoyen_id', NEW.citoyen_id,
        'ancien_statut', OLD.statut,
        'nouveau_statut', NEW.statut,
        'commissariat_assigne_id', NEW.commissariat_assigne_id,
        'updated_at', NEW.updated_at
      )::text
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_before_update_alerte_notify ON public.alertes;
CREATE TRIGGER trg_before_update_alerte_notify
  BEFORE UPDATE ON public.alertes
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_after_update_alerte_statut();

-- 5.3 RPC get_secours_proches :
--     Retourne uniquement les commissariats, hôpitaux, centres de santé, pompiers
--     et services de secours au statut 'verifie', triés par distance exacte (en mètres).
CREATE OR REPLACE FUNCTION public.get_secours_proches(
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  rayon_metres INT DEFAULT 10000
)
RETURNS TABLE (
  id UUID,
  nom VARCHAR(200),
  categorie VARCHAR(64),
  sous_categorie VARCHAR(100),
  telephone_urgence VARCHAR(64),
  adresse TEXT,
  commune_id UUID,
  commune_nom VARCHAR(150),
  source_donnee VARCHAR(32),
  date_verification TIMESTAMPTZ,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_metres DOUBLE PRECISION
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_point GEOMETRY(Point, 4326);
  v_rayon INT;
BEGIN
  -- Validation stricte des coordonnées dans l'emprise RDC
  IF lat IS NULL OR lon IS NULL OR (lat = 0 AND lon = 0)
     OR lon < 12.0 OR lon > 31.5 OR lat < -13.5 OR lat > 5.5 THEN
    RAISE EXCEPTION 'Coordonnées GPS invalides ou hors territoire de la RDC (lat=%, lon=%)', lat, lon
      USING ERRCODE = '22023';
  END IF;

  -- Plafonnement défensif du rayon de recherche (100m à 100km)
  v_rayon := LEAST(GREATEST(COALESCE(rayon_metres, 10000), 100), 100000);
  v_point := ST_SetSRID(ST_MakePoint(lon, lat), 4326);

  RETURN QUERY
  SELECT
    i.id,
    i.nom,
    i.categorie,
    i.sous_categorie,
    i.telephone_urgence,
    i.adresse,
    i.commune_id,
    c.nom AS commune_nom,
    i.source_donnee,
    i.date_verification,
    ST_Y(i.geom)::DOUBLE PRECISION AS latitude,
    ST_X(i.geom)::DOUBLE PRECISION AS longitude,
    ROUND(ST_Distance(i.geom::geography, v_point::geography)::numeric, 2)::DOUBLE PRECISION AS distance_metres
  FROM public.infrastructures i
  LEFT JOIN public.communes_secteurs c ON c.id = i.commune_id
  WHERE i.statut_validation = 'verifie'
    AND i.categorie IN ('commissariat', 'hopital', 'centre_sante', 'pompiers', 'protection_civile', 'ambulance')
    AND ST_DWithin(i.geom::geography, v_point::geography, v_rayon)
  ORDER BY distance_metres ASC
  LIMIT 50;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. SÉCURITÉ — ROW LEVEL SECURITY (RLS) & CONTRÔLE D'ACCÈS STRICT
-- ----------------------------------------------------------------------------

-- Activation du RLS sur toutes les tables
ALTER TABLE public.provinces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.villes_territoires ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communes_secteurs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quartiers_groupements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.infrastructures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pnc_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alertes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerte_historique_statuts ENABLE ROW LEVEL SECURITY;

-- 6.1 Référentiel administratif : lecture publique autorisée (menus mobile), écriture admin/service uniquement
DROP POLICY IF EXISTS p_provinces_select ON public.provinces;
CREATE POLICY p_provinces_select ON public.provinces
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS p_vt_select ON public.villes_territoires;
CREATE POLICY p_vt_select ON public.villes_territoires
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS p_cs_select ON public.communes_secteurs;
CREATE POLICY p_cs_select ON public.communes_secteurs
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS p_qg_select ON public.quartiers_groupements;
CREATE POLICY p_qg_select ON public.quartiers_groupements
  FOR SELECT USING (TRUE);

-- 6.2 Infrastructures :
--     - Seules les infrastructures vérifiées sont visibles par le public / les citoyens.
--     - Les agents PNC actifs peuvent consulter toutes les fiches de leur zone pour validation.
DROP POLICY IF EXISTS p_infra_select_verifie_ou_agent ON public.infrastructures;
CREATE POLICY p_infra_select_verifie_ou_agent ON public.infrastructures
  FOR SELECT USING (
    statut_validation = 'verifie'
    OR EXISTS (
      SELECT 1
        FROM public.pnc_agents ag
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND (
           ag.role = 'superviseur_national'
           OR ag.province_id = infrastructures.province_id
           OR ag.commune_id = infrastructures.commune_id
         )
    )
  );

DROP POLICY IF EXISTS p_infra_admin_write ON public.infrastructures;
CREATE POLICY p_infra_admin_write ON public.infrastructures
  FOR ALL USING (
    EXISTS (
      SELECT 1
        FROM public.pnc_agents ag
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND ag.role IN ('superviseur_national', 'commandement_provincial')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
        FROM public.pnc_agents ag
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND ag.role IN ('superviseur_national', 'commandement_provincial')
    )
  );

-- 6.3 Agents PNC : un agent ne lit que sa propre fiche (ou superviseur national)
DROP POLICY IF EXISTS p_agents_select_self ON public.pnc_agents;
CREATE POLICY p_agents_select_self ON public.pnc_agents
  FOR SELECT USING (
    id = public.app_current_user_id()
    OR EXISTS (
      SELECT 1 FROM public.pnc_agents ag
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND ag.role = 'superviseur_national'
    )
  );

-- 6.4 ALERTES : Isolation stricte — Les coordonnées GPS ne sont JAMAIS publiques.
--     Révocation explicite de tout privilège anonyme sur la table alertes.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.alertes FROM anon;
    REVOKE ALL ON TABLE public.alerte_historique_statuts FROM anon;
  END IF;
END $$;

-- Politique Citoyen (Création) : uniquement pour son propre citoyen_id, statut initial 'en_attente'
DROP POLICY IF EXISTS p_alertes_citoyen_insert ON public.alertes;
CREATE POLICY p_alertes_citoyen_insert ON public.alertes
  FOR INSERT
  WITH CHECK (
    public.app_current_user_id() IS NOT NULL
    AND citoyen_id = public.app_current_user_id()
    AND statut = 'en_attente'
    AND assigned_agent_id IS NULL
  );

-- Politique Citoyen (Lecture) : un citoyen ne peut lire QUE ses propres alertes
DROP POLICY IF EXISTS p_alertes_citoyen_select ON public.alertes;
CREATE POLICY p_alertes_citoyen_select ON public.alertes
  FOR SELECT
  USING (
    public.app_current_user_id() IS NOT NULL
    AND citoyen_id = public.app_current_user_id()
  );

-- Politique Agent PNC (Lecture territoriale) :
-- Un agent authentifié et actif ne lit QUE les alertes de sa commune,
-- de son commissariat assigné, ou de sa province (si commandement provincial).
DROP POLICY IF EXISTS p_alertes_agent_select ON public.alertes;
CREATE POLICY p_alertes_agent_select ON public.alertes
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
        FROM public.pnc_agents ag
        LEFT JOIN public.communes_secteurs cs ON cs.id = alertes.commune_detectee_id
        LEFT JOIN public.villes_territoires vt ON vt.id = cs.ville_territoire_id
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND (
           ag.role = 'superviseur_national'
           OR (ag.commissariat_id IS NOT NULL AND ag.commissariat_id = alertes.commissariat_assigne_id)
           OR (ag.commune_id IS NOT NULL AND ag.commune_id = alertes.commune_detectee_id)
           OR (
             ag.role = 'commandement_provincial'
             AND ag.province_id IS NOT NULL
             AND vt.province_id = ag.province_id
           )
         )
    )
  );

-- Politique Agent PNC (Mise à jour du statut dans sa zone territoriale) :
DROP POLICY IF EXISTS p_alertes_agent_update ON public.alertes;
CREATE POLICY p_alertes_agent_update ON public.alertes
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
        FROM public.pnc_agents ag
        LEFT JOIN public.communes_secteurs cs ON cs.id = alertes.commune_detectee_id
        LEFT JOIN public.villes_territoires vt ON vt.id = cs.ville_territoire_id
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND (
           ag.role = 'superviseur_national'
           OR (ag.commissariat_id IS NOT NULL AND ag.commissariat_id = alertes.commissariat_assigne_id)
           OR (ag.commune_id IS NOT NULL AND ag.commune_id = alertes.commune_detectee_id)
           OR (
             ag.role = 'commandement_provincial'
             AND ag.province_id IS NOT NULL
             AND vt.province_id = ag.province_id
           )
         )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
        FROM public.pnc_agents ag
        LEFT JOIN public.communes_secteurs cs ON cs.id = alertes.commune_detectee_id
        LEFT JOIN public.villes_territoires vt ON vt.id = cs.ville_territoire_id
       WHERE ag.id = public.app_current_user_id()
         AND ag.actif = TRUE
         AND (
           ag.role = 'superviseur_national'
           OR (ag.commissariat_id IS NOT NULL AND ag.commissariat_id = alertes.commissariat_assigne_id)
           OR (ag.commune_id IS NOT NULL AND ag.commune_id = alertes.commune_detectee_id)
           OR (
             ag.role = 'commandement_provincial'
             AND ag.province_id IS NOT NULL
             AND vt.province_id = ag.province_id
           )
         )
    )
  );

-- Politique Historique statuts : lisible par le citoyen propriétaire ou l'agent de la zone
DROP POLICY IF EXISTS p_hist_select ON public.alerte_historique_statuts;
CREATE POLICY p_hist_select ON public.alerte_historique_statuts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
        FROM public.alertes a
       WHERE a.id = alerte_historique_statuts.alerte_id
         AND (
           a.citoyen_id = public.app_current_user_id()
           OR EXISTS (
             SELECT 1
               FROM public.pnc_agents ag
               LEFT JOIN public.communes_secteurs cs ON cs.id = a.commune_detectee_id
               LEFT JOIN public.villes_territoires vt ON vt.id = cs.ville_territoire_id
              WHERE ag.id = public.app_current_user_id()
                AND ag.actif = TRUE
                AND (
                  ag.role = 'superviseur_national'
                  OR ag.commissariat_id = a.commissariat_assigne_id
                  OR ag.commune_id = a.commune_detectee_id
                  OR (ag.role = 'commandement_provincial' AND vt.province_id = ag.province_id)
                )
           )
         )
    )
  );

COMMIT;
