import React, { useMemo, useState } from 'react';
import { usePnc } from '../context/PncContext';
import {
  DATA_SOURCES_CATALOG,
  DRC_26_PROVINCES,
  FACILITY_CATEGORIES,
  MISSING_DATA_GAPS_REPORT,
} from '../data/drcGeoCatalog';
import type {
  DataOriginType,
  FacilityCategoryCode,
  GeoFacility,
  VerificationStatus,
} from '../types/pnc';

type RefTab = 'catalogue' | 'import' | 'validation';

export const ReferentielGeoView: React.FC = () => {
  const {
    geoFacilities,
    importBatches,
    duplicateCandidates,
    validationLogs,
    activeClearance,
    cloudSyncActive,
    currentUser,
    signInWithGoogle,
    signOutCloud,
    ingestGeoBatch,
    validateGeoFacility,
    resolveDuplicateCandidate,
    navigate,
  } = usePnc();

  const [activeTab, setActiveTab] = useState<RefTab>('validation');

  // Schema preview state
  const [schemaSql, setSchemaSql] = useState<string>('');
  const [schemaVisible, setSchemaVisible] = useState(false);

  // Import state
  const [selectedSourceCode, setSelectedSourceCode] = useState<string>('OSM_GEOFABRIK');
  const [selectedOriginType, setSelectedOriginType] = useState<DataOriginType>('communautaire_osm');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [grid3Province, setGrid3Province] = useState<string>('Kinshasa');
  const [importBusy, setImportBusy] = useState(false);
  const [importMessage, setImportMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );

  // Validation filter & edit modal state
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FacilityCategoryCode>('all');
  const [originFilter, setOriginFilter] = useState<'all' | DataOriginType>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [editingFacility, setEditingFacility] = useState<GeoFacility | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editCommune, setEditCommune] = useState('');
  const [editQuarter, setEditQuarter] = useState('');
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editStatus, setEditStatus] = useState<VerificationStatus>('a_verifier');
  const [editOfficialPnc, setEditOfficialPnc] = useState(false);
  const [editReason, setEditReason] = useState('');

  const stats = useMemo(() => {
    const total = geoFacilities.length;
    const toVerify = geoFacilities.filter((f) => f.verificationStatus === 'a_verifier').length;
    const verified = geoFacilities.filter((f) => f.verificationStatus === 'verifie').length;
    const disabled = geoFacilities.filter((f) => f.verificationStatus === 'desactive').length;
    const pendingDups = duplicateCandidates.filter((d) => d.resolutionStatus === 'pending').length;
    const provincesCovered = new Set(geoFacilities.map((f) => f.provinceCode)).size;
    return { total, toVerify, verified, disabled, pendingDups, provincesCovered };
  }, [geoFacilities, duplicateCandidates]);

  const filteredFacilities = useMemo(() => {
    return geoFacilities.filter((f) => {
      if (statusFilter !== 'all' && f.verificationStatus !== statusFilter) return false;
      if (provinceFilter !== 'all' && f.provinceCode !== provinceFilter) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (originFilter !== 'all' && f.originType !== originFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = `${f.name} ${f.provinceName} ${f.cityOrTerritory} ${f.communeOrSector} ${f.quarterOrVillage} ${f.externalSourceId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [geoFacilities, statusFilter, provinceFilter, categoryFilter, originFilter, searchTerm]);

  const openEditor = (fac: GeoFacility) => {
    setEditingFacility(fac);
    setEditName(fac.name);
    setEditAddress(fac.address);
    setEditCity(fac.cityOrTerritory);
    setEditCommune(fac.communeOrSector);
    setEditQuarter(fac.quarterOrVillage);
    setEditLat(String(fac.latitude));
    setEditLng(String(fac.longitude));
    setEditPhone(fac.phoneNumber);
    setEditStatus(fac.verificationStatus);
    setEditOfficialPnc(fac.isOfficialPnc);
    setEditReason('');
  };

  const handleSaveValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFacility) return;
    const latNum = Number(editLat);
    const lngNum = Number(editLng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;

    await validateGeoFacility(
      editingFacility.id,
      editStatus,
      editOfficialPnc,
      editReason.trim() || `Mise à jour administrative (${editStatus})`,
      {
        name: editName.trim(),
        address: editAddress.trim(),
        cityOrTerritory: editCity.trim(),
        communeOrSector: editCommune.trim(),
        quarterOrVillage: editQuarter.trim(),
        latitude: latNum,
        longitude: lngNum,
        phoneNumber: editPhone.trim(),
      }
    );
    setEditingFacility(null);
  };

  const handleLoadSchema = async () => {
    if (schemaVisible) {
      setSchemaVisible(false);
      return;
    }
    try {
      const res = await fetch('/api/schema/postgis');
      if (!res.ok) throw new Error('Erreur chargement schéma');
      const text = await res.text();
      setSchemaSql(text);
      setSchemaVisible(true);
    } catch {
      setImportMessage({
        tone: 'error',
        text: 'Impossible de charger le fichier db/postgis_schema.sql.',
      });
    }
  };

  const handleDownloadSchema = async () => {
    try {
      const res = await fetch('/api/schema/postgis');
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pnc_alerte_rdc_postgis.sql';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failure
    }
  };

  const handleFileImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setImportBusy(true);
    setImportMessage(null);
    try {
      const form = new FormData();
      form.append('file', selectedFile);
      form.append('sourceCode', selectedSourceCode);
      form.append('originType', selectedOriginType);
      form.append('importedBy', currentUser?.displayName || currentUser?.email || 'Opérateur');
      form.append('existingFacilitiesJson', JSON.stringify(geoFacilities.slice(0, 300)));

      const res = await fetch('/api/import/parse', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erreur lors de l'importation");
      }
      await ingestGeoBatch(data.batch, data.facilities, data.duplicates ?? []);
      setImportMessage({
        tone: 'success',
        text: `Import réussi : ${data.batch.recordsInserted} entité(s) ajoutée(s), ${data.batch.recordsRejected} rejet(s) hors-RDC, ${data.batch.recordsDuplicate} doublon(s) détecté(s).`,
      });
      setSelectedFile(null);
    } catch (err) {
      setImportMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : "Échec de l'importation.",
      });
    } finally {
      setImportBusy(false);
    }
  };

  const handleGrid3Sync = async () => {
    setImportBusy(true);
    setImportMessage(null);
    try {
      const res = await fetch(
        `/api/import/grid3-health-facilities?province=${encodeURIComponent(grid3Province)}&limit=20`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erreur API GRID3');
      }
      await ingestGeoBatch(data.batch, data.facilities, []);
      setImportMessage({
        tone: 'success',
        text: `Synchronisation GRID3 v9.0 (${grid3Province}) : ${data.facilities.length} structure(s) sanitaire(s) importée(s) en statut « à vérifier ».`,
      });
    } catch (err) {
      setImportMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erreur de connexion au service GRID3.',
      });
    } finally {
      setImportBusy(false);
    }
  };

  const statusBadge = (status: VerificationStatus) => {
    if (status === 'verifie') return 'bg-success-container text-on-success-container';
    if (status === 'a_verifier') return 'bg-warning-container text-on-warning-container';
    return 'bg-light-surface-container text-light-on-surface-variant';
  };

  const statusLabel = (status: VerificationStatus) => {
    if (status === 'verifie') return 'Vérifié';
    if (status === 'a_verifier') return 'À vérifier';
    return 'Désactivé';
  };

  const originBadge = (origin: DataOriginType, isOfficialPnc: boolean) => {
    if (isOfficialPnc) return { label: 'Officiel PNC', cls: 'bg-light-primary-container text-light-on-primary-container' };
    if (origin === 'institutionnel') return { label: 'Institutionnel', cls: 'bg-info-container text-on-info-container' };
    if (origin === 'communautaire_osm') return { label: 'Communautaire OSM', cls: 'bg-light-surface-container-high text-light-on-surface' };
    return { label: 'Terrain', cls: 'bg-light-surface-container text-light-on-surface-variant' };
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Référentiel National RDC &amp; Validation
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Catalogue des 26 provinces, schéma PostGIS, importation multi-formats et validation administrative
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cloudSyncActive && currentUser ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-success-container text-on-success-container">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                cloud_done
              </span>
              <span className="font-label text-label-sm">
                Synchronisé ({currentUser.email})
              </span>
              <button
                type="button"
                onClick={() => void signOutCloud()}
                className="underline font-label text-label-sm ml-1"
              >
                Déconnecter
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-3.5 py-2 rounded-md border border-light-primary text-light-primary hover:bg-light-secondary-container font-label text-label-md inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                cloud_upload
              </span>
              <span>Activer la synchro Supabase</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('map')}
            className="px-3.5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md inline-flex items-center gap-1.5 hover:bg-light-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              map
            </span>
            <span>Ouvrir la carte 26 provinces</span>
          </button>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-5">
        {/* KPI strip */}
        <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              Provinces couvertes
            </span>
            <span className="font-display text-headline-lg text-light-on-surface tabular-nums">
              {stats.provincesCovered} / 26
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              Infrastructures indexées
            </span>
            <span className="font-display text-headline-lg text-light-on-surface tabular-nums">
              {stats.total}
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-warning block">À vérifier</span>
            <span className="font-display text-headline-lg text-warning tabular-nums">
              {stats.toVerify}
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-success block">Vérifiées</span>
            <span className="font-display text-headline-lg text-success tabular-nums">
              {stats.verified}
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-3.5">
            <span className="font-label text-label-sm text-sos-red block">Doublons en attente</span>
            <span className="font-display text-headline-lg text-sos-red tabular-nums">
              {stats.pendingDups}
            </span>
          </div>
        </section>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Sections du référentiel national"
          className="flex flex-wrap items-center gap-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-1.5 w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'validation'}
            onClick={() => setActiveTab('validation')}
            className={`px-4 py-2 rounded-sm font-label text-label-md transition-colors ${
              activeTab === 'validation'
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Validation &amp; Doublons ({stats.toVerify + stats.pendingDups})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'import'}
            onClick={() => setActiveTab('import')}
            className={`px-4 py-2 rounded-sm font-label text-label-md transition-colors ${
              activeTab === 'import'
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Importation (CSV / GeoJSON / Shapefile / GRID3)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalogue'}
            onClick={() => setActiveTab('catalogue')}
            className={`px-4 py-2 rounded-sm font-label text-label-md transition-colors ${
              activeTab === 'catalogue'
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Catalogue, Licences, Lacunes &amp; SQL/PostGIS
          </button>
        </div>

        {/* TAB 1: VALIDATION & DUPLICATES */}
        {activeTab === 'validation' && (
          <div className="flex flex-col gap-5">
            {!activeClearance.canValidateFacilities && (
              <div className="px-4 py-3 rounded-md bg-warning-container text-on-warning-container font-body text-body-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  lock
                </span>
                <span>
                  Votre profil actuel ({activeClearance.label}) est en lecture seule pour la validation des établissements. Passez en profil Commandement Provincial ou Superviseur National sur la carte pour valider.
                </span>
              </div>
            )}

            {/* Filters */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher nom, commune, P-code..."
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <select
                aria-label="Filtrer par province"
                value={provinceFilter}
                onChange={(e) => setProvinceFilter(e.target.value)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="all">Toutes les 26 provinces</option>
                {DRC_26_PROVINCES.map((p) => (
                  <option key={p.pcode} value={p.pcode}>
                    {p.pcode} — {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrer par catégorie"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | FacilityCategoryCode)
                }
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
                aria-label="Filtrer par statut"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | VerificationStatus)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="all">Tous statuts</option>
                <option value="a_verifier">À vérifier</option>
                <option value="verifie">Vérifié</option>
                <option value="desactive">Désactivé</option>
              </select>
              <select
                aria-label="Filtrer par origine"
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as 'all' | DataOriginType)}
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                <option value="all">Toutes origines</option>
                <option value="officiel_pnc">Officiel PNC</option>
                <option value="institutionnel">Institutionnel (GRID3 / MSP)</option>
                <option value="communautaire_osm">Communautaire (OSM)</option>
                <option value="terrain">Terrain</option>
              </select>
            </section>

            {/* Facilities Table */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
              <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Répertoire des infrastructures ({filteredFacilities.length})
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Les points OSM restent « À vérifier » &amp; non-officiels jusqu’à décision PNC.
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Établissement / ID source
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Catégorie
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Province &amp; Subdivision
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Origine &amp; Source
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Statut
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredFacilities.map((fac) => {
                      const cat = FACILITY_CATEGORIES.find((c) => c.code === fac.category);
                      const orig = originBadge(fac.originType, fac.isOfficialPnc);
                      return (
                        <tr key={fac.id}>
                          <td className="px-4 py-3">
                            <p className="font-headline text-title-sm text-light-on-surface">
                              {fac.name}
                            </p>
                            <p className="font-mono text-body-sm text-light-on-surface-variant">
                              {fac.externalSourceId} · {fac.latitude.toFixed(4)},{' '}
                              {fac.longitude.toFixed(4)}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface">
                            {cat?.label ?? fac.category}
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                            <span className="text-light-on-surface font-medium">
                              {fac.provinceName} ({fac.provinceCode})
                            </span>
                            <br />
                            {fac.cityOrTerritory}
                            {fac.communeOrSector ? ` · ${fac.communeOrSector}` : ''}
                            {fac.quarterOrVillage ? ` · ${fac.quarterOrVillage}` : ''}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full font-label text-label-sm ${orig.cls}`}
                            >
                              {orig.label}
                            </span>
                            <p className="font-mono text-body-sm text-light-on-surface-variant mt-1">
                              {fac.sourceCode}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusBadge(
                                fac.verificationStatus
                              )}`}
                            >
                              {statusLabel(fac.verificationStatus)}
                            </span>
                            {fac.lastVerifiedAt && (
                              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                                Vérifié le {fac.lastVerifiedAt}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {activeClearance.canValidateFacilities &&
                                fac.verificationStatus !== 'verifie' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void validateGeoFacility(
                                        fac.id,
                                        'verifie',
                                        fac.category === 'commissariat_police' &&
                                          fac.originType === 'officiel_pnc',
                                        'Validation administrative directe'
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-sm bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90"
                                  >
                                    Vérifier
                                  </button>
                                )}
                              {activeClearance.canValidateFacilities &&
                                fac.verificationStatus !== 'desactive' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void validateGeoFacility(
                                        fac.id,
                                        'desactive',
                                        false,
                                        'Désactivation administrative'
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container"
                                  >
                                    Désactiver
                                  </button>
                                )}
                              {activeClearance.canValidateFacilities && (
                                <button
                                  type="button"
                                  onClick={() => openEditor(fac)}
                                  className="px-2.5 py-1 rounded-sm border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-secondary-container"
                                >
                                  Éditer
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Duplicate Candidates + Validation Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Détection &amp; arbitrage des doublons ({duplicateCandidates.length})
                </h2>
                {duplicateCandidates.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Aucun doublon suspect détecté (seuil : distance ≤ 200 m ou nom similaire dans la même catégorie).
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {duplicateCandidates.map((dup) => {
                      const facA = geoFacilities.find((f) => f.id === dup.facilityAId);
                      const facB = geoFacilities.find((f) => f.id === dup.facilityBId);
                      if (!facA || !facB) return null;
                      return (
                        <article
                          key={dup.id}
                          className="border border-light-outline-variant rounded-md p-3 flex flex-col gap-2 bg-light-surface-container-low"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-body-sm text-sos-red">
                              Distance : {dup.distanceMeters} m · Similarité nom :{' '}
                              {Math.round(dup.nameSimilarity * 100)}%
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm">
                              {dup.resolutionStatus === 'pending'
                                ? 'À arbitrer'
                                : dup.resolutionStatus === 'merged'
                                ? 'Fusionné'
                                : 'Conservés distincts'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-body-sm">
                            <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                              <p className="font-headline text-title-sm">{facA.name}</p>
                              <p className="text-light-on-surface-variant">
                                {facA.sourceCode} · {statusLabel(facA.verificationStatus)}
                              </p>
                            </div>
                            <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                              <p className="font-headline text-title-sm">{facB.name}</p>
                              <p className="text-light-on-surface-variant">
                                {facB.sourceCode} · {statusLabel(facB.verificationStatus)}
                              </p>
                            </div>
                          </div>
                          {dup.resolutionStatus === 'pending' &&
                            activeClearance.canValidateFacilities && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    resolveDuplicateCandidate(dup.id, 'merge', facA.id)
                                  }
                                  className="px-2.5 py-1 rounded-sm bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                                >
                                  Garder A &amp; désactiver B
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    resolveDuplicateCandidate(dup.id, 'merge', facB.id)
                                  }
                                  className="px-2.5 py-1 rounded-sm bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                                >
                                  Garder B &amp; désactiver A
                                </button>
                                <button
                                  type="button"
                                  onClick={() => resolveDuplicateCandidate(dup.id, 'distinct')}
                                  className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm"
                                >
                                  Lieux distincts
                                </button>
                              </div>
                            )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-3">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Journal d&apos;audit des validations
                </h2>
                <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
                  {validationLogs.map((log) => (
                    <div
                      key={log.id}
                      className="border border-light-outline-variant rounded-md p-2.5 flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="font-headline text-title-sm text-light-on-surface">
                          {log.facilityName}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {statusLabel(log.previousStatus)} → {statusLabel(log.newStatus)} ·{' '}
                          {log.reason}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-label text-label-sm text-light-on-surface block">
                          {log.reviewer}
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant">
                          {log.reviewedAt.slice(0, 10)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: MULTI-FORMAT IMPORT */}
        {activeTab === 'import' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Importateur serveur (CSV, GeoJSON, Shapefile .zip)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Contrôle automatique : emprise RDC, préservation des P-codes/ID sources, détection des doublons et séparation Zones de Santé / Communes.
                </p>
              </div>

              <form onSubmit={handleFileImport} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">
                    Source &amp; Licence déclarée
                  </span>
                  <select
                    value={selectedSourceCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setSelectedSourceCode(code);
                      if (code === 'OSM_GEOFABRIK') setSelectedOriginType('communautaire_osm');
                      else if (code === 'PNC_INTERNE') setSelectedOriginType('officiel_pnc');
                      else setSelectedOriginType('institutionnel');
                    }}
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="OSM_GEOFABRIK">Geofabrik OpenStreetMap (ODbL 1.0)</option>
                    <option value="OCHA_COD_AB">OCHA / HDX COD-AB (CC BY 4.0)</option>
                    <option value="GRID3_CORE">GRID3 RDC (CC BY 4.0)</option>
                    <option value="GRID3_HF_V9">GRID3 Health Facilities v9.0 (CC BY 4.0)</option>
                    <option value="WB_ROADS">Banque mondiale Routes (CC BY 4.0)</option>
                    <option value="PNC_INTERNE">Répertoire Interne PNC (Officiel)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">
                    Fichier (.csv, .geojson, .json ou Shapefile .zip)
                  </span>
                  <input
                    type="file"
                    accept=".csv,.geojson,.json,.zip"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="p-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={!selectedFile || importBusy}
                  className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md disabled:opacity-50 hover:bg-light-primary"
                >
                  {importBusy ? 'Analyse et validation en cours...' : 'Analyser & importer le fichier'}
                </button>
              </form>

              <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-3">
                <h3 className="font-headline text-title-sm text-light-on-surface">
                  Connecteur direct GRID3 Health Facilities v9.0 (ArcGIS FeatureServer)
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Province à synchroniser depuis GRID3"
                    value={grid3Province}
                    onChange={(e) => setGrid3Province(e.target.value)}
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm flex-1"
                  >
                    {DRC_26_PROVINCES.map((p) => (
                      <option key={p.pcode} value={p.name}>
                        {p.name} ({p.pcode})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => void handleGrid3Sync()}
                    className="min-h-10 px-4 py-2 rounded-md border border-light-primary text-light-primary hover:bg-light-secondary-container font-label text-label-md disabled:opacity-50"
                  >
                    Importer depuis GRID3 v9.0
                  </button>
                </div>
              </div>

              {importMessage && (
                <p
                  className={`px-3 py-2.5 rounded-md font-body text-body-sm ${
                    importMessage.tone === 'success'
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-sos-container text-on-sos-container'
                  }`}
                >
                  {importMessage.text}
                </p>
              )}
            </section>

            {/* Import Batch History */}
            <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Historique et traçabilité des lots d&apos;importation
              </h2>
              <div className="flex flex-col gap-3">
                {importBatches.map((b) => (
                  <article
                    key={b.id}
                    className="border border-light-outline-variant rounded-md p-3 bg-light-surface-container-low flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-title-sm text-light-on-surface">
                        {b.fileName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
                        {b.fileFormat} · {b.sourceCode}
                      </span>
                    </div>
                    <p className="font-mono text-body-sm text-light-on-surface-variant">
                      Lus : {b.recordsRead} · Intégrés : {b.recordsInserted} · Rejets :{' '}
                      {b.recordsRejected} · Doublons : {b.recordsDuplicate}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Par {b.importedBy} le {b.importedAt.slice(0, 16).replace('T', ' ')}
                    </p>
                    {b.warnings.length > 0 && (
                      <ul className="list-disc pl-5 text-body-sm text-warning">
                        {b.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: CATALOGUE, GAPS & POSTGIS SCHEMA */}
        {activeTab === 'catalogue' && (
          <div className="flex flex-col gap-6">
            {/* PostGIS Schema Box */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Schéma SQL / PostGIS national (PostgreSQL 16 + PostGIS + pg_trgm)
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Inclut la hiérarchie des 26 provinces, la séparation stricte des Zones de Santé, les contraintes d’emprise RDC et la fonction de dédoublonnage spatial.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleLoadSchema()}
                    className="px-3.5 py-2 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container"
                  >
                    {schemaVisible ? 'Masquer le SQL' : 'Afficher le schéma SQL/PostGIS'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadSchema()}
                    className="px-3.5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary"
                  >
                    Télécharger .sql
                  </button>
                </div>
              </div>
              {schemaVisible && (
                <pre className="p-4 rounded-md bg-brand-navy text-on-brand-navy font-mono text-body-sm overflow-x-auto max-h-96">
                  {schemaSql}
                </pre>
              )}
            </section>

            {/* Missing Data Report */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
              <div className="px-4 py-3.5 border-b border-light-outline-variant">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Rapport sur les données manquantes ou incomplètes (26 provinces)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Catégorie
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Couverture
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Éléments manquants identifiés
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Action recommandée
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {MISSING_DATA_GAPS_REPORT.map((gap) => (
                      <tr key={gap.category}>
                        <td className="px-4 py-3 font-headline text-title-sm text-light-on-surface">
                          {gap.category}
                          <p className="font-body text-body-sm text-light-on-surface-variant font-normal mt-0.5">
                            Sources : {gap.availableSources}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${
                              gap.coverageStatus === 'Complète (26 prov.)'
                                ? 'bg-success-container text-on-success-container'
                                : gap.coverageStatus === 'Partielle'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-sos-container text-on-sos-container'
                            }`}
                          >
                            {gap.coverageStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm text-light-on-surface">
                          {gap.missingElements}
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                          {gap.actionRequired}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Sources & Licenses Catalog */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {DATA_SOURCES_CATALOG.map((src) => (
                <article
                  key={src.code}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-title-sm text-light-on-surface">
                        {src.name}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {src.provider}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm shrink-0">
                      {src.licenseCode}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface">
                    {src.licenseSummary}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    <strong className="text-light-on-surface">Attribution :</strong>{' '}
                    {src.attributionRequired}
                  </p>
                  <p className="font-mono text-body-sm text-light-on-surface-variant break-all">
                    {src.url}
                  </p>
                  <p className="font-body text-body-sm text-warning">{src.notes}</p>
                </article>
              ))}
            </section>
          </div>
        )}
      </main>

      {/* Edit & Validate Modal */}
      {editingFacility && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-fac-title"
          className="fixed inset-0 z-50 bg-brand-navy/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleSaveValidation(e)}
            className="w-full max-w-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 id="edit-fac-title" className="font-headline text-headline-md text-light-on-surface">
                Validation administrative
              </h2>
              <button
                type="button"
                onClick={() => setEditingFacility(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface"
              >
                Fermer
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-label-md">Nom officiel</span>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Ville / Territoire</span>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Commune / Secteur / Chefferie</span>
                <input
                  type="text"
                  value={editCommune}
                  onChange={(e) => setEditCommune(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Quartier / Groupement / Village</span>
                <input
                  type="text"
                  value={editQuarter}
                  onChange={(e) => setEditQuarter(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Téléphone vérifié (laisser vide si inconnu)</span>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Ne jamais saisir un numéro non vérifié"
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-label-md">Adresse</span>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Latitude (RDC : -13.5 à 5.5)</span>
                <input
                  type="number"
                  step="0.000001"
                  min={-13.5}
                  max={5.5}
                  required
                  value={editLat}
                  onChange={(e) => setEditLat(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Longitude (RDC : 12.0 à 31.5)</span>
                <input
                  type="number"
                  step="0.000001"
                  min={12.0}
                  max={31.5}
                  required
                  value={editLng}
                  onChange={(e) => setEditLng(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Statut de vérification</span>
                <select
                  value={editStatus}
                  onChange={(e) => {
                    const next = e.target.value as VerificationStatus;
                    setEditStatus(next);
                    if (next !== 'verifie') setEditOfficialPnc(false);
                  }}
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                >
                  <option value="a_verifier">À vérifier</option>
                  <option value="verifie">Vérifié</option>
                  <option value="desactive">Désactivé</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={editStatus !== 'verifie'}
                  checked={editOfficialPnc}
                  onChange={(e) => setEditOfficialPnc(e.target.checked)}
                />
                <span className="font-body text-body-sm">
                  Reconnu officiellement par la PNC
                </span>
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-label-md">Motif / Note de vérification</span>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Ex. Confirmation terrain par commandement provincial"
                  className="px-3 py-2 rounded-md border border-light-outline-variant text-body-sm"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingFacility(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-md"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary"
              >
                Enregistrer la décision
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
