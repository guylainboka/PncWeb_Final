import React, { useState } from 'react';
import { usePnc } from '../../context/PncContext';
import type { SnicsAccessLevel, SnicsSpecializedCategory } from '../../types/pnc';

const SPECIALIZED_SERVICES: Array<{
  category: SnicsSpecializedCategory;
  label: string;
  identifierPlaceholder: string;
  icon: string;
}> = [
  {
    category: 'imei_vole',
    label: 'Téléphones volés (IMEI)',
    identifierPlaceholder: 'Numéro IMEI (15 chiffres)',
    icon: 'smartphone',
  },
  {
    category: 'document_falsifie',
    label: 'Documents falsifiés / perdus',
    identifierPlaceholder: 'N° Passeport / Carte / Document',
    icon: 'badge',
  },
  {
    category: 'objet_saisi',
    label: 'Objets saisis & scellés',
    identifierPlaceholder: 'N° Scellé / Lot inventaire',
    icon: 'inventory_2',
  },
  {
    category: 'criminalistique',
    label: 'Criminalistique & laboratoires',
    identifierPlaceholder: 'Réf. prélèvement / Analyse',
    icon: 'biotech',
  },
  {
    category: 'demande_judiciaire',
    label: 'Demandes judiciaires (Réquisitions)',
    identifierPlaceholder: 'N° Réquisition / Ordonnance',
    icon: 'gavel',
  },
  {
    category: 'cooperation_intl',
    label: 'Coopération internationale',
    identifierPlaceholder: 'Réf. Interpol / Commission rogatoire',
    icon: 'public',
  },
  {
    category: 'archive_judiciaire',
    label: 'Archives judiciaires',
    identifierPlaceholder: 'Cote archive / Année',
    icon: 'archive',
  },
];

const ACCESS_LEVELS_MATRIX: Array<{
  level: SnicsAccessLevel;
  title: string;
  scope: string;
  restrictions: string;
}> = [
  {
    level: 1,
    title: 'Niveau 1 — Consultation locale',
    scope: 'Vérifications simples dans le périmètre local de l’unité.',
    restrictions: 'Aucun accès aux dossiers confidentiels nationaux ni aux renseignements ANR.',
  },
  {
    level: 2,
    title: 'Niveau 2 — Enquêteur',
    scope: 'Accès aux dossiers qui lui sont explicitement confiés.',
    restrictions: 'Consultation sensible soumise à justification et validation hiérarchique.',
  },
  {
    level: 3,
    title: 'Niveau 3 — Responsable institutionnel',
    scope: 'Validation des demandes, supervision des échanges et arbitrage renseignements.',
    restrictions: 'Limité au périmètre de son institution (PNC, DGM, ANR ou Justice).',
  },
  {
    level: 4,
    title: 'Niveau 4 — Autorité nationale habilitée',
    scope: 'Coordination interinstitutionnelle de haut niveau et audit de conformité.',
    restrictions: 'Toutes les consultations restent journalisées sans suppression possible.',
  },
  {
    level: 5,
    title: 'Niveau 5 — Administrateur technique',
    scope: 'Supervision technique de l’infrastructure, connectivité et disponibilité.',
    restrictions:
      'AUCUN accès automatique au contenu confidentiel. Ne peut ni modifier un dossier judiciaire ni effacer les journaux d’accès.',
  },
];

export const SnicsSpecializedAndSecurityTab: React.FC = () => {
  const {
    snicsSpecializedRecords,
    snicsAccessAudits,
    snicsInstitution,
    snicsAccessLevel,
    setSnicsAccessLevel,
    createSpecializedRecord,
    navigate,
  } = usePnc();

  const [activeCategory, setActiveCategory] = useState<SnicsSpecializedCategory>('imei_vole');
  const [title, setTitle] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [status, setStatus] = useState('Actif / Signalé');
  const [details, setDetails] = useState('');

  const currentMeta =
    SPECIALIZED_SERVICES.find((s) => s.category === activeCategory) ?? SPECIALIZED_SERVICES[0];
  const categoryRecords = snicsSpecializedRecords.filter((r) => r.category === activeCategory);

  return (
    <div className="flex flex-col gap-6">
      {/* Section 10: Complementary Specialized Registries (non-duplicated) */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Services spécialisés complémentaires
          </h3>
          <button
            type="button"
            onClick={() => navigate('verifications')}
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Vérifications &amp; Disparus →
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {SPECIALIZED_SERVICES.map((srv) => {
            const count = snicsSpecializedRecords.filter((r) => r.category === srv.category).length;
            return (
              <button
                key={srv.category}
                type="button"
                onClick={() => setActiveCategory(srv.category)}
                className={`px-3 py-2 rounded-md border font-label text-label-sm flex items-center gap-1.5 transition-colors ${
                  activeCategory === srv.category
                    ? 'bg-brand-navy text-on-brand-navy border-brand-navy'
                    : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{srv.icon}</span>
                <span>
                  {srv.label} ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title.trim() || !identifier.trim()) return;
              await createSpecializedRecord({
                category: activeCategory,
                title: title.trim(),
                identifier: identifier.trim(),
                institution: snicsInstitution,
                status: status.trim(),
                details: details.trim(),
              });
              setTitle('');
              setIdentifier('');
              setDetails('');
            }}
            className="lg:col-span-5 rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-3"
          >
            <h4 className="font-headline text-title-sm text-light-on-surface">
              Ajouter dans : {currentMeta.label}
            </h4>
            <input
              type="text"
              required
              placeholder={currentMeta.identifierPlaceholder + ' *'}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-white text-body-sm"
            />
            <input
              type="text"
              required
              placeholder="Intitulé / Objet *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-white text-body-sm"
            />
            <input
              type="text"
              placeholder="Statut (ex: Bloqué, Sous scellé, En cours)"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-white text-body-sm"
            />
            <textarea
              rows={2}
              placeholder="Détails, numéro de procédure, laboratoire ou autorité..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="px-3 py-2 rounded-md border border-light-outline-variant bg-white text-body-sm"
            />
            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md"
            >
              Enregistrer ({snicsInstitution})
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-2.5">
            {categoryRecords.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center border border-dashed border-light-outline-variant rounded-md">
                Aucun enregistrement dans « {currentMeta.label} ».
              </p>
            ) : (
              categoryRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-md border border-light-outline-variant p-3.5 flex flex-col gap-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-light-primary">
                      {rec.reference} · {rec.identifier}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm">
                      {rec.institution} · {rec.status}
                    </span>
                  </div>
                  <p className="font-headline text-title-sm text-light-on-surface">{rec.title}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {rec.details || 'Aucun détail complémentaire'} · {rec.recordedAt}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Section 9: 5-Level Access Control & Immutable Audit */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Gouvernance des accès à 5 niveaux
          </h3>
          <div className="flex flex-col gap-2.5">
            {ACCESS_LEVELS_MATRIX.map((lvl) => {
              const active = snicsAccessLevel === lvl.level;
              return (
                <button
                  key={lvl.level}
                  type="button"
                  onClick={() => setSnicsAccessLevel(lvl.level)}
                  className={`text-left rounded-md border p-3.5 transition-colors ${
                    active
                      ? 'border-light-primary bg-light-secondary-container/40'
                      : 'border-light-outline-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-title-sm text-light-on-surface">
                      {lvl.title}
                    </span>
                    {active && (
                      <span className="px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                        Actif
                      </span>
                    )}
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface mt-1">{lvl.scope}</p>
                  <p className="font-body text-body-sm text-sos-red mt-0.5">{lvl.restrictions}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Journal immuable de traçabilité ({snicsAccessAudits.length})
            </h3>
          </div>

          {snicsAccessAudits.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant py-6 text-center">
              Aucune écriture d&apos;audit SNICS enregistrée pour le moment.
            </p>
          ) : (
            <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto pr-1">
              {snicsAccessAudits.map((aud) => (
                <div
                  key={aud.id}
                  className={`rounded-md border p-3 ${
                    aud.outcome === 'Accès bloqué (Niveau 5)'
                      ? 'border-sos-red bg-sos-container/25'
                      : 'border-light-outline-variant bg-light-surface-container-low'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-primary">
                      {aud.operator} · {aud.institution} (Niv. {aud.accessLevel})
                    </span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      {aud.timestamp}
                    </span>
                  </div>
                  <p className="font-headline text-title-sm text-light-on-surface mt-0.5">
                    {aud.action} {aud.targetRef ? `— ${aud.targetRef}` : ''}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Motif : {aud.justification} · Statut : <strong>{aud.outcome}</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
