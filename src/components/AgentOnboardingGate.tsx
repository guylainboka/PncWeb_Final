import React, { useState } from 'react';
import { ResilientImage } from './ResilientImage';
import { usePnc } from '../context/PncContext';
import { DRC_26_PROVINCES } from '../data/drcGeoCatalog';
import { STITCH_IMAGES } from '../data/initialData';

export const AgentOnboardingGate: React.FC = () => {
  const { sicsAccount, completeOwnOnboardingProfile, logout } = usePnc();

  const initialName =
    sicsAccount?.displayName && !sicsAccount.displayName.includes('(Profil à compléter)')
      ? sicsAccount.displayName
      : '';

  const [displayName, setDisplayName] = useState(initialName);
  const [grade, setGrade] = useState(sicsAccount?.grade ?? '');
  const [phone, setPhone] = useState(sicsAccount?.phone ?? '');
  const [email, setEmail] = useState(sicsAccount?.email ?? '');
  const [provinceCode, setProvinceCode] = useState(sicsAccount?.provinceCode || 'CD10');
  const [communeName, setCommuneName] = useState(
    sicsAccount?.communeName && sicsAccount.communeName !== 'À définir'
      ? sicsAccount.communeName
      : ''
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!sicsAccount) return null;

  const portalLabel =
    sicsAccount.institution === 'DGM'
      ? 'DGM CONNECT'
      : sicsAccount.institution === 'ANR'
      ? 'ANR CONNECT'
      : sicsAccount.institution === 'SICS_ADMIN'
      ? 'SICS ADMIN'
      : 'PNC COMMAND';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword.length < 6) {
      setErrorMsg('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setSubmitting(true);
    try {
      await completeOwnOnboardingProfile({
        displayName: displayName.trim(),
        grade: grade.trim(),
        phone: phone.trim(),
        email: email.trim(),
        provinceCode,
        communeName: communeName.trim(),
        newPassword,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-light-surface-container-low flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
          <div className="flex items-center gap-3">
            {sicsAccount.institution === 'DGM' ? (
              <img
                src="/assets/aistudio/dgm-logo_4de68148.png"
                alt="DGM"
                referrerPolicy="no-referrer"
                className="h-11 w-auto object-contain bg-white rounded px-1.5 py-0.5 border border-light-outline-variant"
              />
            ) : sicsAccount.institution === 'ANR' ? null : (
              <ResilientImage
                src={STITCH_IMAGES.pncCrest}
                alt="SNICS RDC"
                fallbackIcon="shield"
                className="h-11 w-auto object-contain"
              />
            )}
            <div>
              <h1 className="font-headline text-headline-md text-light-on-surface">
                Activation du compte agent · {portalLabel}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-body-sm text-light-on-surface-variant">
                <span>ID : <strong className="font-mono text-light-primary">{sicsAccount.loginId}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Niveau {sicsAccount.accessLevel}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="px-3.5 py-2 rounded-md border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
          >
            Se déconnecter
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 rounded-md bg-sos-container text-on-sos-container text-body-sm">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Nom complet *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex. Jean-Pierre Kabongo"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Grade / Fonction *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="Ex. Inspecteur principal / Analyste"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Téléphone *
              </span>
              <input
                type="tel"
                required
                minLength={6}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex. +243 81 000 0000"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md font-mono"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                E-mail professionnel *
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex. j.kabongo@pnc.cd"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Province d&apos;affectation *
              </span>
              <select
                value={provinceCode}
                onChange={(e) => setProvinceCode(e.target.value)}
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              >
                {DRC_26_PROVINCES.map((p) => (
                  <option key={p.pcode} value={p.pcode}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Poste / Ville / Commune *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={communeName}
                onChange={(e) => setCommuneName(e.target.value)}
                placeholder="Ex. Gombe / Poste Frontalier Kasumbalesa"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              />
            </label>
          </div>

          <div className="border-t border-light-outline-variant pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Créer votre mot de passe personnel *
              </span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 caractères"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Confirmer le mot de passe *
              </span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Répéter le mot de passe"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-body-md"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 px-6 py-2.5 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-lg hover:opacity-95 transition-opacity disabled:opacity-60"
          >
            {submitting ? 'Enregistrement...' : 'Valider mes informations et accéder'}
          </button>
        </form>
      </div>
    </div>
  );
};
