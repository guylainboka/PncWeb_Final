-- ============================================================================
-- PNC ALERTE — RÉFÉRENTIEL GÉOGRAPHIQUE ET OPÉRATIONNEL NATIONAL (RDC)
-- Schéma PostgreSQL 16 + PostGIS + pg_trgm + pgRouting
-- Couverture : 26 Provinces de la République Démocratique du Congo
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. ÉNUMÉRATIONS MÉTIER
-- ----------------------------------------------------------------------------
CREATE TYPE admin_level_enum AS ENUM (
  'pays',
  'province',
  'ville',
  'territoire',
  'commune',
  'secteur',
  'chefferie',
  'quartier',
  'groupement',
  'village'
);

CREATE TYPE health_level_enum AS ENUM (
  'zone_sante',
  'aire_sante'
);

CREATE TYPE verification_status_enum AS ENUM (
  'a_verifier',
  'verifie',
  'desactive'
);

CREATE TYPE data_origin_enum AS ENUM (
  'officiel_pnc',
  'institutionnel',
  'communautaire_osm',
  'terrain'
);

CREATE TYPE import_format_enum AS ENUM (
  'CSV',
  'GeoJSON',
  'Shapefile',
  'GeoPackage',
  'OSM_PBF',
  'ArcGIS_REST',
  'GeoTIFF'
);

-- ----------------------------------------------------------------------------
-- 2. CATALOGUE DES SOURCES, LICENCES ET JOURNAL DES IMPORTATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  provider VARCHAR(255) NOT NULL,
  source_url TEXT NOT NULL,
  license_code VARCHAR(64) NOT NULL,
  attribution_text TEXT NOT NULL,
  requires_share_alike BOOLEAN NOT NULL DEFAULT FALSE,
  allows_redistribution BOOLEAN NOT NULL DEFAULT TRUE,
  is_official_default BOOLEAN NOT NULL DEFAULT FALSE,
  refresh_interval_days INTEGER NOT NULL DEFAULT 30,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO data_sources (
  code, name, provider, source_url, license_code, attribution_text,
  requires_share_alike, allows_redistribution, is_official_default, refresh_interval_days
) VALUES
  ('UN_GEOSPATIAL', 'ONU Geospatial — COD DRC', 'United Nations Geospatial Information Section',
   'https://www.un.org/geospatial/en/data/cod', 'UN-NON-COMMERCIAL',
   'United Nations Geospatial Information Section (usage non commercial, mention frontières requise)',
   FALSE, FALSE, TRUE, 180),
  ('OCHA_COD_AB', 'OCHA / HDX — COD-AB RDC (ADM0-ADM3)', 'UNOCHA / Référentiel Géographique Commun',
   'https://data.humdata.org/dataset/cod-ab-cod', 'CC-BY-4.0',
   'OCHA DRC / Référentiel Géographique Commun (CC BY 4.0)',
   FALSE, TRUE, TRUE, 90),
  ('GRID3_CORE', 'GRID3 — Couches RDC (Localités, Limites, Écoles)', 'CIESIN Columbia University / GRID3',
   'https://grid3.org/geospatial-data-drc', 'CC-BY-4.0',
   'GRID3, CIESIN Columbia University & Ministères RDC (CC BY 4.0)',
   FALSE, TRUE, TRUE, 90),
  ('GRID3_HF_V9', 'GRID3 COD Health Facilities v9.0', 'GRID3 / Ministère de la Santé Publique RDC',
   'https://services3.arcgis.com/BU6Aadhn6tbBEdyk/ArcGIS/rest/services/GRID3_COD_health_facilities_v9_0/FeatureServer', 'CC-BY-4.0',
   'GRID3 / Ministère de la Santé Publique RDC (CC BY 4.0)',
   FALSE, TRUE, TRUE, 60),
  ('OSM_GEOFABRIK', 'Geofabrik RDC — OpenStreetMap', 'OpenStreetMap Contributors / Geofabrik',
   'https://download.geofabrik.de/africa/congo-democratic-republic/', 'ODbL-1.0',
   '© OpenStreetMap contributors (ODbL 1.0)',
   TRUE, TRUE, FALSE, 7),
  ('WORLDPOP_WOPR', 'WorldPop Open Population Repository (RDC)', 'WorldPop — University of Southampton',
   'https://wopr.worldpop.org/', 'CC-BY-4.0',
   'WorldPop, University of Southampton (CC BY 4.0)',
   FALSE, TRUE, TRUE, 365),
  ('WB_ROADS', 'Banque mondiale — Congo, Dem. Rep. Roads', 'World Bank / AICD / Office des Routes',
   'https://datacatalog.worldbank.org/search/dataset/0040251/congo-dem-rep-roads', 'CC-BY-4.0',
   'World Bank / AICD / Office National des Routes (CC BY 4.0)',
   FALSE, TRUE, TRUE, 365),
  ('PNC_INTERNE', 'Répertoire Opérationnel Interne PNC', 'Police Nationale Congolaise',
   'https://pnc.cd', 'INTERNE-PNC',
   'Police Nationale Congolaise — Référentiel certifié',
   FALSE, FALSE, TRUE, 1)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE RESTRICT,
  dataset_version VARCHAR(64),
  file_name VARCHAR(255) NOT NULL,
  file_format import_format_enum NOT NULL,
  checksum_sha256 CHAR(64),
  imported_by VARCHAR(128) NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  records_read INTEGER NOT NULL DEFAULT 0,
  records_inserted INTEGER NOT NULL DEFAULT 0,
  records_updated INTEGER NOT NULL DEFAULT 0,
  records_flagged_duplicate INTEGER NOT NULL DEFAULT 0,
  records_rejected INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  error_log JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- ----------------------------------------------------------------------------
-- 3. DÉCOUPAGE ADMINISTRATIF HIÉRARCHIQUE (26 PROVINCES -> VILLAGES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES admin_divisions(id) ON DELETE RESTRICT,
  province_id UUID REFERENCES admin_divisions(id) ON DELETE RESTRICT,
  level admin_level_enum NOT NULL,
  name VARCHAR(255) NOT NULL,
  normalized_name VARCHAR(255) NOT NULL,
  pcode VARCHAR(64) UNIQUE,
  external_id VARCHAR(128),
  geom GEOMETRY(MultiPolygon, 4326),
  centroid GEOMETRY(Point, 4326),
  source_id UUID NOT NULL REFERENCES data_sources(id),
  import_batch_id UUID REFERENCES import_batches(id),
  verification_status verification_status_enum NOT NULL DEFAULT 'a_verifier',
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_admin_centroid_drc CHECK (
    centroid IS NULL OR (
      ST_X(centroid) BETWEEN 12.0 AND 31.5 AND
      ST_Y(centroid) BETWEEN -13.5 AND 5.5
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_admin_geom ON admin_divisions USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_admin_centroid ON admin_divisions USING GIST (centroid);
CREATE INDEX IF NOT EXISTS idx_admin_parent ON admin_divisions (parent_id);
CREATE INDEX IF NOT EXISTS idx_admin_province ON admin_divisions (province_id);
CREATE INDEX IF NOT EXISTS idx_admin_name_trgm ON admin_divisions USING GIN (normalized_name gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- 4. DÉCOUPAGE SANITAIRE DISTINCT (ZONES DE SANTÉ & AIRES DE SANTÉ)
--    Règle absolue : ne jamais confondre Zone de Santé et Commune/Quartier.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS health_divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES health_divisions(id) ON DELETE RESTRICT,
  province_id UUID NOT NULL REFERENCES admin_divisions(id),
  level health_level_enum NOT NULL,
  name VARCHAR(255) NOT NULL,
  dhis2_uid VARCHAR(64) UNIQUE,
  pcode_sante VARCHAR(64),
  geom GEOMETRY(MultiPolygon, 4326),
  centroid GEOMETRY(Point, 4326),
  source_id UUID NOT NULL REFERENCES data_sources(id),
  import_batch_id UUID REFERENCES import_batches(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_health_geom ON health_divisions USING GIST (geom);

CREATE TABLE IF NOT EXISTS health_admin_crosswalk (
  health_division_id UUID NOT NULL REFERENCES health_divisions(id) ON DELETE CASCADE,
  admin_division_id UUID NOT NULL REFERENCES admin_divisions(id) ON DELETE CASCADE,
  overlap_ratio NUMERIC(5, 4) NOT NULL DEFAULT 0,
  PRIMARY KEY (health_division_id, admin_division_id)
);

CREATE TABLE IF NOT EXISTS settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id VARCHAR(128),
  name VARCHAR(255) NOT NULL,
  settlement_type VARCHAR(64) NOT NULL,
  province_id UUID NOT NULL REFERENCES admin_divisions(id),
  admin_division_id UUID REFERENCES admin_divisions(id),
  point_geom GEOMETRY(Point, 4326) NOT NULL,
  extent_geom GEOMETRY(MultiPolygon, 4326),
  population_est INTEGER,
  source_id UUID NOT NULL REFERENCES data_sources(id),
  import_batch_id UUID REFERENCES import_batches(id),
  CONSTRAINT chk_settlement_drc CHECK (
    ST_X(point_geom) BETWEEN 12.0 AND 31.5 AND
    ST_Y(point_geom) BETWEEN -13.5 AND 5.5
  )
);

CREATE INDEX IF NOT EXISTS idx_settlements_pt ON settlements USING GIST (point_geom);

-- ----------------------------------------------------------------------------
-- 5. RÉPERTOIRE DES INFRASTRUCTURES & VALIDATION ADMINISTRATIVE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facility_categories (
  id SERIAL PRIMARY KEY,
  code VARCHAR(64) UNIQUE NOT NULL,
  label_fr VARCHAR(128) NOT NULL,
  requires_admin_validation BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO facility_categories (code, label_fr, requires_admin_validation) VALUES
  ('commissariat_police', 'Commissariats et postes de police', TRUE),
  ('hopital_sante', 'Hôpitaux et centres de santé', TRUE),
  ('ambulance', 'Services d''ambulance', TRUE),
  ('pompiers', 'Casernes de pompiers', TRUE),
  ('protection_civile', 'Services de protection civile', TRUE),
  ('ecole_universite', 'Écoles et universités', FALSE),
  ('marche_commerce', 'Marchés et centres commerciaux', FALSE),
  ('route_pont_carrefour', 'Routes, avenues, ponts et carrefours', FALSE),
  ('batiment_administratif', 'Bâtiments administratifs', TRUE),
  ('transport', 'Gares, ports et aéroports', TRUE)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_source_id VARCHAR(128),
  name VARCHAR(255) NOT NULL,
  normalized_name VARCHAR(255) NOT NULL,
  category_id INTEGER NOT NULL REFERENCES facility_categories(id),
  sub_type VARCHAR(128),
  province_id UUID NOT NULL REFERENCES admin_divisions(id),
  city_or_territory_id UUID REFERENCES admin_divisions(id),
  commune_or_sector_id UUID REFERENCES admin_divisions(id),
  quarter_or_village_id UUID REFERENCES admin_divisions(id),
  health_division_id UUID REFERENCES health_divisions(id),
  address TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
  ) STORED,
  source_id UUID NOT NULL REFERENCES data_sources(id),
  import_batch_id UUID REFERENCES import_batches(id),
  origin_type data_origin_enum NOT NULL DEFAULT 'communautaire_osm',
  is_official_pnc BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status verification_status_enum NOT NULL DEFAULT 'a_verifier',
  phone_number VARCHAR(64),
  verified_by VARCHAR(128),
  last_verified_at TIMESTAMPTZ,
  raw_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Contrainte géographique RDC : rejet automatique des coordonnées (0,0) ou hors RDC
  CONSTRAINT chk_facility_coords_drc CHECK (
    longitude BETWEEN 12.0 AND 31.5 AND
    latitude BETWEEN -13.5 AND 5.5 AND
    NOT (longitude = 0 AND latitude = 0)
  ),
  -- Garde réglementaire : une donnée OSM brute ne peut jamais être marquée officielle PNC
  -- tant qu'elle n'a pas été vérifiée par un administrateur.
  CONSTRAINT chk_osm_not_official CHECK (
    NOT (origin_type = 'communautaire_osm' AND verification_status = 'a_verifier' AND is_official_pnc = TRUE)
  )
);

CREATE INDEX IF NOT EXISTS idx_facilities_geom ON facilities USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_facilities_province ON facilities (province_id);
CREATE INDEX IF NOT EXISTS idx_facilities_status ON facilities (verification_status);
CREATE INDEX IF NOT EXISTS idx_facilities_name_trgm ON facilities USING GIN (normalized_name gin_trgm_ops);
CREATE UNIQUE INDEX IF NOT EXISTS uq_facilities_source_ext
  ON facilities (source_id, external_source_id)
  WHERE external_source_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS facility_validation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  previous_status verification_status_enum,
  new_status verification_status_enum NOT NULL,
  changed_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason TEXT,
  reviewer_id VARCHAR(128) NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS facility_duplicate_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_a_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  facility_b_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  distance_meters DOUBLE PRECISION NOT NULL,
  name_similarity NUMERIC(4, 3) NOT NULL,
  resolution_status VARCHAR(32) NOT NULL DEFAULT 'pending',
  resolved_by VARCHAR(128),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT chk_distinct_pair CHECK (facility_a_id < facility_b_id)
);

-- Fonction de détection automatique des doublons (< 120m et similarité trigramme >= 0.55)
CREATE OR REPLACE FUNCTION detect_facility_duplicates(p_max_dist_m DOUBLE PRECISION DEFAULT 120)
RETURNS INTEGER AS $$
DECLARE
  inserted_count INTEGER;
BEGIN
  INSERT INTO facility_duplicate_candidates (
    facility_a_id, facility_b_id, distance_meters, name_similarity
  )
  SELECT
    LEAST(a.id, b.id),
    GREATEST(a.id, b.id),
    ST_Distance(a.geom::geography, b.geom::geography),
    ROUND(similarity(a.normalized_name, b.normalized_name)::numeric, 3)
  FROM facilities a
  JOIN facilities b
    ON a.id < b.id
   AND a.category_id = b.category_id
   AND ST_DWithin(a.geom::geography, b.geom::geography, p_max_dist_m)
   AND similarity(a.normalized_name, b.normalized_name) >= 0.55
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 6. RÉSEAU ROUTIER, POPULATION ET ALERTES OPÉRATIONNELLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS road_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id VARCHAR(128),
  source_id UUID NOT NULL REFERENCES data_sources(id),
  import_batch_id UUID REFERENCES import_batches(id),
  province_id UUID REFERENCES admin_divisions(id),
  name VARCHAR(255),
  road_class VARCHAR(64) NOT NULL,
  surface VARCHAR(64),
  is_bridge BOOLEAN NOT NULL DEFAULT FALSE,
  oneway BOOLEAN NOT NULL DEFAULT FALSE,
  length_meters DOUBLE PRECISION,
  source_node BIGINT,
  target_node BIGINT,
  cost DOUBLE PRECISION,
  geom GEOMETRY(LineString, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_roads_geom ON road_segments USING GIST (geom);

CREATE TABLE IF NOT EXISTS population_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_division_id UUID REFERENCES admin_divisions(id),
  health_division_id UUID REFERENCES health_divisions(id),
  reference_year INTEGER NOT NULL,
  population_total INTEGER NOT NULL,
  density_per_km2 NUMERIC(10, 2),
  source_id UUID NOT NULL REFERENCES data_sources(id),
  import_batch_id UUID REFERENCES import_batches(id)
);

CREATE TABLE IF NOT EXISTS operational_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference VARCHAR(64) UNIQUE NOT NULL,
  type_label VARCHAR(128) NOT NULL,
  priority VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  province_id UUID NOT NULL REFERENCES admin_divisions(id),
  admin_division_id UUID REFERENCES admin_divisions(id),
  nearest_facility_id UUID REFERENCES facilities(id),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_geom ON operational_alerts USING GIST (geom);
