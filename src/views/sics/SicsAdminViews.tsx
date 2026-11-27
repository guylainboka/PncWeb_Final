import React, { useMemo, useState } from 'react';
import { usePnc } from '../../context/PncContext';
import { DRC_26_PROVINCES } from '../../data/drcGeoCatalog';
import type {
  FacilityCategoryCode,
  ManagedAccountRecord,
  MobileAppConnectionSpec,
  OperatorRole,
  SicsPlatformInstitution,
  SnicsAccessLevel,
} from '../../types/pnc';

const INITIAL_MOBILE_APPS: MobileAppConnectionSpec[] = [
  {
    id: 'pnc_citoyen',
    name: 'PNC Citoyen',
    institution: 'PNC',
    targetAudience: 'Citoyens (26 provinces RDC)',
    status: 'Connectée',
    capabilities: [
      'Envoi SOS géolocalisé temps réel',
      'Dépôt de plaintes & suivi de convocation',
      'Consultation des alertes officielles & disparitions',
      'Messagerie directe avec les opérateurs PNC',
    ],
    webhookTopic: 'citoyen.sos / citoyen.plainte / citoyen.inscription',
  },
];

export const SicsAccountsView: React.FC = () => {
  const {
    managedAccounts,
    createManagedAccount,
    resetManagedAccountPassword,
    updateManagedAccountScope,
    deleteManagedAccount,
    forceLogoutManagedAccount,
    refreshSicsAdminData,
  } = usePnc();

  const [institution, setInstitution] = useState<SicsPlatformInstitution>('PNC');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<OperatorRole>('operateur_communal');
  const [accessLevel, setAccessLevel] = useState<SnicsAccessLevel>(2);
  const [provinceCode, setProvinceCode] = useState('CD10');
  const [communeName, setCommuneName] = useState('');
  const [filterInst, setFilterInst] = useState<'ALL' | SicsPlatformInstitution>('ALL');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [editingAccount, setEditingAccount] = useState<ManagedAccountRecord | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editInstitution, setEditInstitution] = useState<SicsPlatformInstitution>('PNC');
  const [editRole, setEditRole] = useState<OperatorRole>('operateur_communal');
  const [editAccessLevel, setEditAccessLevel] = useState<SnicsAccessLevel>(2);
  const [editProvinceCode, setEditProvinceCode] = useState('CD10');
  const [editCommuneName, setEditCommuneName] = useState('Gombe');
  const [editActive, setEditActive] = useState(true);

  const [issuedCreds, setIssuedCreds] = useState<{
    loginId: string;
    email: string;
    password: string;
    institution: SicsPlatformInstitution;
  } | null>(null);

  const filteredAccounts = useMemo(
    () =>
      filterInst === 'ALL'
        ? managedAccounts
        : managedAccounts.filter((a) => a.institution === filterInst),
    [managedAccounts, filterInst]
  );

  const startEdit = (acc: ManagedAccountRecord) => {
    setEditingAccount(acc);
    setEditDisplayName(acc.displayName);
    setEditGrade(acc.grade ?? '');
    setEditPhone(acc.phone ?? '');
    setEditEmail(acc.email);
    setEditInstitution(acc.institution);
    setEditRole(acc.role);
    setEditAccessLevel(acc.accessLevel);
    setEditProvinceCode(acc.provinceCode);
    setEditCommuneName(acc.communeName);
    setEditActive(acc.active);
    setErrorMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await updateManagedAccountScope(editingAccount.id, {
        displayName: editDisplayName.trim(),
        grade: editGrade.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
        institution: editInstitution,
        role: editRole,
        accessLevel: editAccessLevel,
        provinceCode: editProvinceCode.trim().toUpperCase(),
        communeName: editCommuneName.trim(),
        active: editActive,
      });
      setActionMsg(`Compte ${editingAccount.loginId} mis à jour.`);
      setEditingAccount(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de modification.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await createManagedAccount({
        institution,
        loginId: loginId.trim() || undefined,
        password: password.trim() || undefined,
        role,
        accessLevel,
        provinceCode,
        communeName: communeName.trim(),
        requireOnboarding: true,
      });
      setIssuedCreds(res.issuedCredentials);
      setActionMsg(`Identifiant ${res.issuedCredentials.loginId} généré.`);
      setLoginId('');
      setPassword('');
      setCommuneName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la création du compte.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = (key: string, value: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(value).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  const handleResetPassword = async (accountId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await resetManagedAccountPassword(accountId);
      setIssuedCreds(res.issuedCredentials);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Échec de la réinitialisation.');
    } finally {
      setBusy(false);
    }
  };

  const handleForceLogout = async (acc: ManagedAccountRecord) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await forceLogoutManagedAccount(acc.id);
      setActionMsg(`Session de ${acc.loginId} déconnectée.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Échec de la déconnexion.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (acc: ManagedAccountRecord) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteManagedAccount(acc.id);
      setConfirmDeleteId(null);
      setActionMsg(`Compte ${acc.loginId} supprimé.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de supprimer ce compte.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Gestion des Comptes &amp; Habilitations
        </h1>
        <button
          type="button"
          onClick={() => void refreshSicsAdminData()}
          className="px-3.5 py-2 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
        >
          Actualiser
        </button>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {issuedCreds && (
          <div
            role="status"
            className="rounded-md border border-light-primary bg-light-secondary-container/60 p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="font-headline text-title-sm text-light-on-surface">
                ID généré à remettre à l&apos;agent ({issuedCreds.institution})
              </strong>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'all',
                      `Portail: ${issuedCreds.institution}\nID: ${issuedCreds.loginId}\nMot de passe initial: ${issuedCreds.password}`
                    )
                  }
                  className="px-2.5 py-1 rounded bg-brand-navy text-on-brand-navy font-label text-label-sm"
                >
                  {copiedKey === 'all' ? 'Copié' : 'Copier ID + MDP'}
                </button>
                <button
                  type="button"
                  onClick={() => setIssuedCreds(null)}
                  className="font-label text-label-sm text-light-on-surface-variant hover:underline"
                >
                  Masquer
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-body-sm bg-light-surface-container-lowest p-3.5 rounded-md border border-light-outline-variant">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-light-on-surface-variant block font-label text-label-sm">
                    Identifiant de connexion (ID)
                  </span>
                  <span className="text-title-md font-bold text-light-primary">
                    {issuedCreds.loginId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('id', issuedCreds.loginId)}
                  className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm"
                >
                  {copiedKey === 'id' ? 'Copié' : 'Copier'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-light-on-surface-variant block font-label text-label-sm">
                    Mot de passe initial
                  </span>
                  <span className="text-title-md font-bold text-sos-red">
                    {issuedCreds.password}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('pwd', issuedCreds.password)}
                  className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm"
                >
                  {copiedKey === 'pwd' ? 'Copié' : 'Copier'}
                </button>
              </div>
            </div>
          </div>
        )}

        {actionMsg && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-md bg-success-container text-on-success-container text-body-sm flex items-center justify-between"
          >
            <span>{actionMsg}</span>
            <button
              type="button"
              onClick={() => setActionMsg(null)}
              className="font-label text-label-sm underline"
            >
              Fermer
            </button>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="p-3 rounded-md bg-sos-container text-on-sos-container text-body-sm">
            {errorMsg}
          </div>
        )}

        {editingAccount && (
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="bg-light-surface-container-lowest border border-light-primary rounded-md p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Modifier le compte : <span className="font-mono">{editingAccount.loginId}</span>
              </h2>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="font-label text-label-sm text-light-on-surface-variant hover:underline"
              >
                Annuler
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Nom complet</span>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Grade / Fonction</span>
                <input
                  type="text"
                  value={editGrade}
                  onChange={(e) => setEditGrade(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Téléphone</span>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">E-mail</span>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Plateforme</span>
                <select
                  value={editInstitution}
                  onChange={(e) => setEditInstitution(e.target.value as SicsPlatformInstitution)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="PNC">PNC COMMAND</option>
                  <option value="DGM">DGM CONNECT</option>
                  <option value="ANR">ANR CONNECT</option>
                  <option value="SICS_ADMIN">SICS ADMIN</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Rôle</span>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as OperatorRole)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="operateur_communal">Opérateur local / poste</option>
                  <option value="commandement_provincial">Commandement provincial</option>
                  <option value="superviseur_national">Superviseur national</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Habilitation</span>
                <select
                  value={editAccessLevel}
                  onChange={(e) => setEditAccessLevel(Number(e.target.value) as SnicsAccessLevel)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value={1}>1 — Local</option>
                  <option value={2}>2 — Enquêteur</option>
                  <option value={3}>3 — Responsable</option>
                  <option value={4}>4 — Autorité</option>
                  <option value={5}>5 — Admin technique</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Province</span>
                <input
                  type="text"
                  value={editProvinceCode}
                  onChange={(e) => setEditProvinceCode(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Poste / Ville</span>
                <input
                  type="text"
                  value={editCommuneName}
                  onChange={(e) => setEditCommuneName(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>
              <label className="flex items-center gap-2 pt-5 text-body-sm">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                <span>Compte actif</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95 disabled:opacity-60"
              >
                Enregistrer les modifications
              </button>
            </div>
          </form>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Minimal Account Creation Form — generates ID & initial password; agent completes their info after login */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3.5 h-fit"
          >
            <h2 className="font-headline text-title-md text-light-on-surface">
              Créer un accès agent
            </h2>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">
                Plateforme
              </span>
              <select
                value={institution}
                onChange={(e) => setInstitution(e.target.value as SicsPlatformInstitution)}
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              >
                <option value="PNC">PNC COMMAND</option>
                <option value="DGM">DGM CONNECT</option>
                <option value="ANR">ANR CONNECT</option>
                <option value="SICS_ADMIN">SICS ADMIN (Super-Admin)</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Rôle</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as OperatorRole)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="operateur_communal">Opérateur local / poste</option>
                  <option value="commandement_provincial">Commandement provincial</option>
                  <option value="superviseur_national">Superviseur national</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Niveau (1–5)
                </span>
                <select
                  value={accessLevel}
                  onChange={(e) => setAccessLevel(Number(e.target.value) as SnicsAccessLevel)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value={1}>1 — Local</option>
                  <option value={2}>2 — Enquêteur</option>
                  <option value={3}>3 — Responsable</option>
                  <option value={4}>4 — Autorité</option>
                  <option value={5}>5 — Admin technique</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  ID (optionnel)
                </span>
                <input
                  type="text"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Généré à la fin"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Mot de passe initial
                </span>
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Auto si vide"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Province</span>
                <select
                  value={provinceCode}
                  onChange={(e) => setProvinceCode(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  {DRC_26_PROVINCES.map((p) => (
                    <option key={p.pcode} value={p.pcode}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Poste / Ville</span>
                <input
                  type="text"
                  value={communeName}
                  onChange={(e) => setCommuneName(e.target.value)}
                  placeholder="À compléter par l'agent"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="min-h-10 px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95 disabled:opacity-60"
            >
              {busy ? 'Génération ID...' : 'Créer et générer l’ID'}
            </button>
          </form>

          {/* Managed Accounts Directory */}
          <div className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Comptes actifs &amp; gérés ({filteredAccounts.length})
              </h2>
              <div className="flex items-center gap-1.5">
                {(['ALL', 'PNC', 'DGM', 'ANR', 'SICS_ADMIN'] as const).map((inst) => (
                  <button
                    key={inst}
                    type="button"
                    onClick={() => setFilterInst(inst)}
                    className={`px-2.5 py-1 rounded-md font-label text-label-sm whitespace-nowrap ${
                      filterInst === inst
                        ? 'bg-brand-navy text-on-brand-navy'
                        : 'border border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    {inst === 'ALL' ? 'Tous' : inst}
                  </button>
                ))}
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                Aucun compte pour ce filtre.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                      <th className="py-2 pr-3">ID / E-mail</th>
                      <th className="py-2 pr-3">Agent &amp; Coordonnées</th>
                      <th className="py-2 pr-3">Plateforme</th>
                      <th className="py-2 pr-3">Niveau</th>
                      <th className="py-2 pr-3">État &amp; Fiche</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
                    {filteredAccounts.map((acc) => {
                      const sessionLabel = !acc.active
                        ? 'Suspendu'
                        : acc.isOnline
                        ? 'En ligne'
                        : 'Hors ligne';
                      const sessionTone = !acc.active
                        ? 'text-sos-red'
                        : acc.isOnline
                        ? 'text-success'
                        : 'text-light-on-surface-variant';
                      const profileDone = acc.profileCompleted !== false;
                      return (
                        <tr key={acc.id}>
                          <td className="py-2.5 pr-3">
                            <span className="font-mono text-light-primary block">{acc.loginId}</span>
                            <span className="text-label-sm text-light-on-surface-variant">
                              {acc.email}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="font-headline text-title-sm block">{acc.displayName}</span>
                            <span className="text-label-sm text-light-on-surface-variant block">
                              {[acc.grade, acc.phone].filter(Boolean).join(' · ') || 'Infos en attente'}
                            </span>
                            <span className="text-label-sm text-light-on-surface-variant">
                              {acc.provinceCode} · {acc.communeName}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-label text-label-sm">{acc.institution}</td>
                          <td className="py-2.5 pr-3">
                            <select
                              aria-label={`Niveau d'accès pour ${acc.displayName}`}
                              value={acc.accessLevel}
                              onChange={(e) =>
                                void updateManagedAccountScope(acc.id, {
                                  accessLevel: Number(e.target.value) as SnicsAccessLevel,
                                })
                              }
                              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface text-label-sm"
                            >
                              <option value={1}>Niv. 1</option>
                              <option value={2}>Niv. 2</option>
                              <option value={3}>Niv. 3</option>
                              <option value={4}>Niv. 4</option>
                              <option value={5}>Niv. 5</option>
                            </select>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={`font-label text-label-sm block ${sessionTone}`}>
                              {sessionLabel}
                            </span>
                            <span
                              className={`font-label text-[11px] block ${
                                profileDone ? 'text-success' : 'text-warning'
                              }`}
                            >
                              {profileDone ? 'Profil complété' : 'En attente d’infos agent'}
                            </span>
                            {acc.lastSeenAt && (
                              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                                {acc.lastSeenAt}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(acc)}
                                className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                              >
                                Modifier
                              </button>
                              {acc.isOnline && acc.active && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleForceLogout(acc)}
                                  className="px-2 py-1 rounded border border-warning text-warning font-label text-label-sm hover:bg-warning-container/40"
                                >
                                  Déconnecter
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void updateManagedAccountScope(acc.id, { active: !acc.active })
                                }
                                className="px-2 py-1 rounded border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                              >
                                {acc.active ? 'Suspendre' : 'Activer'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleResetPassword(acc.id)}
                                className="px-2 py-1 rounded border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-secondary-container"
                              >
                                Réinit. MDP
                              </button>
                              {confirmDeleteId === acc.id ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDelete(acc)}
                                  className="px-2 py-1 rounded bg-sos-red text-on-sos-red font-label text-label-sm"
                                >
                                  Confirmer suppr.
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(acc.id)}
                                  className="px-2 py-1 rounded border border-sos-red text-sos-red font-label text-label-sm hover:bg-sos-container"
                                >
                                  Supprimer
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
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

export const SicsLogsView: React.FC = () => {
  const { connectionLogs, snicsAccessAudits, auditLogs, refreshSicsAdminData } = usePnc();
  const [filterInst, setFilterInst] = useState<'ALL' | SicsPlatformInstitution>('ALL');

  const filteredConnections = useMemo(
    () =>
      filterInst === 'ALL'
        ? connectionLogs
        : connectionLogs.filter((l) => l.institution === filterInst),
    [connectionLogs, filterInst]
  );

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Journaux de Connexion &amp; Audits
        </h1>
        <button
          type="button"
          onClick={() => void refreshSicsAdminData()}
          className="px-3.5 py-2 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
        >
          Actualiser
        </button>
      </header>

      <main className="p-6 flex flex-col gap-6">
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Connexions &amp; événements ({filteredConnections.length})
            </h2>
            <div className="flex items-center gap-1.5">
              {(['ALL', 'PNC', 'DGM', 'ANR', 'SICS_ADMIN'] as const).map((inst) => (
                <button
                  key={inst}
                  type="button"
                  onClick={() => setFilterInst(inst)}
                  className={`px-2.5 py-1 rounded-md font-label text-label-sm ${
                    filterInst === inst
                      ? 'bg-brand-navy text-on-brand-navy'
                      : 'border border-light-outline-variant text-light-on-surface-variant'
                  }`}
                >
                  {inst === 'ALL' ? 'Toutes' : inst}
                </button>
              ))}
            </div>
          </div>

          {filteredConnections.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center border border-dashed border-light-outline-variant rounded-md">
              Aucun événement enregistré.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-2 pr-4">Horodatage</th>
                    <th className="py-2 pr-4">Institution</th>
                    <th className="py-2 pr-4">Identifiant</th>
                    <th className="py-2 pr-4">Événement</th>
                    <th className="py-2 pr-4">Détail</th>
                    <th className="py-2">Résultat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
                  {filteredConnections.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 pr-4 font-mono tabular-nums text-light-on-surface-variant">
                        {log.timestamp}
                      </td>
                      <td className="py-2 pr-4 font-label text-label-sm">{log.institution}</td>
                      <td className="py-2 pr-4 font-mono text-light-primary">{log.loginId}</td>
                      <td className="py-2 pr-4 font-headline text-title-sm">{log.eventType}</td>
                      <td className="py-2 pr-4 text-light-on-surface">{log.detail}</td>
                      <td className="py-2">
                        <span
                          className={`font-label text-label-sm ${
                            log.success ? 'text-success' : 'text-sos-red'
                          }`}
                        >
                          {log.success ? 'Validé' : 'Refusé'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Consultations SNICS ({snicsAccessAudits.length})
            </h3>
            <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
              {snicsAccessAudits.slice(0, 20).map((a) => (
                <div
                  key={a.id}
                  className="border-b border-light-outline-variant pb-2 text-body-sm flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-title-sm">
                      [{a.institution}] {a.action}
                    </span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                      {a.timestamp}
                    </span>
                  </div>
                  <span className="text-light-on-surface-variant">
                    {a.operator} · {a.targetRef} · {a.justification}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Journal opérationnel PNC ({auditLogs.length})
            </h3>
            <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
              {auditLogs.slice(0, 20).map((a) => (
                <div
                  key={a.id}
                  className="border-b border-light-outline-variant pb-2 text-body-sm flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-title-sm">{a.action}</span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                      {a.timestamp}
                    </span>
                  </div>
                  <span className="text-light-on-surface-variant">{a.operator}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export const SicsMobileHubView: React.FC = () => {
  const {
    mobileWebhookEvents,
    mobileCitizens,
    registeredCitizensCount,
    commandGatewayStatus,
    geoFacilities,
    refreshCommandGateway,
    ingestMobileEventToDb,
    addMobileEmergencyFacility,
  } = usePnc();

  const [facName, setFacName] = useState('');
  const [facCategory, setFacCategory] = useState<FacilityCategoryCode>('hopital_sante');
  const [facProvince, setFacProvince] = useState('CD10');
  const [facCity, setFacCity] = useState('Kinshasa — Gombe');
  const [facAddress, setFacAddress] = useState('');
  const [facPhone, setFacPhone] = useState('112');
  const [facLat, setFacLat] = useState('-4.3039');
  const [facLng, setFacLng] = useState('15.3081');
  const [facNotice, setFacNotice] = useState<string | null>(null);

  const emergencyFacilities = useMemo(
    () =>
      geoFacilities.filter((f) =>
        ['hopital_sante', 'commissariat_police', 'protection_civile', 'pompiers', 'ambulance'].includes(
          f.category
        )
      ),
    [geoFacilities]
  );

  const handleProvinceChange = (pcode: string) => {
    setFacProvince(pcode);
    const prov = DRC_26_PROVINCES.find((p) => p.pcode === pcode);
    if (prov) {
      setFacCity(prov.capital);
      setFacLat(String(prov.centroid[0]));
      setFacLng(String(prov.centroid[1]));
    }
  };

  const handleAddFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facName.trim()) return;
    await addMobileEmergencyFacility({
      name: facName.trim(),
      category: facCategory,
      provinceCode: facProvince,
      cityOrTerritory: facCity.trim() || 'Centre',
      address: facAddress.trim() || facCity.trim(),
      phoneNumber: facPhone.trim() || '112',
      latitude: Number(facLat) || -4.3039,
      longitude: Number(facLng) || 15.3081,
    });
    setFacNotice(`Service « ${facName.trim()} » publié pour les appels SOS mobiles.`);
    setFacName('');
    setFacAddress('');
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Application Mobile Citoyenne &amp; Services d&apos;Urgence
        </h1>
        <button
          type="button"
          onClick={() => void refreshCommandGateway()}
          className="px-3.5 py-2 rounded-md border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
        >
          Actualiser
        </button>
      </header>

      <main className="p-6 flex flex-col gap-6">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {INITIAL_MOBILE_APPS.map((app) => (
            <article
              key={app.id}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-title-md text-light-on-surface">{app.name}</h2>
                  <span
                    className={`font-label text-label-sm ${
                      app.status === 'Connectée' ? 'text-success' : 'text-warning'
                    }`}
                  >
                    {app.status}
                  </span>
                </div>
                <p className="font-label text-label-sm text-light-primary">
                  {app.institution} · {app.targetAudience}
                </p>
                <ul className="list-disc pl-4 font-body text-body-sm text-light-on-surface-variant space-y-1">
                  {app.capabilities.map((cap) => (
                    <li key={cap}>{cap}</li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-light-outline-variant pt-2.5 font-mono text-label-sm text-light-on-surface-variant">
                {app.webhookTopic}
              </div>
            </article>
          ))}

          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Citoyens inscrits (Application Mobile)
              </h2>
              <span className="font-display text-display-md text-light-primary tabular-nums">
                {registeredCitizensCount}
              </span>
            </div>
            {mobileCitizens.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-4 border border-dashed border-light-outline-variant rounded-md text-center">
                Aucune inscription citoyenne reçue depuis l&apos;application mobile pour le moment.
              </p>
            ) : (
              <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                {mobileCitizens.slice(0, 8).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-1.5 text-body-sm"
                  >
                    <span className="font-headline text-title-sm truncate">{c.fullName}</span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant shrink-0">
                      {c.provinceCode} · {c.phone || c.commune}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>

        {/* Add Emergency Service & Geolocation for Citizen Mobile SOS */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => void handleAddFacility(e)}
            className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3.5"
          >
            <h2 className="font-headline text-title-md text-light-on-surface">
              Ajouter Service d&apos;Urgence &amp; Localisation (SOS Mobile)
            </h2>

            {facNotice && (
              <div
                role="status"
                className="p-3 rounded-md bg-success-container text-on-success-container text-body-sm"
              >
                {facNotice}
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Nom du service / établissement *</span>
              <input
                type="text"
                required
                value={facName}
                onChange={(e) => setFacName(e.target.value)}
                placeholder="Ex. Hôpital Général de Kinshasa / Poste Police Gombe"
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Catégorie d&apos;urgence</span>
                <select
                  value={facCategory}
                  onChange={(e) => setFacCategory(e.target.value as FacilityCategoryCode)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  <option value="hopital_sante">Hôpital / Santé</option>
                  <option value="commissariat_police">Poste de Police PNC</option>
                  <option value="protection_civile">Protection Civile</option>
                  <option value="pompiers">Sapeurs-Pompiers</option>
                  <option value="ambulance">Ambulance / Secours</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Téléphone d&apos;urgence</span>
                <input
                  type="text"
                  required
                  value={facPhone}
                  onChange={(e) => setFacPhone(e.target.value)}
                  placeholder="+243... ou 112"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Province (RDC)</span>
                <select
                  value={facProvince}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                >
                  {DRC_26_PROVINCES.map((p) => (
                    <option key={p.pcode} value={p.pcode}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Ville / Commune</span>
                <input
                  type="text"
                  value={facCity}
                  onChange={(e) => setFacCity(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">Adresse / Repère</span>
              <input
                type="text"
                value={facAddress}
                onChange={(e) => setFacAddress(e.target.value)}
                placeholder="Avenue, quartier, référence..."
                className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Latitude GPS</span>
                <input
                  type="number"
                  step="0.0001"
                  value={facLat}
                  onChange={(e) => setFacLat(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Longitude GPS</span>
                <input
                  type="number"
                  step="0.0001"
                  value={facLng}
                  onChange={(e) => setFacLng(e.target.value)}
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface text-body-sm font-mono tabular-nums"
                />
              </label>
            </div>

            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-md bg-sos-red text-on-sos-red font-headline text-label-md hover:bg-light-error"
            >
              Enregistrer &amp; diffuser vers l&apos;app citoyenne
            </button>
          </form>

          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Services d&apos;urgence géolocalisés ({emergencyFacilities.length})
            </h2>
            <div className="flex flex-col gap-2 max-h-[440px] overflow-y-auto">
              {emergencyFacilities.slice(0, 20).map((f) => (
                <div
                  key={f.id}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-headline text-title-sm text-light-on-surface truncate">
                      {f.name}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {f.subType || f.category} · {f.provinceName} ({f.cityOrTerritory}) ·{' '}
                      <span className="font-mono tabular-nums">
                        {f.latitude.toFixed(4)}, {f.longitude.toFixed(4)}
                      </span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-label-sm text-light-primary block tabular-nums">
                      {f.phoneNumber}
                    </span>
                    <span className="font-label text-[11px] text-success">Actif mobile SOS</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Événements mobiles ({mobileWebhookEvents.length})
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {commandGatewayStatus && commandGatewayStatus.connectedStreams > 0
                ? `${commandGatewayStatus.connectedStreams} flux actif(s) · ${commandGatewayStatus.pendingCount} en attente`
                : 'En attente de flux mobile'}
            </span>
          </div>

          {mobileWebhookEvents.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
              Aucun événement en file d&apos;attente.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {mobileWebhookEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-headline text-title-sm text-light-on-surface">
                      {ev.typeLabel || ev.eventType} · {ev.reference || ev.id}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {ev.description} · {ev.commune} ({ev.provinceCode}) · {ev.receivedAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void ingestMobileEventToDb(ev.id)}
                    className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Ingérer vers la base
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
