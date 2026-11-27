import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import shp from 'shpjs';
import { createServer as createViteServer } from 'vite';
import {
  DATA_SOURCES_CATALOG,
  DRC_26_PROVINCES,
  MISSING_DATA_GAPS_REPORT,
} from './src/data/drcGeoCatalog.ts';
import {
  detectDuplicatesAgainstExisting,
  inferCategory,
  isInDrcBounds,
  normalizeText,
  resolveProvince,
} from './src/utils/geoImportEngine.ts';
import type { DataOriginType, GeoFacility, ImportBatchSummary } from './src/types/pnc.ts';
import { mobileApiV1Router } from './backend/api_v1.ts';
import { commandGatewayRouter } from './backend/commandGateway.ts';
import { snicsAiRouter } from './backend/snicsAiRoutes.ts';
import { sicsAdminRouter } from './backend/sicsAdminRoutes.ts';

const app = express();
const PORT = 3000;

app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use('/api/v1', mobileApiV1Router);
app.use('/api/command', commandGatewayRouter);
app.use('/api/snics', snicsAiRouter);
app.use('/api/sics', sicsAdminRouter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function parseCsvRows(text: string): Record<string, string>[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitLine(firstLine).map((h) => h.replace(/^\uFEFF/, '').trim());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = vals[idx] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

function pickProp(props: Record<string, unknown>, candidates: string[]): string {
  for (const key of Object.keys(props)) {
    const nk = normalizeText(key);
    for (const c of candidates) {
      if (nk === normalizeText(c) || nk.includes(normalizeText(c))) {
        const val = props[key];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return String(val).trim();
        }
      }
    }
  }
  return '';
}

function extractPointFromGeometry(geom: unknown): [number, number] | null {
  if (!geom || typeof geom !== 'object') return null;
  const g = geom as { type?: string; coordinates?: unknown };
  if (g.type === 'Point' && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
    const lng = Number(g.coordinates[0]);
    const lat = Number(g.coordinates[1]);
    return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
  }
  if (
    (g.type === 'Polygon' || g.type === 'MultiLineString') &&
    Array.isArray(g.coordinates) &&
    Array.isArray(g.coordinates[0]) &&
    Array.isArray(g.coordinates[0][0])
  ) {
    const ring = g.coordinates[0] as number[][];
    let sumLng = 0;
    let sumLat = 0;
    let cnt = 0;
    for (const pt of ring) {
      if (Array.isArray(pt) && pt.length >= 2) {
        sumLng += Number(pt[0]);
        sumLat += Number(pt[1]);
        cnt++;
      }
    }
    return cnt > 0 ? [sumLat / cnt, sumLng / cnt] : null;
  }
  if (
    g.type === 'MultiPolygon' &&
    Array.isArray(g.coordinates) &&
    Array.isArray(g.coordinates[0]) &&
    Array.isArray(g.coordinates[0][0])
  ) {
    const ring = g.coordinates[0][0] as number[][];
    let sumLng = 0;
    let sumLat = 0;
    let cnt = 0;
    for (const pt of ring) {
      if (Array.isArray(pt) && pt.length >= 2) {
        sumLng += Number(pt[0]);
        sumLat += Number(pt[1]);
        cnt++;
      }
    }
    return cnt > 0 ? [sumLat / cnt, sumLng / cnt] : null;
  }
  return null;
}

// 1. Endpoint du schéma SQL/PostGIS complet
app.get('/api/schema/postgis', async (_req, res) => {
  try {
    const schemaPath = path.resolve(process.cwd(), 'db', 'postgis_schema.sql');
    const sql = await fs.readFile(schemaPath, 'utf-8');
    res.type('text/plain; charset=utf-8').send(sql);
  } catch (error) {
    console.error('Failed to read postgis_schema.sql:', error);
    res.status(500).json({ error: 'Impossible de lire le schéma PostGIS.' });
  }
});

app.get('/api/schema/supabase', async (_req, res) => {
  try {
    const schemaPath = path.resolve(process.cwd(), 'db', 'supabase_web_command.sql');
    const sql = await fs.readFile(schemaPath, 'utf-8');
    res.type('text/plain; charset=utf-8').send(sql);
  } catch (error) {
    console.error('Failed to read supabase_web_command.sql:', error);
    res.status(500).json({ error: 'Impossible de lire le schéma Supabase.' });
  }
});

// 2. Catalogue des sources officielles & rapport sur les lacunes
app.get('/api/catalog', (_req, res) => {
  res.json({
    provincesCount: DRC_26_PROVINCES.length,
    sources: DATA_SOURCES_CATALOG,
    gaps: MISSING_DATA_GAPS_REPORT,
  });
});

// 3. API d'importation multi-formats (CSV, GeoJSON, Shapefile .zip) avec contrôle qualité RDC
app.post('/api/import/parse', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Aucun fichier transmis.' });
    }

    const fileName = req.file.originalname || 'import.geojson';
    const lowerName = fileName.toLowerCase();
    const sourceCode = String(req.body?.sourceCode || 'OSM_GEOFABRIK').slice(0, 64);
    const originTypeRaw = String(req.body?.originType || 'communautaire_osm');
    const originType: DataOriginType =
      originTypeRaw === 'officiel_pnc' ||
      originTypeRaw === 'institutionnel' ||
      originTypeRaw === 'terrain'
        ? originTypeRaw
        : 'communautaire_osm';

    let existingFacilities: GeoFacility[] = [];
    if (typeof req.body?.existingFacilitiesJson === 'string') {
      try {
        const parsed = JSON.parse(req.body.existingFacilitiesJson);
        if (Array.isArray(parsed)) existingFacilities = parsed.slice(0, 1000);
      } catch {
        // Ignore malformed optional context
      }
    }

    const batchId = `batch-${Date.now()}`;
    const warnings: string[] = [];
    let fileFormat: ImportBatchSummary['fileFormat'] = 'GeoJSON';

    interface RawCandidate {
      props: Record<string, unknown>;
      lat: number;
      lng: number;
    }

    const rawCandidates: RawCandidate[] = [];

    if (lowerName.endsWith('.csv')) {
      fileFormat = 'CSV';
      const rows = parseCsvRows(req.file.buffer.toString('utf-8'));
      for (const row of rows) {
        const lat = Number(pickProp(row, ['latitude', 'lat', 'y', 'coord_y']));
        const lng = Number(pickProp(row, ['longitude', 'lon', 'lng', 'x', 'coord_x']));
        rawCandidates.push({ props: row, lat, lng });
      }
    } else if (lowerName.endsWith('.zip')) {
      fileFormat = 'Shapefile';
      const parsedShp = await shp.parseZip(req.file.buffer);
      const collections = Array.isArray(parsedShp) ? parsedShp : [parsedShp];
      for (const col of collections) {
        for (const feat of col.features ?? []) {
          const pt = extractPointFromGeometry(feat.geometry);
          rawCandidates.push({
            props: (feat.properties ?? {}) as Record<string, unknown>,
            lat: pt ? pt[0] : NaN,
            lng: pt ? pt[1] : NaN,
          });
        }
      }
    } else if (lowerName.endsWith('.geojson') || lowerName.endsWith('.json')) {
      fileFormat = 'GeoJSON';
      const parsedJson = JSON.parse(req.file.buffer.toString('utf-8')) as {
        features?: Array<{ geometry?: unknown; properties?: Record<string, unknown> }>;
      };
      for (const feat of parsedJson.features ?? []) {
        const pt = extractPointFromGeometry(feat.geometry);
        rawCandidates.push({
          props: feat.properties ?? {},
          lat: pt ? pt[0] : NaN,
          lng: pt ? pt[1] : NaN,
        });
      }
    } else {
      return res.status(400).json({
        error: 'Format non pris en charge. Utilisez CSV (.csv), GeoJSON (.geojson/.json) ou Shapefile (.zip).',
      });
    }

    let rejectedCount = 0;
    const facilities: GeoFacility[] = [];
    let healthZoneDetected = false;

    for (let idx = 0; idx < rawCandidates.length; idx++) {
      const item = rawCandidates[idx];
      if (!isInDrcBounds(item.lat, item.lng)) {
        rejectedCount++;
        continue;
      }

      const name =
        pickProp(item.props, ['name', 'nom', 'f_name', 'facility_name', 'label']) ||
        `Infrastructure #${idx + 1}`;
      const rawType = pickProp(item.props, ['category', 'categorie', 'type', 'amenity', 'facility_type']);
      const extId =
        pickProp(item.props, ['uid', 'pcode', 'osm_id', 'facility_id', 'objectid', 'id']) ||
        `${sourceCode}-${Date.now()}-${idx}`;
      const provHint = pickProp(item.props, ['province', 'adm1', 'prov_name']);
      const cityHint = pickProp(item.props, ['territoire', 'ville', 'city', 'adm2']);
      const communeHint = pickProp(item.props, ['commune', 'secteur', 'chefferie', 'adm3']);
      const quarterHint = pickProp(item.props, ['quartier', 'village', 'groupement', 'locality']);
      const healthZoneHint = pickProp(item.props, ['zone_sante', 'health_zone', 'zs']);
      const address = pickProp(item.props, ['address', 'adresse', 'avenue']) || 'Adresse à préciser';

      if (healthZoneHint || normalizeText(communeHint).includes('zone de sante')) {
        healthZoneDetected = true;
      }

      const resolvedProvince = resolveProvince(provHint, item.lat, item.lng);
      const category = inferCategory(rawType || name);

      // Règle stricte : les données OSM ou non certifiées ne sont jamais marquées officielles PNC
      // ni associées à des numéros d'urgence non vérifiés.
      const isCommunity = originType === 'communautaire_osm' || sourceCode === 'OSM_GEOFABRIK';
      const isOfficialPnc = !isCommunity && originType === 'officiel_pnc' && category === 'commissariat_police';

      facilities.push({
        id: `fac-${batchId}-${idx}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
        externalSourceId: extId.slice(0, 128),
        name: name.slice(0, 200),
        category,
        subType: (rawType || 'Import').slice(0, 100),
        provinceCode: resolvedProvince.pcode,
        provinceName: resolvedProvince.name,
        cityOrTerritory: (cityHint || resolvedProvince.capital).slice(0, 120),
        communeOrSector: (healthZoneHint ? '' : communeHint).slice(0, 120),
        quarterOrVillage: quarterHint.slice(0, 120),
        address: address.slice(0, 240),
        latitude: Number(item.lat.toFixed(6)),
        longitude: Number(item.lng.toFixed(6)),
        sourceCode,
        importBatchId: batchId,
        originType,
        isOfficialPnc,
        verificationStatus: isOfficialPnc ? 'verifie' : 'a_verifier',
        phoneNumber: '',
        lastVerifiedAt: isOfficialPnc ? new Date().toISOString().slice(0, 10) : '',
        verifiedBy: isOfficialPnc ? 'Import certifié PNC' : '',
      });
    }

    if (rejectedCount > 0) {
      warnings.push(
        `${rejectedCount} enregistrement(s) rejeté(s) : coordonnées nulles (0,0) ou hors limites nationales de la RDC.`
      );
    }
    if (healthZoneDetected) {
      warnings.push(
        'Zones de Santé détectées dans le fichier : elles ont été dissociées des champs Commune/Quartier afin de respecter le découpage administratif.'
      );
    }
    if (sourceCode === 'OSM_GEOFABRIK') {
      warnings.push(
        'Licence ODbL 1.0 (OpenStreetMap) : tous les points de police importés sont verrouillés en statut « à vérifier » et non reconnus PNC.'
      );
    }

    const duplicates = detectDuplicatesAgainstExisting(facilities, existingFacilities);
    if (duplicates.length > 0) {
      warnings.push(
        `${duplicates.length} doublon(s) potentiel(s) détecté(s) (proximité <= 200 m ou nom similaire) pour arbitrage administratif.`
      );
    }

    const batch: ImportBatchSummary = {
      id: batchId,
      sourceCode,
      fileName: fileName.slice(0, 200),
      fileFormat,
      importedAt: new Date().toISOString(),
      importedBy: String(req.body?.importedBy || 'Opérateur PNC'),
      recordsRead: rawCandidates.length,
      recordsInserted: facilities.length,
      recordsRejected: rejectedCount,
      recordsDuplicate: duplicates.length,
      warnings,
    };

    res.json({ batch, facilities, duplicates });
  } catch (error) {
    console.error('Import parse error:', error);
    res.status(400).json({
      error: error instanceof Error ? error.message : "Erreur lors de l'analyse du fichier.",
    });
  }
});

// 4. Connecteur direct GRID3 COD Health Facilities v9.0 (ArcGIS FeatureServer allowlisted)
app.get('/api/import/grid3-health-facilities', async (req, res) => {
  try {
    const provinceHint = String(req.query.province || 'Kinshasa').replace(/[^a-zA-Z0-9\-\s]/g, '').trim();
    const limit = Math.min(Math.max(Number(req.query.limit || 25), 1), 60);

    // URL fixe sur services3.arcgis.com (aucune URL arbitraire fournie par l'utilisateur)
    const whereClause = provinceHint
      ? `province LIKE '%${provinceHint.replace(/'/g, '')}%'`
      : '1=1';

    const params = new URLSearchParams({
      where: whereClause,
      outFields: '*',
      resultRecordCount: String(limit),
      f: 'geojson',
    });

    const endpoint = `https://services3.arcgis.com/BU6Aadhn6tbBEdyk/ArcGIS/rest/services/GRID3_COD_health_facilities_v9_0/FeatureServer/0/query?${params.toString()}`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      return res.status(502).json({
        error: `Le service ArcGIS GRID3 a répondu avec le statut ${response.status}.`,
      });
    }

    const geojson = (await response.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };

    const batchId = `batch-grid3-${Date.now()}`;
    const facilities: GeoFacility[] = [];
    let rejected = 0;

    for (let i = 0; i < (geojson.features ?? []).length; i++) {
      const f = geojson.features![i];
      const coords = f.geometry?.coordinates;
      const lng = coords ? Number(coords[0]) : NaN;
      const lat = coords ? Number(coords[1]) : NaN;
      if (!isInDrcBounds(lat, lng)) {
        rejected++;
        continue;
      }
      const props = f.properties ?? {};
      const name = pickProp(props, ['name', 'f_name', 'facility_name']) || `Structure sanitaire #${i + 1}`;
      const provName = pickProp(props, ['province']) || provinceHint;
      const resolvedProv = resolveProvince(provName, lat, lng);
      const extId = pickProp(props, ['uid', 'facility_id', 'objectid']) || `GRID3-${i}`;
      const healthZone = pickProp(props, ['health_zone', 'zone', 'zs']);
      const facilityType = pickProp(props, ['type', 'facility_type']) || 'Centre de Santé';

      facilities.push({
        id: `fac-${batchId}-${i}`,
        externalSourceId: extId.slice(0, 128),
        name: name.slice(0, 200),
        category: 'hopital_sante',
        subType: facilityType.slice(0, 100),
        provinceCode: resolvedProv.pcode,
        provinceName: resolvedProv.name,
        cityOrTerritory: resolvedProv.capital,
        communeOrSector: '',
        quarterOrVillage: healthZone ? `ZS ${healthZone}` : '',
        address: healthZone ? `Zone de Santé : ${healthZone}` : resolvedProv.name,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        sourceCode: 'GRID3_HF_V9',
        importBatchId: batchId,
        originType: 'institutionnel',
        isOfficialPnc: false,
        verificationStatus: 'a_verifier',
        phoneNumber: '',
        lastVerifiedAt: '',
        verifiedBy: '',
      });
    }

    const batch: ImportBatchSummary = {
      id: batchId,
      sourceCode: 'GRID3_HF_V9',
      fileName: `GRID3_COD_health_facilities_v9_0 (${provinceHint || 'RDC'})`,
      fileFormat: 'ArcGIS_REST',
      importedAt: new Date().toISOString(),
      importedBy: 'Connecteur ArcGIS REST',
      recordsRead: (geojson.features ?? []).length,
      recordsInserted: facilities.length,
      recordsRejected: rejected,
      recordsDuplicate: 0,
      warnings: [
        'Licence CC BY 4.0 — GRID3 / Ministère de la Santé Publique RDC. Zones de Santé conservées séparément des communes.',
      ],
    };

    res.json({ batch, facilities });
  } catch (error) {
    console.error('GRID3 fetch error:', error);
    res.status(502).json({
      error: 'Impossible de joindre le FeatureServer GRID3 pour le moment (vérifiez la connexion réseau).',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PNC Alerte server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
