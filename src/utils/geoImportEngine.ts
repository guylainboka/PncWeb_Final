import {
  DRC_26_PROVINCES,
  ROAD_NETWORK_EDGES,
  ROAD_NETWORK_NODES,
} from '../data/drcGeoCatalog.ts';
import type {
  DrcProvince,
  DuplicateCandidate,
  FacilityCategoryCode,
  GeoFacility,
} from '../types/pnc.ts';

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isInDrcBounds(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return lat >= -13.5 && lat <= 5.5 && lng >= 12.0 && lng <= 31.5;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function diceSimilarity(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length < 2 || nb.length < 2) return 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < na.length - 1; i++) {
    const bg = na.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < nb.length - 1; i++) {
    const bg = nb.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      matches++;
      bigramsA.set(bg, count - 1);
    }
  }
  return (2 * matches) / (na.length - 1 + (nb.length - 1));
}

export function resolveProvince(hint: string | undefined, lat: number, lng: number): DrcProvince {
  if (hint && hint.trim()) {
    const nh = normalizeText(hint);
    const byCode = DRC_26_PROVINCES.find(
      (p) => p.pcode.toLowerCase() === hint.trim().toLowerCase() || p.isoCode.toLowerCase() === hint.trim().toLowerCase()
    );
    if (byCode) return byCode;

    const byName = DRC_26_PROVINCES.find((p) => {
      const np = normalizeText(p.name);
      return np === nh || np.includes(nh) || nh.includes(np);
    });
    if (byName) return byName;
  }

  // Spatial nearest-centroid fallback within DRC bounds
  let best = DRC_26_PROVINCES[0];
  let bestDist = Infinity;
  for (const prov of DRC_26_PROVINCES) {
    const d = haversineMeters(lat, lng, prov.centroid[0], prov.centroid[1]);
    if (d < bestDist) {
      bestDist = d;
      best = prov;
    }
  }
  return best;
}

export function inferCategory(rawType: string | undefined): FacilityCategoryCode {
  const t = normalizeText(rawType ?? '');
  if (t.includes('police') || t.includes('commissariat') || t.includes('gendarmerie') || t.includes('ciat')) {
    return 'commissariat_police';
  }
  if (t.includes('ambulance') || t.includes('samu')) return 'ambulance';
  if (t.includes('pompier') || t.includes('fire') || t.includes('incendie')) return 'pompiers';
  if (t.includes('protection civile') || t.includes('secours')) return 'protection_civile';
  if (
    t.includes('hopital') ||
    t.includes('hospital') ||
    t.includes('sante') ||
    t.includes('clinic') ||
    t.includes('dispensaire') ||
    t.includes('health') ||
    t.includes('hgr')
  ) {
    return 'hopital_sante';
  }
  if (t.includes('ecole') || t.includes('school') || t.includes('universit') || t.includes('institut')) {
    return 'ecole_universite';
  }
  if (t.includes('marche') || t.includes('market') || t.includes('commer')) return 'marche_commerce';
  if (t.includes('pont') || t.includes('bridge') || t.includes('route') || t.includes('carrefour')) {
    return 'route_pont_carrefour';
  }
  if (t.includes('gare') || t.includes('port') || t.includes('aeroport') || t.includes('airport')) {
    return 'transport';
  }
  if (t.includes('admin') || t.includes('mairie') || t.includes('gouvernorat') || t.includes('tribunal')) {
    return 'batiment_administratif';
  }
  return 'batiment_administratif';
}

export function detectDuplicatesAgainstExisting(
  incoming: GeoFacility[],
  existing: GeoFacility[]
): DuplicateCandidate[] {
  const candidates: DuplicateCandidate[] = [];
  const seenPairs = new Set<string>();
  const combined = [...existing, ...incoming];

  for (const item of incoming) {
    for (const other of combined) {
      if (item.id === other.id) continue;
      if (item.category !== other.category) continue;
      const dist = haversineMeters(item.latitude, item.longitude, other.latitude, other.longitude);
      if (dist > 200) continue;
      const sim = diceSimilarity(item.name, other.name);
      if (dist <= 60 || sim >= 0.55) {
        const [a, b] = item.id < other.id ? [item.id, other.id] : [other.id, item.id];
        const key = `${a}__${b}`;
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        candidates.push({
          id: `dup-${a}-${b}`,
          facilityAId: a,
          facilityBId: b,
          distanceMeters: Math.round(dist),
          nameSimilarity: Number(sim.toFixed(2)),
          resolutionStatus: 'pending',
        });
      }
    }
  }
  return candidates;
}

export interface ComputedRoute {
  coordinates: Array<[number, number]>;
  distanceKm: number;
  estimatedMinutes: number;
  segmentsUsed: string[];
  usesRoadGraph: boolean;
  caveat: string;
}

export function computeRouteBetweenPoints(
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number
): ComputedRoute {
  const directKm = haversineMeters(startLat, startLng, endLat, endLng) / 1000;

  let startNode = ROAD_NETWORK_NODES[0];
  let startNodeDistKm = Infinity;
  let endNode = ROAD_NETWORK_NODES[0];
  let endNodeDistKm = Infinity;

  for (const n of ROAD_NETWORK_NODES) {
    const ds = haversineMeters(startLat, startLng, n.lat, n.lng) / 1000;
    if (ds < startNodeDistKm) {
      startNodeDistKm = ds;
      startNode = n;
    }
    const de = haversineMeters(endLat, endLng, n.lat, n.lng) / 1000;
    if (de < endNodeDistKm) {
      endNodeDistKm = de;
      endNode = n;
    }
  }

  // If endpoints are far from any mapped road node (> 60km) or same node with tiny distance, return honest fallback
  if (startNodeDistKm > 60 || endNodeDistKm > 60) {
    return {
      coordinates: [
        [startLat, startLng],
        [endLat, endLng],
      ],
      distanceKm: Number(directKm.toFixed(1)),
      estimatedMinutes: Math.max(2, Math.round((directKm / 35) * 60)),
      segmentsUsed: [],
      usesRoadGraph: false,
      caveat:
        'Couverture routière locale absente hors axes structurants : tracé estimatif à vol d’oiseau (à vérifier avec Geofabrik OSM).',
    };
  }

  // Dijkstra over bidirectional road edges
  const dist = new Map<string, number>();
  const prev = new Map<string, { nodeId: string; edgeLabel: string; mins: number } | null>();
  const unvisited = new Set<string>(ROAD_NETWORK_NODES.map((n) => n.id));

  for (const n of ROAD_NETWORK_NODES) {
    dist.set(n.id, Infinity);
    prev.set(n.id, null);
  }
  dist.set(startNode.id, 0);

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let minVal = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < minVal) {
        minVal = d;
        curr = id;
      }
    }
    if (!curr || minVal === Infinity || curr === endNode.id) break;
    unvisited.delete(curr);

    for (const edge of ROAD_NETWORK_EDGES) {
      const neighbor = edge.from === curr ? edge.to : edge.to === curr ? edge.from : null;
      if (!neighbor || !unvisited.has(neighbor)) continue;
      const alt = minVal + edge.distanceKm;
      if (alt < (dist.get(neighbor) ?? Infinity)) {
        dist.set(neighbor, alt);
        prev.set(neighbor, {
          nodeId: curr,
          edgeLabel: `${edge.roadName} (${edge.sourceCode})`,
          mins: edge.estimatedMinutes,
        });
      }
    }
  }

  const nodePath: string[] = [];
  const edgeLabels: string[] = [];
  let totalEdgeMins = 0;
  let step: string | undefined = endNode.id;

  while (step) {
    nodePath.unshift(step);
    const p = prev.get(step);
    if (!p) break;
    edgeLabels.unshift(p.edgeLabel);
    totalEdgeMins += p.mins;
    step = p.nodeId;
  }

  if (nodePath[0] !== startNode.id) {
    return {
      coordinates: [
        [startLat, startLng],
        [endLat, endLng],
      ],
      distanceKm: Number(directKm.toFixed(1)),
      estimatedMinutes: Math.max(2, Math.round((directKm / 35) * 60)),
      segmentsUsed: [],
      usesRoadGraph: false,
      caveat: 'Aucune liaison routière continue trouvée dans le graphe importé.',
    };
  }

  const nodeMap = new Map(ROAD_NETWORK_NODES.map((n) => [n.id, n]));
  const coords: Array<[number, number]> = [[startLat, startLng]];
  for (const nid of nodePath) {
    const n = nodeMap.get(nid);
    if (n) coords.push([n.lat, n.lng]);
  }
  coords.push([endLat, endLng]);

  const accessKm = startNodeDistKm + endNodeDistKm;
  const totalKm = (dist.get(endNode.id) ?? 0) + accessKm;
  const totalMins = totalEdgeMins + Math.round((accessKm / 30) * 60);

  return {
    coordinates: coords,
    distanceKm: Number(totalKm.toFixed(1)),
    estimatedMinutes: Math.max(2, totalMins),
    segmentsUsed: edgeLabels,
    usesRoadGraph: true,
    caveat:
      'Itinéraire calculé sur le graphe routier OSM / Banque mondiale disponible (raccordement terminal estimé).',
  };
}
