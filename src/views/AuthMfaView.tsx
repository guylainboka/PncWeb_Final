import React, { useState } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { usePnc } from '../context/PncContext';
import { STITCH_IMAGES } from '../data/initialData';
import type { PortalAccessMode } from '../types/pnc';

interface PortalTabConfig {
  id: PortalAccessMode;
  label: string;
  shortTitle: string;
  institutionTag: string;
  icon: string;
  placeholderId: string;
  selfSignupAllowed: boolean;
}

const PORTAL_TABS: PortalTabConfig[] = [
  {
    id: 'pnc',
    label: 'PNC COMMAND',
    shortTitle: 'PNC',
    institutionTag: 'Police Nationale Congolaise',
    icon: 'local_police',
    placeholderId: 'PNC-OP01 ou operateur@pnc.cd',
    selfSignupAllowed: false,
  },
  {
    id: 'dgm',
    label: 'DGM CONNECT',
    shortTitle: 'DGM',
    institutionTag: 'Direction Générale de Migration',
    icon: 'flight_takeoff',
    placeholderId: 'DGM-OP01 ou poste@dgm.cd',
    selfSignupAllowed: false,
  },
  {
    id: 'anr',
    label: 'ANR CONNECT',
    shortTitle: 'ANR',
    institutionTag: 'Agence Nationale de Renseignements',
    icon: 'shield_lock',
    placeholderId: 'ANR-OP01 ou cellule@anr.cd',
    selfSignupAllowed: false,
  },
  {
    id: 'super_admin',
    label: 'SICS ADMIN',
    shortTitle: 'Super-Admin',
    institutionTag: 'Supervision Nationale',
    icon: 'hub',
    placeholderId: 'SICS-ADMIN ou admin@sics.cd',
    selfSignupAllowed: true,
  },
];

export const AuthMfaView: React.FC = () => {
  const {
    signInInstitutional,
    signUpWithEmail,
    signInWithGoogle,
    authError,
    supabaseConfigured,
    portalMode,
    setPortalMode,
  } = usePnc();

  const [superAdminSignup, setSuperAdminSignup] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const activeTab = PORTAL_TABS.find((t) => t.id === portalMode) ?? PORTAL_TABS[0];

  const handleSelectTab = (tabId: PortalAccessMode) => {
    setPortalMode(tabId);
    setSuperAdminSignup(false);
    setInfoMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return;
    setSubmitting(true);
    setInfoMessage(null);
    try {
      if (activeTab.id === 'super_admin' && superAdminSignup) {
        const res = await signUpWithEmail(identifier, password, fullName);
        if (res.needsConfirmation) {
          setInfoMessage('Compte Super-Admin créé. Confirmez votre e-mail.');
          setSuperAdminSignup(false);
        }
      } else {
        await signInInstitutional(activeTab.id, identifier, password);
      }
    } catch {
      // authError handled by context
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setInfoMessage(null);
    try {
      await signInWithGoogle();
    } catch {
      // authError handled by context
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-light-surface-container-low">
      {/* Left Institutional Panel */}
      <aside className="lg:col-span-5 bg-brand-navy text-on-brand-navy p-8 lg:p-12 flex flex-col justify-between gap-8">
        <div className="flex items-center gap-4">
          <ResilientImage
            src={STITCH_IMAGES.pncCrest}
            alt="SNICS RDC"
            fallbackIcon="shield"
            className="h-14 w-auto object-contain shrink-0"
          />
          <span className="font-headline text-headline-md text-on-brand-navy">SNICS · RDC</span>
        </div>

        <div className="flex flex-col gap-6 max-w-md">
          <h1 className="font-display text-display-lg text-on-brand-navy text-balance">
            Centre National de Coordination Sécuritaire
          </h1>

          <dl className="grid grid-cols-2 gap-3 pt-4 border-t border-light-primary/60 text-body-sm">
            <div>
              <dt className="font-headline text-title-sm text-on-brand-navy">PNC COMMAND</dt>
              <dd className="text-light-inverse-primary">26 provinces</dd>
            </div>
            <div>
              <dt className="font-headline text-title-sm text-on-brand-navy">DGM CONNECT</dt>
              <dd className="text-light-inverse-primary">Frontières</dd>
            </div>
            <div>
              <dt className="font-headline text-title-sm text-on-brand-navy">ANR CONNECT</dt>
              <dd className="text-light-inverse-primary">Renseignement</dd>
            </div>
            <div>
              <dt className="font-headline text-title-sm text-on-brand-navy">SICS ADMIN</dt>
              <dd className="text-light-inverse-primary">Supervision</dd>
            </div>
          </dl>
        </div>

        <div className="border-t border-light-primary pt-6 flex items-center justify-between text-light-inverse-primary gap-4">
          <span className="font-body text-body-sm">République Démocratique du Congo</span>
        </div>
      </aside>

      {/* Right Single Auth Box with 4 Institutional Tabs */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 lg:p-10">
        <div className="w-full max-w-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 sm:p-8 flex flex-col gap-5">
          <div
            role="tablist"
            aria-label="Portails institutionnels"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            {PORTAL_TABS.map((tab) => {
              const isSelected = activeTab.id === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`px-3 py-2.5 rounded-md border text-left transition-colors flex flex-col gap-1 ${
                    isSelected
                      ? tab.id === 'super_admin'
                        ? 'bg-brand-navy text-on-brand-navy border-brand-navy'
                        : 'bg-light-primary-container text-light-on-primary-container border-light-primary'
                      : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-high'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-headline text-label-md whitespace-nowrap">
                    {tab.id === 'dgm' ? (
                      <img
                        src="/assets/aistudio/dgm-logo_4de68148.png"
                        alt="DGM"
                        className="h-4 w-auto object-contain bg-white rounded-sm px-0.5"
                      />
                    ) : tab.id === 'anr' ? null : (
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        {tab.icon}
                      </span>
                    )}
                    <span>{tab.shortTitle}</span>
                  </span>
                  <span
                    className={`font-label text-[11px] truncate ${
                      isSelected
                        ? tab.id === 'super_admin'
                          ? 'text-light-inverse-primary'
                          : 'text-light-on-primary-container/80'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Tab Header */}
          <div className="border-t border-b border-light-outline-variant py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {activeTab.id === 'dgm' && (
                <img
                  src="/assets/aistudio/dgm-logo_4de68148.png"
                  alt="Logo DGM"
                  className="h-11 w-auto object-contain bg-white rounded px-1.5 py-0.5 border border-light-outline-variant"
                />
              )}
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {activeTab.label}
              </h2>
            </div>
            <span className="font-label text-label-sm text-light-primary">
              {activeTab.institutionTag}
            </span>
          </div>

          {!supabaseConfigured && activeTab.id === 'super_admin' && (
            <div
              role="alert"
              className="p-3 rounded-md bg-warning-container text-on-warning-container font-body text-body-sm"
            >
              Mode local actif : identifiant SICS ADMIN requis.
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-md bg-sos-container text-on-sos-container font-body text-body-sm"
            >
              {authError}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="p-3 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
            >
              {infoMessage}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3.5">
            {activeTab.id === 'super_admin' && superAdminSignup && (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Nom complet Super-Admin
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Directeur National SICS"
                  className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md"
                />
              </label>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                {activeTab.id === 'super_admin' && superAdminSignup
                  ? 'E-mail Super-Admin'
                  : 'Identifiant (ID ou e-mail)'}
              </span>
              <input
                type={activeTab.id === 'super_admin' && superAdminSignup ? 'email' : 'text'}
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={activeTab.placeholderId}
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Mot de passe</span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full min-h-11 px-6 py-2.5 rounded-md font-headline text-label-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60 ${
                activeTab.id === 'super_admin'
                  ? 'bg-brand-navy text-on-brand-navy hover:opacity-95'
                  : 'bg-light-primary-container text-light-on-primary-container hover:bg-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                login
              </span>
              <span>
                {submitting
                  ? 'Vérification...'
                  : activeTab.id === 'super_admin' && superAdminSignup
                  ? 'Initialiser Super-Admin'
                  : `Accéder à ${activeTab.label}`}
              </span>
            </button>
          </form>

          {!activeTab.selfSignupAllowed ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3 flex items-center gap-2 text-body-sm text-light-on-surface-variant">
              <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0">
                admin_panel_settings
              </span>
              <span>Comptes délivrés par SICS ADMIN.</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-body-sm">
              <button
                type="button"
                onClick={() => {
                  setSuperAdminSignup(!superAdminSignup);
                  setInfoMessage(null);
                }}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                {superAdminSignup ? 'Retour connexion' : 'Initialiser premier Super-Admin'}
              </button>

              {supabaseConfigured && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleGoogleSignIn()}
                  className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface disabled:opacity-50"
                >
                  Connexion Google
                </button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
