import React, { useMemo, useState } from 'react';
import {
  MobilePreviewPhone,
  PreviewImage,
  type PreviewSize,
} from '../components/MobilePreviewPhone';
import { usePnc } from '../context/PncContext';
import { DRC_26_PROVINCES } from '../data/drcGeoCatalog';
import type { OfficialAlert } from '../types/pnc';
import { isSafeImageSrc, resizeImageFileToDataUrl } from '../utils/imageResize';

type PreviewMode = 'feed' | 'push';

export const DiffusionAlertesView: React.FC = () => {
  const {
    officialAlerts,
    publishOfficialAlert,
    removeOfficialAlert,
    appPreferences,
  } = usePnc();

  const [category, setCategory] = useState<OfficialAlert['category']>('Sécurité');
  const [urgency, setUrgency] = useState<NonNullable<OfficialAlert['urgency']>>('Élevé');
  const [zone, setZone] = useState('Toutes les provinces');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [message, setMessage] = useState('');
  const [guidance, setGuidance] = useState('');
  const [contactPhone, setContactPhone] = useState('112');
  const [imageUrl, setImageUrl] = useState('');
  const [pushEnabled, setPushEnabled] = useState(appPreferences.pushByDefault);
  const [pinned, setPinned] = useState(false);
  const [expiresLabel, setExpiresLabel] = useState('48 heures');

  const [previewSize, setPreviewSize] = useState<PreviewSize>(
    appPreferences.mobilePreviewSize
  );
  const [previewMode, setPreviewMode] = useState<PreviewMode>('feed');
  const [publishing, setPublishing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState<'Toutes' | OfficialAlert['category']>('Toutes');

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 900, 0.82);
      setImageUrl(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Impossible de charger l'image.");
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setPublishing(true);
    setFeedback(null);
    try {
      await publishOfficialAlert({
        category,
        urgency,
        zone,
        title: title.trim(),
        subtitle: subtitle.trim(),
        message: message.trim(),
        guidance: guidance.trim(),
        contactPhone: contactPhone.trim() || '112',
        imageUrl: isSafeImageSrc(imageUrl) ? imageUrl.trim() : '',
        pushEnabled,
        pinned,
        expiresLabel,
      });
      setTitle('');
      setSubtitle('');
      setMessage('');
      setGuidance('');
      setImageUrl('');
      setPinned(false);
      setFeedback("L'alerte officielle a été diffusée vers l'application mobile citoyenne.");
      window.setTimeout(() => setFeedback(null), 4000);
    } finally {
      setPublishing(false);
    }
  };

  const badgeStyle = (cat: OfficialAlert['category']) => {
    if (cat === 'Sécurité') return 'bg-sos-container text-on-sos-container';
    if (cat === 'Avis') return 'bg-warning-container text-on-warning-container';
    return 'bg-info-container text-on-info-container';
  };

  const urgencyBadgeStyle = (urg?: OfficialAlert['urgency']) => {
    if (urg === 'Critique') return 'bg-sos-red text-on-sos-red';
    if (urg === 'Élevé') return 'bg-warning-container text-on-warning-container';
    return 'bg-light-surface-container text-light-on-surface-variant';
  };

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return officialAlerts.filter((item) => {
      if (filterCat !== 'Toutes' && item.category !== filterCat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        (item.zone ?? '').toLowerCase().includes(q)
      );
    });
  }, [officialAlerts, filterCat, searchQuery]);

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Diffusion d&apos;alertes officielles
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Rédigez vos communiqués avec photo, consignes et aperçu en direct sur l&apos;application
            mobile citoyenne
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-info-container text-on-info-container font-label text-label-md tabular-nums">
            {officialAlerts.length} publication{officialAlerts.length > 1 ? 's' : ''} active
            {officialAlerts.length > 1 ? 's' : ''}
          </span>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Rich Alert Composer */}
          <section className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Rédiger une alerte officielle
              </h2>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Publication directe vers les téléphones
              </span>
            </div>

            {feedback && (
              <div
                role="status"
                className="px-4 py-2.5 rounded-md bg-success-container text-on-success-container font-body text-body-sm flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  check_circle
                </span>
                <span>{feedback}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Catégorie</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as OfficialAlert['category'])}
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="Sécurité">Alerte Sécurité</option>
                    <option value="Avis">Avis officiel / Recherche</option>
                    <option value="Info">Information préventive</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Niveau d&apos;urgence
                  </span>
                  <select
                    value={urgency}
                    onChange={(e) =>
                      setUrgency(e.target.value as NonNullable<OfficialAlert['urgency']>)
                    }
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="Critique">Critique (Bannière rouge)</option>
                    <option value="Élevé">Élevé (Prioritaire)</option>
                    <option value="Normal">Normal (Information)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Zone ciblée
                  </span>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="Toutes les provinces">Toutes les provinces (National)</option>
                    {DRC_26_PROVINCES.map((prov) => (
                      <option key={prov.pcode} value={prov.name}>
                        {prov.name} ({prov.capital})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Titre de l&apos;alerte
                  </span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex. Alerte sécurité — Secteur Bandalungwa"
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Sous-titre / Accroche (optionnel)
                  </span>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Ex. Opération de sécurisation en cours"
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Message diffusé aux citoyens
                </span>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Décrivez la situation avec précision afin d'informer clairement les habitants..."
                  className="w-full p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary resize-y"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Consignes de sécurité aux citoyens
                  </span>
                  <input
                    type="text"
                    value={guidance}
                    onChange={(e) => setGuidance(e.target.value)}
                    placeholder="Ex. Évitez le carrefour, suivez les indications des patrouilles."
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Numéro d&apos;urgence affiché
                  </span>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="112 ou +243..."
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                  />
                </label>
              </div>

              {/* Photo Attachment */}
              <div className="border border-light-outline-variant rounded-md p-4 bg-light-surface-container-low flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-headline text-title-sm text-light-on-surface block">
                      Photo d&apos;illustration (visible sur mobile)
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Ajoutez une photo depuis votre ordinateur ou collez une adresse image
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm cursor-pointer hover:bg-light-primary transition-colors flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        add_a_photo
                      </span>
                      <span>Choisir une photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePhotoSelect(e)}
                        className="sr-only"
                      />
                    </label>
                    {imageUrl && (
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-sos-red hover:bg-sos-container"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="url"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Ou collez le lien d'une photo officielle (https://...)"
                  className="w-full min-h-9 px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                />

                {photoError && (
                  <p className="font-body text-body-sm text-sos-red">{photoError}</p>
                )}

                {isSafeImageSrc(imageUrl) && (
                  <div className="w-full max-w-xs">
                    <PreviewImage src={imageUrl} alt="Aperçu photo alerte" />
                  </div>
                )}
              </div>

              {/* Distribution Options */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center border border-light-outline-variant rounded-md p-3.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pushEnabled}
                    onChange={(e) => setPushEnabled(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary-container focus:ring-light-primary"
                  />
                  <span className="font-body text-body-sm text-light-on-surface">
                    Notification push immédiate
                  </span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary-container focus:ring-light-primary"
                  />
                  <span className="font-body text-body-sm text-light-on-surface">
                    Épingler en haut de l&apos;accueil
                  </span>
                </label>

                <label className="flex items-center gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                    Validité :
                  </span>
                  <select
                    value={expiresLabel}
                    onChange={(e) => setExpiresLabel(e.target.value)}
                    className="flex-1 min-h-9 px-2 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                  >
                    <option value="12 heures">12 heures</option>
                    <option value="24 heures">24 heures</option>
                    <option value="48 heures">48 heures</option>
                    <option value="7 jours">7 jours</option>
                  </select>
                </label>
              </div>

              <button
                type="submit"
                disabled={publishing}
                className="w-full min-h-12 px-6 py-3 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-lg hover:bg-light-primary transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  send
                </span>
                <span>
                  {publishing ? 'Publication en cours...' : "Publier sur l'application mobile"}
                </span>
              </button>
            </form>
          </section>

          {/* Right: Live Mobile Phone Preview */}
          <section className="xl:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-4 py-2.5">
              <span className="font-label text-label-md text-light-on-surface">
                Mode d&apos;affichage mobile
              </span>
              <div className="inline-flex rounded-md border border-light-outline-variant bg-light-surface-container-low p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode('feed')}
                  className={`px-3 py-1 rounded font-label text-label-sm transition-colors ${
                    previewMode === 'feed'
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Fil d&apos;actualité
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('push')}
                  className={`px-3 py-1 rounded font-label text-label-sm transition-colors ${
                    previewMode === 'push'
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Notification Push
                </button>
              </div>
            </div>

            <MobilePreviewPhone
              title="Aperçu en direct sur téléphone"
              size={previewSize}
              onSizeChange={setPreviewSize}
            >
              {previewMode === 'push' ? (
                <div className="flex flex-col gap-3">
                  <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-3.5 shadow-sm flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="material-symbols-outlined text-[16px] text-sos-red"
                          aria-hidden="true"
                        >
                          notifications_active
                        </span>
                        <span className="font-headline text-label-sm text-light-on-surface">
                          PNC ALERTE OFFICIELLE
                        </span>
                      </div>
                      <span className="font-label text-[10px] text-light-on-surface-variant">
                        À l&apos;instant
                      </span>
                    </div>
                    <p className="font-headline text-title-sm text-light-on-surface">
                      {title.trim() || 'Titre de votre alerte officielle'}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-3">
                      {message.trim() ||
                        'Votre message complet apparaîtra ici lorsque le citoyen recevra la notification.'}
                    </p>
                    {isSafeImageSrc(imageUrl) && (
                      <PreviewImage
                        src={imageUrl}
                        alt="Photo notification"
                        aspectClass="aspect-[16/9]"
                      />
                    )}
                    <div className="pt-1 flex items-center justify-between text-[11px] font-label text-light-primary">
                      <span>Zone : {zone}</span>
                      <span>Appuyer pour ouvrir →</span>
                    </div>
                  </div>
                  <p className="text-center font-body text-[11px] text-light-on-surface-variant">
                    {pushEnabled
                      ? 'Notification sonore envoyée sur les appareils de la zone ciblée.'
                      : 'Notification silencieuse (visible uniquement dans le fil).'}
                  </p>
                </div>
              ) : (
                <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-sm flex flex-col">
                  {isSafeImageSrc(imageUrl) ? (
                    <img
                      src={imageUrl}
                      alt="Aperçu alerte"
                      className="w-full aspect-[16/9] object-cover border-b border-light-outline-variant"
                    />
                  ) : (
                    <div className="w-full aspect-[16/9] bg-light-surface-container flex flex-col items-center justify-center gap-1 text-light-on-surface-variant border-b border-light-outline-variant">
                      <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                        campaign
                      </span>
                      <span className="font-label text-[11px]">
                        Photo d&apos;illustration (optionnelle)
                      </span>
                    </div>
                  )}

                  <div className="p-3.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-[11px] ${badgeStyle(
                          category
                        )}`}
                      >
                        {category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-[11px] ${urgencyBadgeStyle(
                          urgency
                        )}`}
                      >
                        {urgency}
                      </span>
                      {pinned && (
                        <span className="px-2 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[10px]">
                          Épinglée
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-headline text-title-sm text-light-on-surface leading-snug">
                        {title.trim() || "Titre de l'alerte citoyenne"}
                      </h3>
                      {subtitle.trim() && (
                        <p className="font-label text-label-sm text-light-primary mt-0.5">
                          {subtitle.trim()}
                        </p>
                      )}
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant whitespace-pre-line">
                      {message.trim() ||
                        "Rédigez le message à gauche pour visualiser le rendu exact tel qu'il apparaîtra aux citoyens."}
                    </p>

                    {guidance.trim() && (
                      <div className="rounded-md bg-warning-container/60 text-on-warning-container p-2.5 text-[12px] font-body">
                        <strong className="font-headline block text-[11px] mb-0.5">
                          Consigne de sécurité :
                        </strong>
                        {guidance.trim()}
                      </div>
                    )}

                    <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between gap-2 text-[11px] text-light-on-surface-variant">
                      <span className="truncate">{zone}</span>
                      <span className="font-label text-light-primary shrink-0">
                        Urgence : {contactPhone || '112'}
                      </span>
                    </div>
                  </div>
                </article>
              )}
            </MobilePreviewPhone>
          </section>
        </div>

        {/* Bottom: Published Official Alerts Feed */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Alertes publiées sur l&apos;application mobile ({filteredAlerts.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une alerte ou zone..."
                className="min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              {(['Toutes', 'Sécurité', 'Avis', 'Info'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                    filterCat === cat
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredAlerts.length === 0 ? (
            <p className="py-8 text-center font-body text-body-md text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
              Aucune alerte officielle publiée ne correspond à vos critères.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAlerts.map((item) => (
                <article
                  key={item.id}
                  className="border border-light-outline-variant rounded-md p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start gap-3">
                    {isSafeImageSrc(item.imageUrl) && (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-24 h-20 rounded-md object-cover border border-light-outline-variant shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${badgeStyle(
                            item.category
                          )}`}
                        >
                          {item.category}
                        </span>
                        {item.urgency && (
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-label-sm ${urgencyBadgeStyle(
                              item.urgency
                            )}`}
                          >
                            {item.urgency}
                          </span>
                        )}
                        {item.zone && (
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            · {item.zone}
                          </span>
                        )}
                      </div>
                      <h3 className="font-headline text-title-sm text-light-on-surface">
                        {item.title}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-3">
                        {item.message}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between gap-2">
                    <span className="font-body text-label-sm text-light-on-surface-variant">
                      Publiée le {item.publishedAt || 'aujourd’hui'} · Validité {item.expiresLabel || '48h'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeOfficialAlert(item.id)}
                      className="px-3 py-1 rounded-md border border-light-outline-variant text-label-sm font-label text-light-on-surface-variant hover:bg-sos-container hover:text-on-sos-container shrink-0"
                    >
                      Retirer
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
