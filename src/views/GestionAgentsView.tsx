import React, { useState } from 'react';
import { usePnc } from '../context/PncContext';
import { DRC_26_PROVINCES } from '../data/drcGeoCatalog';
import type { AgentAccount, OperatorRole } from '../types/pnc';

export const GestionAgentsView: React.FC = () => {
  const { agents, isAdminUser, currentUser, updateOperatorAccess } = usePnc();
  const [selectedAgent, setSelectedAgent] = useState<AgentAccount | null>(null);
  const [editRole, setEditRole] = useState<OperatorRole>('operateur_communal');
  const [editProvince, setEditProvince] = useState('CD10');
  const [editCommune, setEditCommune] = useState('');
  const [saving, setSaving] = useState(false);

  const openAccessEditor = (agent: AgentAccount) => {
    setSelectedAgent(agent);
    setEditRole(agent.role ?? 'operateur_communal');
    setEditProvince(agent.provinceCode ?? 'CD10');
    setEditCommune(agent.communeName ?? '');
  };

  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgent || !isAdminUser) return;
    setSaving(true);
    try {
      await updateOperatorAccess(selectedAgent.id, {
        role: editRole,
        provinceCode: editRole === 'superviseur_national' ? 'ALL' : editProvince,
        communeName:
          editRole === 'operateur_communal' ? editCommune.trim() || 'Gombe' : 'ALL',
      });
      setSelectedAgent(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Gestion des opérateurs &amp; habilitations
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Comptes réels authentifiés via Supabase Auth et synchronisés dans PostgreSQL
            (pnc_operators)
          </p>
        </div>
      </header>

      <main className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Real Authenticated Users Table */}
        <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-4 py-3.5 border-b border-light-outline-variant flex items-center justify-between">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Utilisateurs enregistrés
            </h2>
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
              {agents.length} compte{agents.length > 1 ? 's' : ''} réel{agents.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    E-mail Google vérifié
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Nom complet
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Périmètre &amp; Rôle
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Statut
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                    Habilitation
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {agents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                    >
                      Aucun utilisateur enregistré dans Supabase pour le moment.
                    </td>
                  </tr>
                ) : (
                  agents.map((agent) => {
                    const isSelf = agent.id === currentUser?.uid;
                    return (
                      <tr key={agent.id}>
                        <td className="px-4 py-3.5 font-mono text-mono-md text-light-on-surface">
                          {agent.email || agent.matricule}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                          {agent.name} {isSelf ? '(Vous)' : ''}
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-sm text-light-on-surface-variant">
                          {agent.stationAndRole}
                          {agent.communeName && agent.communeName !== 'ALL'
                            ? ` (${agent.communeName})`
                            : ''}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                              agent.active
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-surface-container-high text-light-on-surface-variant'
                            }`}
                          >
                            {agent.active ? 'Actif' : 'Suspendu'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {isAdminUser ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openAccessEditor(agent)}
                                className="whitespace-nowrap px-3 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors"
                              >
                                Rôle
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateOperatorAccess(agent.id, { active: !agent.active })
                                  }
                                  className="whitespace-nowrap px-3 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors"
                                >
                                  {agent.active ? 'Désactiver' : 'Activer'}
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              Lecture seule
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Real Registration & Admin Access Controls */}
        <section className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          {selectedAgent && isAdminUser ? (
            <>
              <h2 className="font-headline text-title-md text-light-on-surface">
                Modifier l&apos;habilitation
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {selectedAgent.name} ({selectedAgent.email || selectedAgent.id})
              </p>
              <form onSubmit={(e) => void handleSaveAccess(e)} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Rôle RBAC</span>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as OperatorRole)}
                    className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                  >
                    <option value="operateur_communal">Opérateur Communal</option>
                    <option value="commandement_provincial">Commandement Provincial</option>
                    <option value="superviseur_national">Superviseur National (26 prov.)</option>
                  </select>
                </label>

                {editRole !== 'superviseur_national' && (
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-light-on-surface">
                      Province assignée
                    </span>
                    <select
                      value={editProvince}
                      onChange={(e) => setEditProvince(e.target.value)}
                      className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                    >
                      {DRC_26_PROVINCES.map((p) => (
                        <option key={p.pcode} value={p.pcode}>
                          {p.pcode} — {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {editRole === 'operateur_communal' && (
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-light-on-surface">
                      Commune / Secteur
                    </span>
                    <input
                      type="text"
                      value={editCommune}
                      onChange={(e) => setEditCommune(e.target.value)}
                      placeholder="Ex. Gombe"
                      className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-sm text-light-on-surface"
                    />
                  </label>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors disabled:opacity-60"
                  >
                    {saving ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAgent(null)}
                    className="min-h-10 px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-md"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <h2 className="font-headline text-title-md text-light-on-surface">
                Enrôlement des nouveaux utilisateurs
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Les comptes factices ne sont plus autorisés. Chaque nouvel opérateur s&apos;enregistre
                automatiquement dans Firestore lors de sa première connexion Google vérifiée.
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {isAdminUser
                  ? 'En tant que superviseur national administrateur, cliquez sur « Rôle » ou « Désactiver » sur la ligne d’un utilisateur pour ajuster son périmètre provincial et communal.'
                  : 'Seul un administrateur habilité peut promouvoir ou suspendre d’autres comptes opérateurs.'}
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  );
};
