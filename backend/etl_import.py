#!/usr/bin/env python3
"""
PNC Alerte (RDC) — Script ETL d'importation géospatiale vers PostgreSQL / PostGIS.

Fonctionnalités :
- Lecture sécurisée de fichiers GeoJSON ou GeoPackage (.gpkg) issus d'OCHA/HDX ou GRID3.
- Vérification et reprojection automatique vers WGS84 (EPSG:4326).
- Réparation des géométries invalides (make_valid) et forçage en MultiPolygon / Point 2D.
- Rejet des géométries vides, des coordonnées (0, 0) et des entités hors emprise RDC.
- Garde-fou métier : empêche l'importation de Zones de Santé (ADM3 COD-AB) dans communes_secteurs.
- Déduplication interne et upsert transactionnel paramétré via SQLAlchemy (sans données fictives).
"""

from __future__ import annotations

import argparse
import logging
import os
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

import geopandas as gpd
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.validation import make_valid
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

# Emprise géographique stricte de la République Démocratique du Congo (EPSG:4326)
DRC_MIN_LON = 12.0
DRC_MAX_LON = 31.5
DRC_MIN_LAT = -13.5
DRC_MAX_LAT = 5.5

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("pnc_etl")


def normalize_text(value: Any) -> str:
    """Normalise un libellé pour la détection des doublons et le nettoyage."""
    if value is None:
        return ""
    s = str(value).strip()
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", s).lower().strip()


def pick_column(columns: list[str], candidates: list[str]) -> str | None:
    """Sélectionne dynamiquement la première colonne correspondant aux alias connus HDX/GRID3."""
    norm_map = {normalize_text(col): col for col in columns}
    for cand in candidates:
        nc = normalize_text(cand)
        if nc in norm_map:
            return norm_map[nc]
    for col in columns:
        ncol = normalize_text(col)
        for cand in candidates:
            if normalize_text(cand) in ncol:
                return col
    return None


def is_valid_drc_point(lon: float, lat: float) -> bool:
    """Vérifie que le point est non nul et strictement inclus dans l'emprise RDC."""
    if lon == 0.0 and lat == 0.0:
        return False
    return (DRC_MIN_LON <= lon <= DRC_MAX_LON) and (DRC_MIN_LAT <= lat <= DRC_MAX_LAT)


def to_2d_multipolygon(geom: Any) -> MultiPolygon | None:
    """Répare une géométrie surfacique et la convertit en MultiPolygon 2D valide."""
    if geom is None or geom.is_empty:
        return None
    fixed = geom if geom.is_valid else make_valid(geom)
    if fixed.is_empty:
        return None

    polygons: list[Polygon] = []
    if isinstance(fixed, Polygon):
        polygons = [fixed]
    elif isinstance(fixed, MultiPolygon):
        polygons = list(fixed.geoms)
    elif hasattr(fixed, "geoms"):
        polygons = [g for g in fixed.geoms if isinstance(g, Polygon) and not g.is_empty]

    if not polygons:
        return None

    # Suppression de la composante Z éventuelle pour compatibilité GEOMETRY(MultiPolygon, 4326)
    polygons_2d = []
    for poly in polygons:
        ext = [(xy[0], xy[1]) for xy in poly.exterior.coords]
        holes = [[(xy[0], xy[1]) for xy in interior.coords] for interior in poly.interiors]
        polygons_2d.append(Polygon(ext, holes))

    mp = MultiPolygon(polygons_2d)
    minx, miny, maxx, maxy = mp.bounds
    if maxx < DRC_MIN_LON or minx > DRC_MAX_LON or maxy < DRC_MIN_LAT or miny > DRC_MAX_LAT:
        return None
    return mp


def to_2d_point(geom: Any) -> Point | None:
    """Extrait un Point 2D valide (ou centroïde si polygone d'emprise) dans l'emprise RDC."""
    if geom is None or geom.is_empty:
        return None
    pt = geom if isinstance(geom, Point) else geom.centroid
    lon, lat = float(pt.x), float(pt.y)
    if not is_valid_drc_point(lon, lat):
        return None
    return Point(lon, lat)


def load_and_reproject(file_path: Path, layer: str | None = None) -> gpd.GeoDataFrame:
    """Charge un fichier GeoJSON/GeoPackage et garantit la projection EPSG:4326."""
    if not file_path.exists() or not file_path.is_file():
        raise FileNotFoundError(f"Fichier introuvable : {file_path}")

    logger.info("Chargement de %s (couche=%s)...", file_path.name, layer or "par défaut")
    gdf = gpd.read_file(file_path, layer=layer) if layer else gpd.read_file(file_path)

    if gdf.empty:
        raise ValueError("Le jeu de données source ne contient aucune entité.")

    if gdf.crs is None:
        logger.warning("CRS absent dans le fichier source — vérification emprise EPSG:4326 forcée.")
        gdf = gdf.set_crs(epsg=4326)
    elif gdf.crs.to_epsg() != 4326:
        logger.info("Reprojection de %s vers EPSG:4326...", gdf.crs.to_string())
        gdf = gdf.to_crs(epsg=4326)

    return gdf[~gdf.geometry.isna()].copy()


def import_provinces(engine: Engine, gdf: gpd.GeoDataFrame, source_name: str) -> int:
    """Nettoie et insère/met à jour les 26 provinces dans public.provinces."""
    cols = list(gdf.columns)
    col_name = pick_column(cols, ["ADM1_FR", "ADM1_NAME", "province", "nom", "name"])
    col_pcode = pick_column(cols, ["ADM1_PCODE", "pcode", "code_pcode", "cod_pcode"])
    col_capital = pick_column(cols, ["chef_lieu", "capital"])

    if not col_name or not col_pcode:
        raise ValueError("Colonnes requises introuvables (nom province / ADM1_PCODE).")

    gdf = gdf.drop_duplicates(subset=[col_pcode]).copy()
    rows = []
    for _, row in gdf.iterrows():
        mp = to_2d_multipolygon(row.geometry)
        pcode = str(row[col_pcode]).strip()
        nom = str(row[col_name]).strip()
        if not mp or not pcode or not nom:
            continue
        rows.append(
            {
                "nom": nom[:120],
                "code_pcode": pcode[:32],
                "chef_lieu": str(row[col_capital]).strip()[:120] if col_capital and row[col_capital] else None,
                "source_donnee": source_name[:64],
                "wkb_hex": mp.wkb_hex,
            }
        )

    stmt = text(
        """
        INSERT INTO public.provinces (nom, code_pcode, chef_lieu, source_donnee, geom)
        VALUES (:nom, :code_pcode, :chef_lieu, :source_donnee, ST_GeomFromEWKB(decode(:wkb_hex, 'hex')))
        ON CONFLICT (code_pcode) DO UPDATE SET
          nom = EXCLUDED.nom,
          chef_lieu = COALESCE(EXCLUDED.chef_lieu, public.provinces.chef_lieu),
          source_donnee = EXCLUDED.source_donnee,
          geom = EXCLUDED.geom
        """
    )

    with engine.begin() as conn:
        if rows:
            conn.execute(stmt, rows)

    logger.info("Provinces upsertées : %d", len(rows))
    return len(rows)


def import_villes_territoires(engine: Engine, gdf: gpd.GeoDataFrame, source_name: str) -> int:
    """Nettoie et insère/met à jour les villes et territoires (ADM2) liés aux provinces."""
    cols = list(gdf.columns)
    col_name = pick_column(cols, ["ADM2_FR", "ADM2_NAME", "territoire", "ville", "nom", "name"])
    col_pcode = pick_column(cols, ["ADM2_PCODE", "pcode", "code_pcode"])
    col_parent_pcode = pick_column(cols, ["ADM1_PCODE", "parent_pcode", "prov_pcode"])
    col_type = pick_column(cols, ["ADM2_TYPE", "type", "classe"])

    if not col_name or not col_pcode or not col_parent_pcode:
        raise ValueError("Colonnes requises introuvables (ADM2_NAME, ADM2_PCODE, ADM1_PCODE).")

    gdf = gdf.drop_duplicates(subset=[col_pcode]).copy()
    rows = []
    for _, row in gdf.iterrows():
        mp = to_2d_multipolygon(row.geometry)
        pcode = str(row[col_pcode]).strip()
        parent_pcode = str(row[col_parent_pcode]).strip()
        nom = str(row[col_name]).strip()
        if not mp or not pcode or not parent_pcode or not nom:
            continue

        raw_type = normalize_text(row[col_type]) if col_type else ""
        entity_type = "ville" if ("ville" in raw_type or "city" in raw_type or "urbain" in raw_type) else "territoire"

        rows.append(
            {
                "parent_pcode": parent_pcode[:32],
                "nom": nom[:150],
                "type": entity_type,
                "code_pcode": pcode[:32],
                "source_donnee": source_name[:64],
                "wkb_hex": mp.wkb_hex,
            }
        )

    stmt = text(
        """
        INSERT INTO public.villes_territoires (province_id, nom, type, code_pcode, source_donnee, geom)
        SELECT p.id, :nom, :type, :code_pcode, :source_donnee, ST_GeomFromEWKB(decode(:wkb_hex, 'hex'))
        FROM public.provinces p
        WHERE p.code_pcode = :parent_pcode
        ON CONFLICT (code_pcode) DO UPDATE SET
          province_id = EXCLUDED.province_id,
          nom = EXCLUDED.nom,
          type = EXCLUDED.type,
          source_donnee = EXCLUDED.source_donnee,
          geom = EXCLUDED.geom
        """
    )

    with engine.begin() as conn:
        if rows:
            conn.execute(stmt, rows)

    logger.info("Villes / Territoires upsertés : %d", len(rows))
    return len(rows)


def import_communes_secteurs(engine: Engine, gdf: gpd.GeoDataFrame, source_name: str) -> int:
    """
    Nettoie et insère communes/secteurs/chefferies.
    Garde-fou : rejette toute couche contenant des Zones de Santé (ADM3 OCHA COD-AB).
    """
    cols = list(gdf.columns)
    col_name = pick_column(cols, ["commune", "secteur", "chefferie", "nom", "name"])
    col_pcode = pick_column(cols, ["pcode", "code_pcode", "commune_pcode"])
    col_parent_pcode = pick_column(cols, ["ADM2_PCODE", "parent_pcode", "vt_pcode"])
    col_type = pick_column(cols, ["type", "admin_type"])

    if not col_name or not col_pcode or not col_parent_pcode:
        raise ValueError("Colonnes requises introuvables (nom, code_pcode, ADM2_PCODE).")

    # Garde-fou anti-confusion Zones de Santé
    for col in cols:
        if "zs" in normalize_text(col) or "health" in normalize_text(col) or "sante" in normalize_text(col):
            raise ValueError(
                f"Colonne sanitaire détectée ({col}) : les Zones de Santé ne doivent pas être importées dans communes_secteurs."
            )

    gdf = gdf.drop_duplicates(subset=[col_pcode]).copy()
    rows = []
    for _, row in gdf.iterrows():
        mp = to_2d_multipolygon(row.geometry)
        pcode = str(row[col_pcode]).strip()
        parent_pcode = str(row[col_parent_pcode]).strip()
        nom = str(row[col_name]).strip()
        if not mp or not pcode or not parent_pcode or not nom:
            continue

        if "zone de sante" in normalize_text(nom):
            logger.warning("Enregistrement ignoré (Zone de Santé détectée) : %s", nom)
            continue

        raw_type = normalize_text(row[col_type]) if col_type else "commune"
        if "chefferie" in raw_type:
            entity_type = "chefferie"
        elif "secteur" in raw_type:
            entity_type = "secteur"
        else:
            entity_type = "commune"

        rows.append(
            {
                "parent_pcode": parent_pcode[:32],
                "nom": nom[:150],
                "type": entity_type,
                "code_pcode": pcode[:32],
                "source_donnee": source_name[:64],
                "wkb_hex": mp.wkb_hex,
            }
        )

    stmt = text(
        """
        INSERT INTO public.communes_secteurs (ville_territoire_id, nom, type, code_pcode, source_donnee, geom)
        SELECT vt.id, :nom, :type, :code_pcode, :source_donnee, ST_GeomFromEWKB(decode(:wkb_hex, 'hex'))
        FROM public.villes_territoires vt
        WHERE vt.code_pcode = :parent_pcode
        ON CONFLICT (code_pcode) DO UPDATE SET
          ville_territoire_id = EXCLUDED.ville_territoire_id,
          nom = EXCLUDED.nom,
          type = EXCLUDED.type,
          source_donnee = EXCLUDED.source_donnee,
          geom = EXCLUDED.geom
        """
    )

    with engine.begin() as conn:
        if rows:
            conn.execute(stmt, rows)

    logger.info("Communes / Secteurs upsertés : %d", len(rows))
    return len(rows)


def import_infrastructures(
    engine: Engine,
    gdf: gpd.GeoDataFrame,
    source_donnee: str,
    default_categorie: str,
) -> int:
    """
    Importe des points d'infrastructures (GRID3 / OSM / PNC_OFFICIEL) avec :
    - Déduplication interne par identifiant externe + proximité spatiale (< 100m & même nom normalisé)
    - Statut verrouillé à 'a_verifier' pour GRID3 et OSM (pas d'auto-certification)
    - Résolution spatiale automatique de commune_id et province_id via ST_Contains
    """
    if source_donnee not in {"GRID3", "OSM", "PNC_OFFICIEL"}:
        raise ValueError("source_donnee doit être GRID3, OSM ou PNC_OFFICIEL.")

    cols = list(gdf.columns)
    col_name = pick_column(cols, ["nom", "name", "f_name", "facility_name", "label"])
    col_ext = pick_column(cols, ["uid", "osm_id", "facility_id", "external_id", "objectid", "id"])
    col_cat = pick_column(cols, ["categorie", "category", "amenity", "type"])
    col_sub = pick_column(cols, ["sous_categorie", "sub_type", "facility_type"])
    col_addr = pick_column(cols, ["adresse", "address", "avenue"])
    col_phone = pick_column(cols, ["telephone_urgence", "phone", "telephone"])

    if not col_name:
        raise ValueError("Colonne nom/name introuvable dans le fichier d'infrastructures.")

    seen_keys: set[tuple[str, str]] = set()
    rows: list[dict[str, Any]] = []
    rejected = 0

    for idx, row in gdf.iterrows():
        pt = to_2d_point(row.geometry)
        if not pt:
            rejected += 1
            continue

        nom = str(row[col_name]).strip()[:200] if row[col_name] else ""
        if not nom:
            rejected += 1
            continue

        ext_id = (
            str(row[col_ext]).strip()[:128]
            if col_ext and row[col_ext] is not None and str(row[col_ext]).strip()
            else f"{source_donnee}-{idx}"
        )

        # Déduplication par identifiant externe + grille 100m sur nom normalisé
        spatial_bucket = f"{round(pt.y, 3)}:{round(pt.x, 3)}"
        dedup_sig = (normalize_text(nom), spatial_bucket)
        if dedup_sig in seen_keys:
            continue
        seen_keys.add(dedup_sig)

        raw_cat = normalize_text(row[col_cat]) if col_cat and row[col_cat] else ""
        if "police" in raw_cat or "commissariat" in raw_cat:
            categorie = "commissariat"
        elif "hopital" in raw_cat or "hospital" in raw_cat:
            categorie = "hopital"
        elif "sante" in raw_cat or "clinic" in raw_cat or "health" in raw_cat:
            categorie = "centre_sante"
        elif "pompier" in raw_cat or "fire" in raw_cat:
            categorie = "pompiers"
        elif "ambulance" in raw_cat:
            categorie = "ambulance"
        else:
            categorie = default_categorie

        # Règle stricte : les sources OSM et GRID3 entrent toujours en statut 'a_verifier'
        # et aucun numéro d'urgence non vérifié n'est conservé depuis OSM.
        statut_validation = "verifie" if source_donnee == "PNC_OFFICIEL" else "a_verifier"
        phone = (
            str(row[col_phone]).strip()[:64]
            if (source_donnee != "OSM" and col_phone and row[col_phone])
            else None
        )

        rows.append(
            {
                "nom": nom,
                "categorie": categorie,
                "sous_categorie": str(row[col_sub]).strip()[:100] if col_sub and row[col_sub] else None,
                "telephone_urgence": phone,
                "adresse": str(row[col_addr]).strip()[:300] if col_addr and row[col_addr] else None,
                "external_source_id": ext_id,
                "source_donnee": source_donnee,
                "statut_validation": statut_validation,
                "wkb_hex": pt.wkb_hex,
            }
        )

    stmt = text(
        """
        WITH input_pt AS (
          SELECT ST_GeomFromEWKB(decode(:wkb_hex, 'hex')) AS geom
        ),
        matched_commune AS (
          SELECT c.id AS commune_id, vt.province_id
          FROM public.communes_secteurs c
          JOIN public.villes_territoires vt ON vt.id = c.ville_territoire_id
          CROSS JOIN input_pt
          WHERE ST_Contains(c.geom, input_pt.geom)
          LIMIT 1
        ),
        matched_prov AS (
          SELECT p.id AS province_id
          FROM public.provinces p
          CROSS JOIN input_pt
          WHERE ST_Contains(p.geom, input_pt.geom)
          LIMIT 1
        )
        INSERT INTO public.infrastructures (
          nom, categorie, sous_categorie, telephone_urgence, adresse,
          commune_id, province_id, external_source_id, geom, source_donnee,
          statut_validation, date_verification
        )
        SELECT
          :nom,
          :categorie,
          :sous_categorie,
          :telephone_urgence,
          :adresse,
          (SELECT commune_id FROM matched_commune),
          COALESCE((SELECT province_id FROM matched_commune), (SELECT province_id FROM matched_prov)),
          :external_source_id,
          input_pt.geom,
          :source_donnee,
          :statut_validation,
          CASE WHEN :statut_validation = 'verifie' THEN NOW() ELSE NULL END
        FROM input_pt
        -- Évite l'insertion d'un doublon spatial (< 100 m) sur le même nom normalisé et catégorie
        WHERE NOT EXISTS (
          SELECT 1
          FROM public.infrastructures existing
          WHERE existing.categorie = :categorie
            AND LOWER(existing.nom) = LOWER(:nom)
            AND ST_DWithin(existing.geom::geography, input_pt.geom::geography, 100)
        )
        ON CONFLICT (source_donnee, external_source_id)
          WHERE external_source_id IS NOT NULL
        DO UPDATE SET
          nom = EXCLUDED.nom,
          adresse = COALESCE(EXCLUDED.adresse, public.infrastructures.adresse),
          geom = EXCLUDED.geom,
          updated_at = NOW()
        """
    )

    with engine.begin() as conn:
        for batch_start in range(0, len(rows), 250):
            batch = rows[batch_start : batch_start + 250]
            conn.execute(stmt, batch)

    logger.info(
        "Infrastructures traitées (%s) : %d valides, %d rejetées hors RDC.",
        source_donnee,
        len(rows),
        rejected,
    )
    return len(rows)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="ETL GeoJSON/GeoPackage vers PostgreSQL/PostGIS pour PNC Alerte RDC."
    )
    parser.add_argument("--file", required=True, type=Path, help="Chemin du fichier .geojson ou .gpkg")
    parser.add_argument("--layer", default=None, help="Nom de la couche (pour les fichiers GeoPackage)")
    parser.add_argument(
        "--target",
        required=True,
        choices=["provinces", "villes_territoires", "communes_secteurs", "infrastructures"],
        help="Table cible PostGIS",
    )
    parser.add_argument(
        "--source",
        default="GRID3",
        help="Origine de la donnée (ex: GRID3, OSM, PNC_OFFICIEL, OCHA_HDX)",
    )
    parser.add_argument(
        "--default-categorie",
        default="centre_sante",
        choices=["commissariat", "hopital", "centre_sante", "pompiers", "protection_civile", "ambulance"],
        help="Catégorie par défaut si absente lors de l'import d'infrastructures",
    )
    args = parser.parse_args()

    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        logger.error("Variable d'environnement DATABASE_URL manquante.")
        return 1

    engine = create_engine(db_url, pool_pre_ping=True, future=True)
    gdf = load_and_reproject(args.file, args.layer)

    if args.target == "provinces":
        import_provinces(engine, gdf, args.source)
    elif args.target == "villes_territoires":
        import_villes_territoires(engine, gdf, args.source)
    elif args.target == "communes_secteurs":
        import_communes_secteurs(engine, gdf, args.source)
    elif args.target == "infrastructures":
        import_infrastructures(engine, gdf, args.source, args.default_categorie)

    return 0


if __name__ == "__main__":
    sys.exit(main())
