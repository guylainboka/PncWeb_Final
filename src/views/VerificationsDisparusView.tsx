import React, { useState } from 'react';
import {
  MobilePreviewPhone,
  PreviewImage,
  type PreviewSize,
} from '../components/MobilePreviewPhone';
import { ResilientImage } from '../components/ResilientImage';
import { usePnc } from '../context/PncContext';
import type { VehicleRecord } from '../types/pnc';
import { isSafeImageSrc, resizeImageFileToDataUrl } from '../utils/imageResize';

type PreviewTab = 'missing' | 'vehicle';

export const VerificationsDisparusView: React.FC = () => {
  const {
    missingPersons,
    vehicles,
    createMissingPerson,
    markMissingPersonFound,
    createVehicleRecord,
    updateVehicleStatus,
    appPreferences,
  } = usePnc();

  // Missing person rich fields
  const [mpName, setMpName] = useState('');
  const [mpAgeGender, setMpAgeGender] = useState('');
  const [mpCommune, setMpCommune] = useState('');
  const [mpSince, setMpSince] = useState('');
  const [mpDescription, setMpDescription] = useState('');
  const [mpContactPhone, setMpContactPhone] = useState('112');
  const [mpPriority, setMpPriority] = useState<'Urgent' | 'Normal'>('Urgent');
  const [mpPhotoUrl, setMpPhotoUrl] = useState('');

  // Vehicle rich fields
  const [vehPlate, setVehPlate] = useState('');
  const [vehModel, setVehModel] = useState('');
  const [vehStatus, setVehStatus] = useState<VehicleRecord['status']>('Signalé volé');
  const [vehLastSeen, setVehLastSeen] = useState('');
  const [vehNotes, setVehNotes] = useState('');
  const [vehPhotoUrl, setVehPhotoUrl] = useState('');

  // Preview controls
  const [previewTab, setPreviewTab] = useState<PreviewTab>('missing');
  const [previewSize, setPreviewSize] = useState<PreviewSize>(
    appPreferences.mobilePreviewSize
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [savingMp, setSavingMp] = useState(false);
  const [savingVeh, setSavingVeh] = useState(false);

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'missing' | 'vehicle'
  ) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 800, 0.82);
      if (target === 'missing') {
        setMpPhotoUrl(dataUrl);
        setPreviewTab('missing');
      } else {
        setVehPhotoUrl(dataUrl);
        setPreviewTab('vehicle');
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Impossible de charger la photo.");
    }
    e.target.value = '';
  };

  const handleCreateMissing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mpName.trim() || !mpCommune.trim() || !mpSince.trim()) return;
    setSavingMp(true);
    try {
      await createMissingPerson({
        name: mpName.trim(),
        commune: mpCommune.trim(),
        since: mpSince.trim(),
        photoUrl: isSafeImageSrc(mpPhotoUrl) ? mpPhotoUrl.trim() : '',
        ageGender: mpAgeGender.trim(),
        description: mpDescription.trim(),
        contactPhone: mpContactPhone.trim() || '112',
        priority: mpPriority,
      });
      setMpName('');
      setMpAgeGender('');
      setMpCommune('');
      setMpSince('');
      setMpDescription('');
      setMpPhotoUrl('');
    } finally {
      setSavingMp(false);
    }
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehPlate.trim() || !vehModel.trim()) return;
    setSavingVeh(true);
    try {
      await createVehicleRecord({
        plate: vehPlate.trim(),
        model: vehModel.trim(),
        status: vehStatus,
        photoUrl: isSafeImageSrc(vehPhotoUrl) ? vehPhotoUrl.trim() : '',
        lastSeen: vehLastSeen.trim(),
        notes: vehNotes.trim(),
      });
      setVehPlate('');
      setVehModel('');
      setVehLastSeen('');
      setVehNotes('');
      setVehPhotoUrl('');
    } finally {
      setSavingVeh(false);
    }
  };

  const vehicleBadgeClass = (status: string) => {
    if (status === 'Signalé volé') return 'bg-sos-container text-on-sos-container';
    if (status === 'En règle') return 'bg-success-container text-on-success-container';
    return 'bg-warning-container text-on-warning-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Vérifications, Disparitions &amp; Véhicules
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Publiez des avis de recherche avec photo et visualisez le rendu sur l&apos;application
            mobile citoyenne
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-sos-container text-on-sos-container font-label text-label-sm tabular-nums">
            {missingPersons.filter((m) => !m.found).length} disparition(s) active(s)
          </span>
          <span className="px-3 py-1.5 rounded-full bg-light-surface-container-low text-light-on-surface font-label text-label-sm tabular-nums">
            {vehicles.length} véhicule(s) suivi(s)
          </span>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {photoError && (
          <div className="px-4 py-2.5 rounded-md bg-sos-container text-on-sos-container font-body text-body-sm">
            {photoError}
          </div>
        )}

        {/* Top Studio: Forms + Live Mobile Preview */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Forms Column */}
          <div className="xl:col-span-7 flex flex-col gap-6">
            {/* Missing Person Form */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Publier un avis de personne disparue
                </h2>
                <button
                  type="button"
                  onClick={() => setPreviewTab('missing')}
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  Prévisualiser sur mobile →
                </button>
              </div>

              <form
                onSubmit={(e) => void handleCreateMissing(e)}
                onFocus={() => setPreviewTab('missing')}
                className="flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={mpName}
                    onChange={(e) => setMpName(e.target.value)}
                    placeholder="Nom et prénom complets"
                    className="sm:col-span-2 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    value={mpAgeGender}
                    onChange={(e) => setMpAgeGender(e.target.value)}
                    placeholder="Âge / Sexe (ex. 14 ans, F)"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={mpCommune}
                    onChange={(e) => setMpCommune(e.target.value)}
                    placeholder="Commune / Quartier"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="text"
                    required
                    value={mpSince}
                    onChange={(e) => setMpSince(e.target.value)}
                    placeholder="Disparu(e) depuis (ex. 24/11)"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <select
                    value={mpPriority}
                    onChange={(e) => setMpPriority(e.target.value as 'Urgent' | 'Normal')}
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="Urgent">Priorité : Urgente (Mineur / Danger)</option>
                    <option value="Normal">Priorité : Standard</option>
                  </select>
                </div>

                <textarea
                  rows={2}
                  value={mpDescription}
                  onChange={(e) => setMpDescription(e.target.value)}
                  placeholder="Signes distinctifs, tenue vestimentaire, circonstances..."
                  className="w-full p-3 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm resize-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <input
                    type="text"
                    value={mpContactPhone}
                    onChange={(e) => setMpContactPhone(e.target.value)}
                    placeholder="Téléphone de signalement (ex. 112)"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <div className="flex items-center gap-2">
                    <label className="flex-1 min-h-10 px-3 py-2 rounded-md border border-dashed border-light-primary bg-light-surface-container-low text-light-primary font-label text-label-sm cursor-pointer flex items-center justify-center gap-1.5 hover:bg-light-surface-container">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        add_a_photo
                      </span>
                      <span>{mpPhotoUrl ? 'Changer la photo' : 'Ajouter un portrait'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePhotoUpload(e, 'missing')}
                        className="sr-only"
                      />
                    </label>
                    {mpPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setMpPhotoUrl('')}
                        className="px-2.5 py-2 rounded-md border border-light-outline-variant text-sos-red font-label text-label-sm"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingMp}
                  className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors disabled:opacity-60"
                >
                  {savingMp
                    ? 'Publication en cours...'
                    : "Publier l'avis de disparition sur l'application"}
                </button>
              </form>
            </section>

            {/* Stolen Vehicle Form */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Signaler un véhicule recherché ou volé
                </h2>
                <button
                  type="button"
                  onClick={() => setPreviewTab('vehicle')}
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  Prévisualiser sur mobile →
                </button>
              </div>

              <form
                onSubmit={(e) => void handleCreateVehicle(e)}
                onFocus={() => setPreviewTab('vehicle')}
                className="flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={vehPlate}
                    onChange={(e) => setVehPlate(e.target.value)}
                    placeholder="Plaque d'immatriculation"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-mono text-body-sm"
                  />
                  <input
                    type="text"
                    required
                    value={vehModel}
                    onChange={(e) => setVehModel(e.target.value)}
                    placeholder="Marque, modèle et couleur"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <select
                    value={vehStatus}
                    onChange={(e) => setVehStatus(e.target.value as VehicleRecord['status'])}
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  >
                    <option value="Signalé volé">Signalé volé</option>
                    <option value="Contrôle requis">Contrôle requis</option>
                    <option value="En règle">En règle</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={vehLastSeen}
                    onChange={(e) => setVehLastSeen(e.target.value)}
                    placeholder="Dernière localisation observée (ex. Gombe, Bd 30 Juin)"
                    className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <div className="flex items-center gap-2">
                    <label className="flex-1 min-h-10 px-3 py-2 rounded-md border border-dashed border-light-primary bg-light-surface-container-low text-light-primary font-label text-label-sm cursor-pointer flex items-center justify-center gap-1.5 hover:bg-light-surface-container">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        directions_car
                      </span>
                      <span>{vehPhotoUrl ? 'Changer photo véhicule' : 'Ajouter photo véhicule'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePhotoUpload(e, 'vehicle')}
                        className="sr-only"
                      />
                    </label>
                    {vehPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setVehPhotoUrl('')}
                        className="px-2.5 py-2 rounded-md border border-light-outline-variant text-sos-red font-label text-label-sm"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  value={vehNotes}
                  onChange={(e) => setVehNotes(e.target.value)}
                  placeholder="Précisions pour les patrouilles et citoyens (signes particuliers...)"
                  className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                />

                <button
                  type="submit"
                  disabled={savingVeh}
                  className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors disabled:opacity-60"
                >
                  {savingVeh ? 'Enregistrement...' : 'Enregistrer et diffuser le véhicule'}
                </button>
              </form>
            </section>
          </div>

          {/* Live Mobile Preview Column */}
          <div className="xl:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-4 py-2.5">
              <span className="font-label text-label-md text-light-on-surface">
                Écran prévisualisé
              </span>
              <div className="inline-flex rounded-md border border-light-outline-variant bg-light-surface-container-low p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewTab('missing')}
                  className={`px-3 py-1 rounded font-label text-label-sm transition-colors ${
                    previewTab === 'missing'
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Avis de disparition
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('vehicle')}
                  className={`px-3 py-1 rounded font-label text-label-sm transition-colors ${
                    previewTab === 'vehicle'
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Véhicule recherché
                </button>
              </div>
            </div>

            <MobilePreviewPhone
              title="Aperçu mobile en direct"
              size={previewSize}
              onSizeChange={setPreviewSize}
            >
              {previewTab === 'missing' ? (
                <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-sm flex flex-col">
                  <div className="bg-sos-red text-on-sos-red px-3 py-1.5 flex items-center justify-between text-[11px] font-headline">
                    <span>AVIS DE DISPARITION {mpPriority === 'Urgent' ? '— URGENT' : ''}</span>
                    <span>PNC</span>
                  </div>
                  <div className="p-3 flex flex-col gap-2.5">
                    <PreviewImage
                      src={mpPhotoUrl}
                      alt={mpName || 'Photo de la personne disparue'}
                      aspectClass="aspect-[4/3]"
                      fallbackIcon="person_search"
                    />
                    <div>
                      <h3 className="font-headline text-title-sm text-light-on-surface">
                        {mpName.trim() || 'Nom complet de la personne'}
                      </h3>
                      <p className="font-label text-[11px] text-light-primary">
                        {mpAgeGender.trim() ? `${mpAgeGender.trim()} · ` : ''}
                        Disparu(e) depuis {mpSince.trim() || 'aujourd’hui'} —{' '}
                        {mpCommune.trim() || 'Commune'}
                      </p>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {mpDescription.trim() ||
                        'Les signes distinctifs et vêtements portés apparaîtront ici sur les téléphones citoyens.'}
                    </p>
                    <div className="rounded-md bg-info-container text-on-info-container px-3 py-2 flex items-center justify-between text-[12px] font-headline">
                      <span>Si vous avez une information :</span>
                      <span>Appeler {mpContactPhone || '112'}</span>
                    </div>
                  </div>
                </article>
              ) : (
                <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-sm flex flex-col">
                  <div className="bg-warning-container text-on-warning-container px-3 py-1.5 flex items-center justify-between text-[11px] font-headline">
                    <span>ALERTE VÉHICULE</span>
                    <span>{vehStatus.toUpperCase()}</span>
                  </div>
                  <div className="p-3 flex flex-col gap-2.5">
                    <PreviewImage
                      src={vehPhotoUrl}
                      alt={vehPlate || 'Photo du véhicule'}
                      aspectClass="aspect-[16/9]"
                      fallbackIcon="directions_car"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded bg-brand-navy text-on-brand-navy font-mono text-title-sm tracking-wider">
                        {vehPlate.trim().toUpperCase() || 'XXXX-CD-01'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-[11px] ${vehicleBadgeClass(
                          vehStatus
                        )}`}
                      >
                        {vehStatus}
                      </span>
                    </div>
                    <p className="font-headline text-title-sm text-light-on-surface">
                      {vehModel.trim() || 'Modèle et couleur du véhicule'}
                    </p>
                    {vehLastSeen.trim() && (
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        Dernière position : {vehLastSeen.trim()}
                      </p>
                    )}
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {vehNotes.trim() ||
                        'Signalez immédiatement tout aperçu de ce véhicule au commissariat le plus proche.'}
                    </p>
                  </div>
                </article>
              )}
            </MobilePreviewPhone>
          </div>
        </div>

        {/* Bottom Lists: Missing Persons & Vehicles */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Missing Persons List */}
          <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Avis de personnes disparues ({missingPersons.length})
            </h2>
            {missingPersons.length === 0 ? (
              <p className="py-6 text-center font-body text-body-sm text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
                Aucun avis de disparition actif pour le moment.
              </p>
            ) : (
              missingPersons.map((person) => (
                <article
                  key={person.id}
                  className="border border-light-outline-variant rounded-md p-4 flex items-start gap-4"
                >
                  <ResilientImage
                    src={person.photoUrl}
                    alt={person.name}
                    fallbackText={person.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)}
                    className="w-20 h-24 rounded-md object-cover shrink-0 border border-light-outline-variant"
                  />
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-headline text-title-sm text-light-on-surface">
                        {person.name}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${
                          person.found
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-sos-container text-on-sos-container'
                        }`}
                      >
                        {person.found ? 'Retrouvé(e)' : 'Recherche active'}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {person.ageGender ? `${person.ageGender} · ` : ''}
                      Disparu(e) depuis : {person.since} — {person.commune}
                    </p>
                    {person.description && (
                      <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                        {person.description}
                      </p>
                    )}
                    {!person.found && (
                      <div className="pt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void markMissingPersonFound(person.id)}
                          className="px-3 py-1.5 rounded-md bg-success-container text-on-success-container font-label text-label-sm hover:bg-success hover:text-on-success transition-colors"
                        >
                          Marquer retrouvé(e)
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>

          {/* Vehicles Registry List */}
          <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Registre des véhicules &amp; contrôles ({vehicles.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">
                      Véhicule
                    </th>
                    <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">
                      Plaque
                    </th>
                    <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">
                      Statut
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {vehicles.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-3 py-6 text-center font-body text-body-sm text-light-on-surface-variant"
                      >
                        Aucun véhicule signalé pour le moment.
                      </td>
                    </tr>
                  ) : (
                    vehicles.map((v) => (
                      <tr key={v.id || v.plate}>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            {isSafeImageSrc(v.photoUrl) && (
                              <img
                                src={v.photoUrl}
                                alt={v.plate}
                                className="w-12 h-9 rounded object-cover border border-light-outline-variant shrink-0"
                              />
                            )}
                            <div>
                              <p className="font-body text-body-md text-light-on-surface">
                                {v.model}
                              </p>
                              {v.lastSeen && (
                                <p className="font-body text-label-sm text-light-on-surface-variant">
                                  {v.lastSeen}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-mono-md text-light-on-surface tabular-nums whitespace-nowrap">
                          {v.plate}
                        </td>
                        <td className="px-3 py-3">
                          {v.id ? (
                            <select
                              aria-label={`Statut du véhicule ${v.plate}`}
                              value={v.status}
                              onChange={(e) =>
                                void updateVehicleStatus(
                                  v.id!,
                                  e.target.value as VehicleRecord['status']
                                )
                              }
                              className={`px-2.5 py-1 rounded-md border border-light-outline-variant font-label text-label-sm ${vehicleBadgeClass(
                                v.status
                              )}`}
                            >
                              <option value="Signalé volé">Signalé volé</option>
                              <option value="Contrôle requis">Contrôle requis</option>
                              <option value="En règle">En règle</option>
                            </select>
                          ) : (
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${vehicleBadgeClass(
                                v.status
                              )}`}
                            >
                              {v.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
