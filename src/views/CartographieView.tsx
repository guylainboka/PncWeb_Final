import L from 'leaflet';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePnc } from '../context/PncContext';
import {
  DRC_26_PROVINCES,
  FACILITY_CATEGORIES,
  INITIAL_HEALTH_ZONES,
  INITIAL_SUBDIVISIONS,
} from '../data/drcGeoCatalog';
import type { FacilityCategoryCode, VerificationStatus } from '../types/pnc';
import { computeRouteBetweenPoints, type ComputedRoute } from '../utils/geoImportEngine';

function parseGpsCoords(gpsText: string, fallbackCommune: string): [number, number] {
  const m = gpsText.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (m) {
    return [Number(m[1]), Number(m[2])];
  }
  const sub = INITIAL_SUBDIVISIONS.find(
    (s) => s.name.toLowerCase() === fallbackCommune.toLowerCase()
  );
  return sub ? [sub.lat, sub.lng] : [-4.325, 15.312];
}

export const CartographieView: React.FC = () => {
  const {
    reports,
    geoFacilities,
    activeClearance,
    navigate,
  } = usePnc();

  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FacilityCategoryCode>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [showHealthZones, setShowHealthZones] = useState<boolean>(false);
  const [showAlerts, setShowAlerts] = useState<boolean>(true);
  const [subdivisionQuery, setSubdivisionQuery] = useState<string>('');

  // Route calculation state
  const [routeFromId, setRouteFromId] = useState<string>('');
  const [routeToId, setRouteToId] = useState<string>('');
  const [activeRoute, setActiveRoute] = useState<ComputedRoute | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    provinces: L.LayerGroup;
    healthZones: L.LayerGroup;
    facilities: L.LayerGroup;
    alerts: L.LayerGroup;
    route: L.LayerGroup;
  } | null>(null);

  // Filter alerts strictly according to user RBAC clearance
  const permittedAlerts = useMemo(() => {
    return reports.filter((r) => {
      const provCode = r.provinceCode || 'CD10';
      if (activeClearance.provinceCode !== 'ALL' && provCode !== activeClearance.provinceCode) {
        return false;
      }
      if (
        activeClearance.communeName !== 'ALL' &&
        r.commune.toLowerCase() !== activeClearance.communeName.toLowerCase()
      ) {
        return false;
      }
      if (selectedProvinceCode !== 'ALL' && provCode !== selectedProvinceCode) {
        return false;
      }
      return true;
    });
  }, [reports, activeClearance, selectedProvinceCode]);

  const hiddenByPermissionCount = useMemo(() => {
    return reports.filter((r) => {
      const provCode = r.provinceCode || 'CD10';
      if (activeClearance.provinceCode !== 'ALL' && provCode !== activeClearance.provinceCode) {
        return true;
      }
      if (
        activeClearance.communeName !== 'ALL' &&
        r.commune.toLowerCase() !== activeClearance.communeName.toLowerCase()
      ) {
        return true;
      }
      return false;
    }).length;
  }, [reports, activeClearance]);

  const filteredFacilities = useMemo(() => {
    return geoFacilities.filter((f) => {
      if (selectedProvinceCode !== 'ALL' && f.provinceCode !== selectedProvinceCode) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && f.verificationStatus !== statusFilter) return false;
      return true;
    });
  }, [geoFacilities, selectedProvinceCode, categoryFilter, statusFilter]);

  const activeRouteFromId =
    routeFromId ||
    (permittedAlerts[0]
      ? `alert:${permittedAlerts[0].reference}`
      : geoFacilities[0]?.id ?? '');
  const activeRouteToId =
    routeToId ||
    geoFacilities.find((f) => f.verificationStatus !== 'desactive')?.id ||
    '';

  const matchingSubdivisions = useMemo(() => {
    const q = subdivisionQuery.trim().toLowerCase();
    if (!q) return [];
    const provMatches = DRC_26_PROVINCES.filter(
      (p) => p.name.toLowerCase().includes(q) || p.pcode.toLowerCase().includes(q)
    ).map((p) => ({
      id: p.pcode,
      label: `${p.name} (Province · ${p.pcode})`,
      lat: p.centroid[0],
      lng: p.centroid[1],
      provinceCode: p.pcode,
      zoom: 7,
    }));

    const subMatches = INITIAL_SUBDIVISIONS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.pcode.toLowerCase().includes(q)
    ).map((s) => ({
      id: s.id,
      label: `${s.name} (${s.level} · ${s.parentName})`,
      lat: s.lat,
      lng: s.lng,
      provinceCode: s.provinceCode,
      zoom: 13,
    }));

    return [...provMatches, ...subMatches].slice(0, 8);
  }, [subdivisionQuery]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-2.8, 22.5],
      zoom: 5,
      minZoom: 4,
      maxZoom: 18,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors | OCHA COD-AB / GRID3',
      maxZoom: 18,
    }).addTo(map);

    layersRef.current = {
      provinces: L.layerGroup().addTo(map),
      healthZones: L.layerGroup().addTo(map),
      facilities: L.layerGroup().addTo(map),
      alerts: L.layerGroup().addTo(map),
      route: L.layerGroup().addTo(map),
    };
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Sync Province Polygons Layer (26 provinces)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;

    layers.provinces.clearLayers();

    for (const prov of DRC_26_PROVINCES) {
      const isSelected = selectedProvinceCode === prov.pcode;
      const poly = L.polygon(prov.polygon, {
        color: isSelected ? '#0A1A44' : '#505D89',
        weight: isSelected ? 2.5 : 1,
        fillColor: isSelected ? '#1045B8' : '#DBE1FF',
        fillOpacity: isSelected ? 0.22 : 0.08,
      });

      poly.bindTooltip(
        `${prov.name} (${prov.pcode}) — Chef-lieu : ${prov.capital}`,
        { sticky: true }
      );

      poly.on('click', () => {
        setSelectedProvinceCode(prov.pcode);
        map.fitBounds(poly.getBounds(), { padding: [24, 24], maxZoom: 8 });
      });

      poly.addTo(layers.provinces);
    }

    if (selectedProvinceCode !== 'ALL') {
      const target = DRC_26_PROVINCES.find((p) => p.pcode === selectedProvinceCode);
      if (target) {
        map.setView(target.centroid, target.pcode === 'CD10' ? 11 : 7, { animate: true });
      }
    }
  }, [selectedProvinceCode]);

  // Sync Health Zones Layer (strictly separate from communes)
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.healthZones.clearLayers();
    if (!showHealthZones) return;

    for (const hz of INITIAL_HEALTH_ZONES) {
      if (selectedProvinceCode !== 'ALL' && hz.provinceCode !== selectedProvinceCode) continue;
      L.circle([hz.lat, hz.lng], {
        radius: 2600,
        color: '#0F766E',
        dashArray: '5, 5',
        weight: 2,
        fillColor: '#14B8A6',
        fillOpacity: 0.12,
      })
        .bindPopup(
          `<strong>${hz.name}</strong><br/><span style="font-size:12px">Découpage sanitaire (${hz.pcodeSante}) — ≠ Commune/Quartier.<br/>Recouvrement admin : ${hz.intersectingAdminNames.join(', ')}</span>`
        )
        .addTo(layers.healthZones);
    }
  }, [showHealthZones, selectedProvinceCode]);

  // Sync Facilities Layer
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.facilities.clearLayers();

    for (const fac of filteredFacilities) {
      const cat = FACILITY_CATEGORIES.find((c) => c.code === fac.category);
      const color =
        fac.verificationStatus === 'desactive'
          ? '#747685'
          : fac.verificationStatus === 'a_verifier'
          ? '#C2410C'
          : cat?.color ?? '#1045B8';

      const marker = L.circleMarker([fac.latitude, fac.longitude], {
        radius: fac.isOfficialPnc ? 8 : 6.5,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: fac.verificationStatus === 'desactive' ? 0.45 : 0.95,
      });

      const statusText =
        fac.verificationStatus === 'verifie'
          ? 'Vérifié'
          : fac.verificationStatus === 'a_verifier'
          ? 'À vérifier'
          : 'Désactivé';

      const officialText = fac.isOfficialPnc
        ? 'Reconnu Officiel PNC'
        : fac.originType === 'communautaire_osm'
        ? 'Source communautaire OSM (Non reconnu PNC)'
        : 'Source institutionnelle';

      marker.bindPopup(
        `<div style="min-width:210px">
          <strong>${fac.name}</strong><br/>
          <span style="font-size:12px;color:#434653">${cat?.label ?? fac.category}</span><br/>
          <span style="font-size:12px"><b>Statut :</b> ${statusText} · ${officialText}</span><br/>
          <span style="font-size:12px"><b>Territoire :</b> ${fac.provinceName} (${fac.provinceCode}) ${fac.communeOrSector ? `· ${fac.communeOrSector}` : ''}</span><br/>
          <span style="font-size:11px;color:#747685">Source : ${fac.sourceCode} (${fac.externalSourceId})</span>
        </div>`
      );
      marker.addTo(layers.facilities);
    }
  }, [filteredFacilities]);

  // Sync Permitted PNC Alerts Layer
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.alerts.clearLayers();
    if (!showAlerts) return;

    for (const alert of permittedAlerts) {
      const [lat, lng] = parseGpsCoords(alert.gps, alert.commune);
      const color = alert.isSos ? '#D32F2F' : '#C2410C';
      const marker = L.circleMarker([lat, lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: color,
        fillOpacity: 1,
      });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '210px';
      popupEl.innerHTML = `
        <strong style="color:#991B1B">${alert.reference} — ${alert.typeLabel}</strong><br/>
        <span style="font-size:12px">${alert.location}</span><br/>
        <span style="font-size:12px"><b>Priorité :</b> ${alert.priority} · <b>État :</b> ${alert.statusLabel}</span><br/>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Ouvrir le dossier SOS';
      btn.style.cssText =
        'margin-top:6px;padding:4px 8px;background:#1045B8;color:#fff;border:none;border-radius:4px;font-size:12px;cursor:pointer;';
      btn.onclick = () => navigate('alert-detail', { alertRef: alert.reference });
      popupEl.appendChild(btn);

      marker.bindPopup(popupEl);
      marker.addTo(layers.alerts);
    }
  }, [permittedAlerts, showAlerts, navigate]);

  // Sync Route Polyline Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;
    layers.route.clearLayers();
    if (!activeRoute) return;

    const poly = L.polyline(activeRoute.coordinates, {
      color: activeRoute.usesRoadGraph ? '#1045B8' : '#C2410C',
      weight: 4,
      dashArray: activeRoute.usesRoadGraph ? undefined : '8, 6',
    }).addTo(layers.route);

    map.fitBounds(poly.getBounds(), { padding: [36, 36] });
  }, [activeRoute]);

  const handleComputeRoute = () => {
    const resolveEndpoint = (token: string): [number, number] | null => {
      if (token.startsWith('alert:')) {
        const ref = token.slice(6);
        const rep = permittedAlerts.find((r) => r.reference === ref);
        if (!rep) return null;
        return parseGpsCoords(rep.gps, rep.commune);
      }
      const fac = geoFacilities.find((f) => f.id === token);
      return fac ? [fac.latitude, fac.longitude] : null;
    };

    const start = resolveEndpoint(activeRouteFromId);
    const end = resolveEndpoint(activeRouteToId);
    if (!start || !end) return;

    const result = computeRouteBetweenPoints(start[0], start[1], end[0], end[1]);
    setActiveRoute(result);
  };

  const handleJumpToSubdivision = (item: {
    lat: number;
    lng: number;
    provinceCode: string;
    zoom: number;
  }) => {
    setSelectedProvinceCode(item.provinceCode);
    setSubdivisionQuery('');
    mapInstanceRef.current?.setView([item.lat, item.lng], item.zoom, { animate: true });
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Cartographie nationale — 26 provinces de la RDC
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Subdivisions administratives, infrastructures vérifiées/à vérifier, itinéraires et alertes filtrées par habilitation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant mr-1.5">
              Habilitation :
            </span>
            <span className="font-medium text-light-on-surface">{activeClearance.label}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('referentiel')}
            className="px-3 py-2 rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-secondary-container"
          >
            Gérer &amp; Valider les lieux
          </button>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-5">
        {/* Search & Filters */}
        <section
          aria-label="Recherche et filtres nationaux"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 relative"
        >
          <div className="relative lg:col-span-2">
            <input
              type="search"
              value={subdivisionQuery}
              onChange={(e) => setSubdivisionQuery(e.target.value)}
              placeholder="Rechercher province, ville, territoire, commune, quartier..."
              className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
            {matchingSubdivisions.length > 0 && (
              <ul className="absolute left-0 right-0 top-11 z-40 bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-md divide-y divide-light-outline-variant max-h-60 overflow-y-auto">
                {matchingSubdivisions.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleJumpToSubdivision(item)}
                      className="w-full text-left px-3 py-2 text-body-sm hover:bg-light-surface-container-low"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <select
            aria-label="Province"
            value={selectedProvinceCode}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedProvinceCode(val);
              if (val === 'ALL') {
                mapInstanceRef.current?.setView([-2.8, 22.5], 5, { animate: true });
              }
            }}
            className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            <option value="ALL">Toutes les 26 provinces (RDC)</option>
            {DRC_26_PROVINCES.map((p) => (
              <option key={p.pcode} value={p.pcode}>
                {p.pcode} — {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Catégorie d'infrastructure"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | FacilityCategoryCode)}
            className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            <option value="all">Toutes catégories (10)</option>
            {FACILITY_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Statut de vérification"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | VerificationStatus)}
            className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            <option value="all">Tous statuts (Vérifié + À vérifier)</option>
            <option value="verifie">Vérifiés uniquement</option>
            <option value="a_verifier">À vérifier uniquement</option>
            <option value="desactive">Désactivés</option>
          </select>
        </section>

        {/* Map Canvas + Right Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-4 text-body-sm">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAlerts}
                    onChange={(e) => setShowAlerts(e.target.checked)}
                  />
                  <span>Alertes PNC autorisées ({permittedAlerts.length})</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showHealthZones}
                    onChange={(e) => setShowHealthZones(e.target.checked)}
                  />
                  <span>Zones de Santé (couche sanitaire distincte)</span>
                </label>
              </div>
              {hiddenByPermissionCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  {hiddenByPermissionCount} alerte(s) masquée(s) hors périmètre
                </span>
              )}
            </div>

            <div
              ref={mapContainerRef}
              className="w-full h-[540px] rounded-md border border-light-outline-variant z-10"
            />
          </section>

          <aside className="lg:col-span-4 flex flex-col gap-4">
            {/* Route Calculator */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Calcul d&apos;itinéraire d&apos;intervention
              </h2>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Point de départ (Alerte ou lieu)
                </span>
                <select
                  value={activeRouteFromId}
                  onChange={(e) => setRouteFromId(e.target.value)}
                  className="px-2.5 py-2 rounded-md border border-light-outline-variant text-body-sm bg-light-surface-container-low"
                >
                  {permittedAlerts.length === 0 && geoFacilities.length === 0 && (
                    <option value="">Aucune alerte ou infrastructure disponible</option>
                  )}
                  {permittedAlerts.map((a) => (
                    <option key={a.reference} value={`alert:${a.reference}`}>
                      Alerte {a.reference} — {a.commune}
                    </option>
                  ))}
                  {geoFacilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.provinceName})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Destination (Commissariat / Hôpital)
                </span>
                <select
                  value={activeRouteToId}
                  onChange={(e) => setRouteToId(e.target.value)}
                  className="px-2.5 py-2 rounded-md border border-light-outline-variant text-body-sm bg-light-surface-container-low"
                >
                  {geoFacilities.filter((f) => f.verificationStatus !== 'desactive').length === 0 && (
                    <option value="">Aucune infrastructure active</option>
                  )}
                  {geoFacilities
                    .filter((f) => f.verificationStatus !== 'desactive')
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.provinceName})
                      </option>
                    ))}
                </select>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!activeRouteFromId || !activeRouteToId}
                  onClick={handleComputeRoute}
                  className="flex-1 py-2 px-3 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary disabled:opacity-50"
                >
                  Calculer l&apos;itinéraire
                </button>
                {activeRoute && (
                  <button
                    type="button"
                    onClick={() => setActiveRoute(null)}
                    className="py-2 px-3 rounded-md border border-light-outline-variant font-label text-label-md"
                  >
                    Effacer
                  </button>
                )}
              </div>

              {activeRoute && (
                <div className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1.5 text-body-sm">
                  <p className="font-headline text-title-sm text-light-on-surface">
                    Distance : {activeRoute.distanceKm} km · Durée est. :{' '}
                    {activeRoute.estimatedMinutes} min
                  </p>
                  {activeRoute.segmentsUsed.length > 0 && (
                    <p className="text-light-on-surface-variant">
                      Axes : {activeRoute.segmentsUsed.join(' → ')}
                    </p>
                  )}
                  <p className="text-warning">{activeRoute.caveat}</p>
                </div>
              )}
            </section>

            {/* Legend & Reliability Rules */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-2.5">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Légende &amp; Fiabilité
              </h2>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-sos-red inline-block" />
                  Alertes SOS / Incidents autorisés
                </span>
                <span className="font-mono">{permittedAlerts.length}</span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-light-primary-container inline-block" />
                  Commissariats vérifiés PNC
                </span>
                <span className="font-mono">
                  {
                    filteredFacilities.filter(
                      (f) => f.category === 'commissariat_police' && f.verificationStatus === 'verifie'
                    ).length
                  }
                </span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-warning inline-block" />
                  Points à vérifier (OSM / Imports)
                </span>
                <span className="font-mono">
                  {filteredFacilities.filter((f) => f.verificationStatus === 'a_verifier').length}
                </span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-success inline-block" />
                  Hôpitaux / Infrastructures vérifiées
                </span>
                <span className="font-mono">
                  {
                    filteredFacilities.filter(
                      (f) => f.category !== 'commissariat_police' && f.verificationStatus === 'verifie'
                    ).length
                  }
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant border-t border-light-outline-variant pt-2">
                Les Zones de Santé (OCHA ADM3 / GRID3) sont isolées dans une couche distincte et ne sont jamais assimilées à des communes ou quartiers.
              </p>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
};
