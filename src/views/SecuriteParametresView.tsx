import React, { useMemo, useState } from 'react';
import type { PreviewSize } from '../components/MobilePreviewPhone';
import { usePnc } from '../context/PncContext';
import { DRC_26_PROVINCES } from '../data/drcGeoCatalog';
import type { AppPreferences, ServiceIntegration } from '../types/pnc';

type SettingsTab = 'account' | 'application' | 'integrations' | 'activity';

export const SecuriteParametresView: React.FC = () => {
  const {
    auditLogs,
    securitySettings,
    toggleSecuritySetting,
    currentUser,
    activeClearance,
    agents,
    appPreferences,
    updateAppPreferences,
    updateOwnProfile,
    updateOwnPassword,
    serviceIntegrations,
    addServiceIntegration,
    updateServiceIntegration,
    removeServiceIntegration,
    mobileWebhookEvents,
    refreshCommandGateway,
    ingestMobileEventToDb,
    logout,
  } = usePnc();

  const [activeTab, setActiveTab] = useState<SettingsTab>('account');

  // Account tab state
  const myProfile = agents.find((a) => a.id === currentUser?.uid);
  const [displayName, setDisplayName] = useState(
    currentUser?.displayName || myProfile?.name || ''
  );
  const [provinceCode, setProvinceCode] = useState(myProfile?.provinceCode || 'ALL');
  const [communeName, setCommuneName] = useState(myProfile?.communeName || 'ALL');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // App preferences tab feedback
  const [prefsFeedback, setPrefsFeedback] = useState<string | null>(null);

  // Partner Integrations tab state
  const [showAddService, setShowAddService] = useState(false);
  const [srvName, setSrvName] = useState('');
  const [srvOrg, setSrvOrg] = useState('');
  const [srvCategory, setSrvCategory] =
    useState<ServiceIntegration['category']>('Secours & Pompiers');
  const [srvDescription, setSrvDescription] = useState('');
  const [srvCanPublish, setSrvCanPublish] = useState(false);
  const [srvCanReceiveSos, setSrvCanReceiveSos] = useState(true);
  const [ingestingId, setIngestingId] = useState<string | null>(null);

  // Activity tab search
  const [logSearch, setLogSearch] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setProfileSaving(true);
    setProfileFeedback(null);
    try {
      await updateOwnProfile({
        displayName: displayName.trim(),
        provinceCode,
        communeName,
      });
      setProfileFeedback('Vos informations de compte ont été enregistrées.');
      window.setTimeout(() => setProfileFeedback(null), 4000);
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordFeedback(null);
    if (newPassword !== confirmPassword) {
      setPasswordError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    try {
      await updateOwnPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback('Votre mot de passe a été modifié avec succès.');
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Impossible de modifier le mot de passe.'
      );
    }
  };

  const handleUpdatePrefs = async (patch: Partial<AppPreferences>) => {
    await updateAppPreferences(patch);
    setPrefsFeedback('Préférences enregistrées.');
    window.setTimeout(() => setPrefsFeedback(null), 2500);
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvName.trim() || !srvOrg.trim()) return;
    await addServiceIntegration({
      name: srvName.trim(),
      organization: srvOrg.trim(),
      category: srvCategory,
      description: srvDescription.trim() || 'Service partenaire connecté au centre de contrôle.',
      canPublishAlerts: srvCanPublish,
      canReceiveSos: srvCanReceiveSos,
    });
    setSrvName('');
    setSrvOrg('');
    setSrvDescription('');
    setShowAddService(false);
  };

  const handleIngest = async (eventId: string) => {
    setIngestingId(eventId);
    try {
      await ingestMobileEventToDb(eventId);
    } finally {
      setIngestingId(null);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.operator.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.timestamp.toLowerCase().includes(q)
    );
  }, [auditLogs, logSearch]);

  const serviceBadge = (status: ServiceIntegration['status']) => {
    if (status === 'actif') return 'bg-success-container text-on-success-container';
    if (status === 'pause') return 'bg-warning-container text-on-warning-container';
    return 'bg-info-container text-on-info-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Paramètres, Mon Compte &amp; Services Connectés
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Gérez votre profil opérateur, les préférences générales du centre et les services
            partenaires
          </p>
        </div>

        {/* Large Tab Navigation */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sections paramètres">
          {(
            [
              { id: 'account', label: 'Mon Compte', icon: 'account_circle' },
              { id: 'application', label: "Paramètres de l'application", icon: 'tune' },
              {
                id: 'integrations',
                label: `Services & Partenaires (${serviceIntegrations.length})`,
                icon: 'hub',
              },
              { id: 'activity', label: `Journal d'activité (${auditLogs.length})`, icon: 'history' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-10 px-4 py-2 rounded-md font-headline text-label-md transition-colors flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </header>

      <main className="p-6 max-w-7xl w-full flex flex-col gap-6">
        {/* TAB 1: MON COMPTE */}
        {activeTab === 'account' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-full bg-brand-navy text-on-brand-navy flex items-center justify-center font-headline text-title-lg">
                    {(currentUser?.displayName || 'OP')
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() ?? '')
                      .join('')}
                  </div>
                  <div>
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      {currentUser?.displayName || 'Opérateur PNC'}
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {currentUser?.email} · {activeClearance.label}
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  Session active
                </span>
              </div>

              {profileFeedback && (
                <div
                  role="status"
                  className="px-4 py-2.5 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
                >
                  {profileFeedback}
                </div>
              )}

              <form onSubmit={(e) => void handleSaveProfile(e)} className="flex flex-col gap-4">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Informations personnelles et affectation
                </h3>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Nom complet et grade affiché
                  </span>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ex. Commissaire Mukendi"
                    className="w-full min-h-11 px-3.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Province d&apos;affectation
                    </span>
                    <select
                      value={provinceCode}
                      onChange={(e) => setProvinceCode(e.target.value)}
                      className="w-full min-h-11 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface"
                    >
                      <option value="ALL">Commandement National (Toutes provinces)</option>
                      {DRC_26_PROVINCES.map((p) => (
                        <option key={p.pcode} value={p.pcode}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Commune / Poste rattaché
                    </span>
                    <input
                      type="text"
                      value={communeName}
                      onChange={(e) => setCommuneName(e.target.value)}
                      placeholder="Ex. Gombe ou ALL"
                      className="w-full min-h-11 px-3.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface"
                    />
                  </label>
                </div>

                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="min-h-11 px-6 py-2.5 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors disabled:opacity-60"
                  >
                    {profileSaving ? 'Enregistrement...' : 'Enregistrer mon profil'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="min-h-11 px-4 py-2.5 rounded-md border border-sos-red text-sos-red font-label text-label-md hover:bg-sos-container transition-colors"
                  >
                    Se déconnecter du centre
                  </button>
                </div>
              </form>
            </section>

            {/* Password & Security Card */}
            <section className="lg:col-span-5 flex flex-col gap-5">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Modifier le mot de passe
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Utilisez un mot de passe robuste d&apos;au moins 8 caractères pour protéger votre
                  accès au centre de commandement.
                </p>

                {passwordFeedback && (
                  <div className="px-3.5 py-2 rounded-md bg-success-container text-on-success-container font-body text-body-sm">
                    {passwordFeedback}
                  </div>
                )}
                {passwordError && (
                  <div className="px-3.5 py-2 rounded-md bg-sos-container text-on-sos-container font-body text-body-sm">
                    {passwordError}
                  </div>
                )}

                <form
                  onSubmit={(e) => void handlePasswordChange(e)}
                  className="flex flex-col gap-3"
                >
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nouveau mot de passe (min. 8 caractères)"
                    className="min-h-11 px-3.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmer le nouveau mot de passe"
                    className="min-h-11 px-3.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-11 px-5 py-2.5 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95 transition-opacity"
                  >
                    Mettre à jour le mot de passe
                  </button>
                </form>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-3">
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Niveau d&apos;habilitation actuel
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {activeClearance.label}
                </p>
                <div className="rounded-md bg-light-surface-container-low p-3 text-body-sm text-light-on-surface-variant">
                  Adresse associée : <strong className="text-light-on-surface">{currentUser?.email}</strong>
                </div>
              </article>
            </section>
          </div>
        )}

        {/* TAB 2: PARAMÈTRES DE L'APPLICATION */}
        {activeTab === 'application' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Paramètres généraux de l&apos;application
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Personnalisez l&apos;affichage du poste de commande et la publication vers
                    l&apos;application mobile
                  </p>
                </div>
                {prefsFeedback && (
                  <span className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    {prefsFeedback}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Langue de l&apos;interface
                  </span>
                  <select
                    value={appPreferences.language}
                    onChange={(e) =>
                      void handleUpdatePrefs({
                        language: e.target.value as AppPreferences['language'],
                      })
                    }
                    className="min-h-11 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md"
                  >
                    <option value="fr-CD">Français (RDC)</option>
                    <option value="ln-CD">Lingala (Opérationnel)</option>
                    <option value="sw-CD">Swahili (Est RDC)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Fuseau horaire du centre
                  </span>
                  <select
                    value={appPreferences.timezone}
                    onChange={(e) =>
                      void handleUpdatePrefs({
                        timezone: e.target.value as AppPreferences['timezone'],
                      })
                    }
                    className="min-h-11 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md"
                  >
                    <option value="Africa/Kinshasa">Afrique / Kinshasa (UTC+1)</option>
                    <option value="Africa/Lubumbashi">Afrique / Lubumbashi (UTC+2)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Province affichée par défaut
                  </span>
                  <select
                    value={appPreferences.defaultProvince}
                    onChange={(e) => void handleUpdatePrefs({ defaultProvince: e.target.value })}
                    className="min-h-11 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md"
                  >
                    {DRC_26_PROVINCES.map((p) => (
                      <option key={p.pcode} value={p.pcode}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Taille par défaut de l&apos;aperçu mobile
                  </span>
                  <select
                    value={appPreferences.mobilePreviewSize}
                    onChange={(e) =>
                      void handleUpdatePrefs({
                        mobilePreviewSize: e.target.value as PreviewSize,
                      })
                    }
                    className="min-h-11 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md"
                  >
                    <option value="compact">Petit écran (270 px)</option>
                    <option value="standard">Écran normal (320 px)</option>
                    <option value="large">Grand écran (370 px)</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5 max-w-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Durée d&apos;archivage automatique des alertes (jours)
                </span>
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={appPreferences.autoArchiveDays}
                  onChange={(e) =>
                    void handleUpdatePrefs({
                      autoArchiveDays: Math.max(7, Math.min(365, Number(e.target.value) || 30)),
                    })
                  }
                  className="min-h-11 px-3.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md"
                />
              </label>

              <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-3">
                <h3 className="font-headline text-title-sm text-light-on-surface">
                  Comportement des alertes et notifications
                </h3>

                <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-md bg-light-surface-container-low">
                  <div>
                    <span className="font-body text-body-md text-light-on-surface block">
                      Activer les notifications push par défaut lors d&apos;une publication
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Les citoyens reçoivent immédiatement une alerte sur leur téléphone.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={appPreferences.pushByDefault}
                    onChange={(e) => void handleUpdatePrefs({ pushByDefault: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline-variant text-light-primary-container"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-md bg-light-surface-container-low">
                  <div>
                    <span className="font-body text-body-md text-light-on-surface block">
                      Signal sonore lors d&apos;un nouvel appel SOS entrant
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Alerte l&apos;équipe de permanence dès qu&apos;un signalement urgent arrive.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={appPreferences.soundAlerts}
                    onChange={(e) => void handleUpdatePrefs({ soundAlerts: e.target.checked })}
                    className="w-5 h-5 rounded border-light-outline-variant text-light-primary-container"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-md bg-light-surface-container-low">
                  <div>
                    <span className="font-body text-body-md text-light-on-surface block">
                      Demander une confirmation avant de clôturer une intervention
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Évite la fermeture accidentelle des dossiers critiques.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={appPreferences.confirmBeforeClose}
                    onChange={(e) =>
                      void handleUpdatePrefs({ confirmBeforeClose: e.target.checked })
                    }
                    className="w-5 h-5 rounded border-light-outline-variant text-light-primary-container"
                  />
                </label>
              </div>
            </section>

            {/* Governance Rules */}
            <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Règles de sécurité du centre
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Contrôles appliqués à l&apos;ensemble des opérateurs connectés au poste de commande.
              </p>

              <div className="flex flex-col gap-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-md border border-light-outline-variant">
                  <span className="font-body text-body-sm text-light-on-surface">
                    Réserver la diffusion nationale aux superviseurs
                  </span>
                  <input
                    type="checkbox"
                    checked={securitySettings.officialBroadcastSupervisors}
                    onChange={() => toggleSecuritySetting('officialBroadcastSupervisors')}
                    className="rounded border-light-outline-variant text-light-primary-container"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-md border border-light-outline-variant">
                  <span className="font-body text-body-sm text-light-on-surface">
                    Vérification de compte professionnelle obligatoire
                  </span>
                  <input
                    type="checkbox"
                    checked={securitySettings.mandatoryMfa}
                    onChange={() => toggleSecuritySetting('mandatoryMfa')}
                    className="rounded border-light-outline-variant text-light-primary-container"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-md border border-light-outline-variant">
                  <span className="font-body text-body-sm text-light-on-surface">
                    Autoriser l&apos;export des rapports d&apos;activité
                  </span>
                  <input
                    type="checkbox"
                    checked={securitySettings.exportPdfCsv}
                    onChange={() => toggleSecuritySetting('exportPdfCsv')}
                    className="rounded border-light-outline-variant text-light-primary-container"
                  />
                </label>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SERVICES & PARTENAIRES CONNECTÉS */}
        {activeTab === 'integrations' && (
          <div className="flex flex-col gap-6">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Services &amp; Organisations partenaires connectés
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Connectez l&apos;application mobile citoyenne et d&apos;autres services publics ou
                    de secours souhaitant collaborer avec le centre de commandement.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddService((v) => !v)}
                  className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add_circle
                  </span>
                  <span>Connecter un nouveau service</span>
                </button>
              </div>

              {showAddService && (
                <form
                  onSubmit={(e) => void handleAddService(e)}
                  className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-5 flex flex-col gap-4"
                >
                  <h3 className="font-headline text-title-md text-light-on-surface">
                    Ajouter un service partenaire
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={srvName}
                      onChange={(e) => setSrvName(e.target.value)}
                      placeholder="Nom du service (ex. Croix-Rouge Kinshasa)"
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                    />
                    <input
                      type="text"
                      required
                      value={srvOrg}
                      onChange={(e) => setSrvOrg(e.target.value)}
                      placeholder="Institution / Organisation"
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                    />
                    <select
                      value={srvCategory}
                      onChange={(e) =>
                        setSrvCategory(e.target.value as ServiceIntegration['category'])
                      }
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                    >
                      <option value="Mobile Citoyen">Application Mobile Citoyenne</option>
                      <option value="Secours & Pompiers">Secours &amp; Sapeurs-Pompiers</option>
                      <option value="Santé & Hôpitaux">Santé &amp; Hôpitaux</option>
                      <option value="Sécurité Routière">Sécurité Routière</option>
                      <option value="Administration">Administration &amp; Provinces</option>
                      <option value="Autre Partenaire">Autre Partenaire</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={srvDescription}
                    onChange={(e) => setSrvDescription(e.target.value)}
                    placeholder="Mission du service et informations échangées avec le centre..."
                    className="p-3 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm resize-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={srvCanReceiveSos}
                          onChange={(e) => setSrvCanReceiveSos(e.target.checked)}
                        />
                        <span className="font-body text-body-sm">
                          Peut recevoir les alertes SOS de sa compétence
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={srvCanPublish}
                          onChange={(e) => setSrvCanPublish(e.target.checked)}
                        />
                        <span className="font-body text-body-sm">
                          Peut proposer des avis aux citoyens
                        </span>
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddService(false)}
                        className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-sm"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md"
                      >
                        Enregistrer le partenaire
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {serviceIntegrations.map((srv) => (
                  <article
                    key={srv.id}
                    className="border border-light-outline-variant rounded-md p-5 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-label text-label-sm text-light-primary block">
                          {srv.category} · {srv.organization}
                        </span>
                        <h3 className="font-headline text-title-md text-light-on-surface">
                          {srv.name}
                        </h3>
                      </div>
                      <select
                        aria-label={`État du service ${srv.name}`}
                        value={srv.status}
                        onChange={(e) =>
                          void updateServiceIntegration(srv.id, {
                            status: e.target.value as ServiceIntegration['status'],
                          })
                        }
                        className={`px-2.5 py-1 rounded-full font-label text-label-sm border border-light-outline-variant ${serviceBadge(
                          srv.status
                        )}`}
                      >
                        <option value="actif">Actif</option>
                        <option value="pause">En pause</option>
                        <option value="attente">En attente</option>
                      </select>
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {srv.description}
                    </p>

                    <div className="pt-2 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-1.5 text-[12px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={srv.canReceiveSos}
                            onChange={(e) =>
                              void updateServiceIntegration(srv.id, {
                                canReceiveSos: e.target.checked,
                              })
                            }
                          />
                          <span>Relais SOS</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[12px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={srv.canPublishAlerts}
                            onChange={(e) =>
                              void updateServiceIntegration(srv.id, {
                                canPublishAlerts: e.target.checked,
                              })
                            }
                          />
                          <span>Diffusion avis</span>
                        </label>
                      </div>
                      {srv.id !== 'srv-mobile-citoyen' && (
                        <button
                          type="button"
                          onClick={() => void removeServiceIntegration(srv.id)}
                          className="font-label text-label-sm text-sos-red hover:underline"
                        >
                          Déconnecter
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Incoming Citizen Mobile Alerts Queue (Clean non-technical presentation) */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
              <div className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Réception en direct depuis l&apos;application mobile ({mobileWebhookEvents.length})
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Alertes SOS et signalements transmis par les citoyens et prêts à être pris en
                    charge par les opérateurs
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    En attente : {mobileWebhookEvents.filter((e) => !e.acknowledged).length}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshCommandGateway()}
                    className="px-3 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    Actualiser
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Référence
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Type &amp; Priorité
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Localisation
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                        Citoyen
                      </th>
                      <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {mobileWebhookEvents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                        >
                          Aucun nouvel événement reçu depuis l&apos;application mobile pour cette
                          session.
                        </td>
                      </tr>
                    ) : (
                      mobileWebhookEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-4 py-3 font-mono text-mono-md text-light-on-surface whitespace-nowrap">
                            {ev.reference}
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface">
                            <span className="font-medium">{ev.typeLabel}</span>{' '}
                            <span className="text-light-on-surface-variant">({ev.priority})</span>
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                            {ev.commune} — {ev.location}
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                            {ev.reporter}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {ev.acknowledged ? (
                              <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                                Pris en charge
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={ingestingId === ev.id}
                                onClick={() => void handleIngest(ev.id)}
                                className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:bg-light-primary disabled:opacity-60"
                              >
                                {ingestingId === ev.id
                                  ? 'Intégration...'
                                  : 'Intégrer au centre'}
                              </button>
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
        )}

        {/* TAB 4: JOURNAL D'ACTIVITÉ */}
        {activeTab === 'activity' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Journal d&apos;activité du centre ({filteredLogs.length})
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Historique complet des actions effectuées par les opérateurs et superviseurs
                </p>
              </div>
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filtrer par opérateur ou action..."
                className="min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Heure
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Opérateur
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Action effectuée
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        Aucune action enregistrée pour le moment.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                          {log.timestamp}
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm text-light-on-surface whitespace-nowrap">
                          {log.operator}
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                          {log.action}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
