import React from 'react';
import { usePnc } from '../../context/PncContext';
import type { SnicsInstitution, SnicsTabId } from '../../types/pnc';

interface SnicsOverviewTabProps {
  onSelectTab: (tab: SnicsTabId) => void;
}

const INSTITUTION_SCOPES: Array<{
  code: SnicsInstitution;
  title: string;
  system: string;
  authorizedScope: string;
  badgeClass: string;
}> = [
  {
    code: 'PNC',
    title: 'Police Nationale Congolaise',
    system: 'Procédures & dossiers judiciaires',
    authorizedScope: 'Identité, procédures, mandats et décisions judiciaires',
    badgeClass: 'bg-light-primary-container text-light-on-primary-container',
  },
  {
    code: 'DGM',
    title: 'Direction Générale de Migration',
    system: 'Données migratoires & frontières',
    authorizedScope: 'Entrées, sorties, visas et documents migratoires',
    badgeClass: 'bg-info-container text-on-info-container',
  },
  {
    code: 'ANR',
    title: 'Agence Nationale de Renseignements',
    system: 'Informations relevant de ses compétences légales',
    authorizedScope: 'Informations communicables après validation habilitée',
    badgeClass: 'bg-warning-container text-on-warning-container',
  },
  {
    code: 'Justice',
    title: 'Pouvoir Judiciaire & Parquets',
    system: 'Mandats, ordonnances & jugements',
    authorizedScope: 'Mandats, ordonnances, condamnations vérifiées et décisions',
    badgeClass: 'bg-success-container text-on-success-container',
  },
];

export const SnicsOverviewTab: React.FC<SnicsOverviewTabProps> = ({ onSelectTab }) => {
  const {
    snicsDossiers,
    snicsInvestigations,
    snicsWarrants,
    snicsConvictions,
    snicsUnconfirmedIntel,
    snicsExchanges,
    snicsSpecializedRecords,
    snicsAccessAudits,
    snicsAccessLevel,
    missingPersons,
    vehicles,
    complaints,
    navigate,
  } = usePnc();

  const activeDossiersCount = snicsDossiers.filter(
    (d) => d.judicialStatus !== 'classe_sans_suite' && d.judicialStatus !== 'rehabilite'
  ).length;
  const closedDossiersCount = snicsDossiers.filter(
    (d) =>
      d.judicialStatus === 'acquitte' ||
      d.judicialStatus === 'classe_sans_suite' ||
      d.judicialStatus === 'rehabilite'
  ).length;
  const activeWarrantsCount = snicsWarrants.filter((w) => w.status === 'Actif').length;
  const expiredOrSuspendedWarrants = snicsWarrants.filter((w) => w.status !== 'Actif').length;
  const pendingExchangesCount = snicsExchanges.filter(
    (e) => e.status === 'Validation requise' || e.status === 'Transmis'
  ).length;
  const activeMissingCount = missingPersons.filter((m) => !m.found).length;
  const stolenVehiclesCount = vehicles.filter((v) => v.status === 'Signalé volé').length;
  const pendingIntelVerificationCount = snicsUnconfirmedIntel.filter(
    (i) => i.verificationStatus === 'En vérification'
  ).length;
  const securityAlertsCount = snicsAccessAudits.filter(
    (a) => a.outcome === 'Accès bloqué (Niveau 5)' || a.outcome === 'Validation requise'
  ).length;

  return (
    <div className="flex flex-col gap-6">
      {/* Architecture Banner */}
      <section className="rounded-lg bg-brand-navy text-on-brand-navy p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-inverse-primary">
              Pôle National d&apos;Interconnexion
            </span>
            <h2 className="font-headline text-headline-md text-on-brand-navy mt-1">
              Système National d&apos;Information et de Coordination Sécuritaire (SNICS)
            </h2>
          </div>
          <div className="rounded-md bg-white/10 border border-white/15 px-3.5 py-2.5 text-right">
            <span className="font-label text-label-sm text-light-inverse-primary block">
              Passerelle Interinstitutionnelle
            </span>
            <span className="font-headline text-title-sm text-on-brand-navy">
              PNC · DGM · ANR · Justice actives
            </span>
          </div>
        </div>
      </section>

      {/* Aggregated Executive Metrics (Section 11) */}
      <section
        aria-label="Indicateurs agrégés SNICS"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Dossiers criminels actifs / clôturés
          </span>
          <p className="font-display text-display-md text-light-on-surface tabular-nums mt-1">
            {activeDossiersCount} <span className="text-title-sm text-success">/ {closedDossiersCount} clôturés</span>
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {snicsInvestigations.filter((i) => i.status !== 'Clôturée').length} enquêtes ouvertes
          </span>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Échanges &amp; Demandes en attente
          </span>
          <p className="font-display text-display-md text-light-primary tabular-nums mt-1">
            {snicsExchanges.length}{' '}
            <span className="text-title-sm text-warning">({pendingExchangesCount} en cours)</span>
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Transmissions journalisées avec provenance
          </span>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Mandats actifs / suspendus ou exécutés
          </span>
          <p className="font-display text-display-md text-sos-red tabular-nums mt-1">
            {activeWarrantsCount}{' '}
            <span className="text-title-sm text-light-on-surface-variant">
              / {expiredOrSuspendedWarrants} inactifs
            </span>
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {snicsConvictions.length} condamnation(s) vérifiée(s)
          </span>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Documents à vérifier &amp; Alertes sécurité
          </span>
          <p className="font-display text-display-md text-warning tabular-nums mt-1">
            {pendingIntelVerificationCount +
              snicsSpecializedRecords.filter((r) => r.category === 'document_falsifie').length}{' '}
            <span className="text-title-sm text-sos-red">({securityAlertsCount} alertes IT)</span>
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Renseignements non confirmés isolés
          </span>
        </article>
      </section>

      {/* Compartmentalization Matrix: PNC - DGM - ANR - Justice */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Architecture compartimentée PNC – DGM – ANR – Justice
          </h3>
          <button
            type="button"
            onClick={() => onSelectTab('exchanges')}
            className="min-h-9 px-3.5 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:bg-light-primary transition-colors"
          >
            Ouvrir la passerelle d&apos;échanges
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {INSTITUTION_SCOPES.map((inst) => (
            <div
              key={inst.code}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`px-2 py-0.5 rounded-md font-label text-label-sm ${inst.badgeClass}`}>
                  {inst.code}
                </span>
                <span className="font-label text-label-sm text-success flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  Connecté
                </span>
              </div>
              <h4 className="font-headline text-title-sm text-light-on-surface">{inst.title}</h4>
              <p className="font-label text-label-sm text-light-primary">{inst.system}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Périmètre partageable : {inst.authorizedScope}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Non-duplication Bridge with Existing Command Center Modules */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Modules opérationnels connectés
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-md border border-light-outline-variant p-4 flex items-center justify-between gap-3">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Personnes disparues (actif)
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {activeMissingCount} dossier(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('verifications')}
              className="px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-secondary-container"
            >
              Ouvrir Disparus
            </button>
          </div>

          <div className="rounded-md border border-light-outline-variant p-4 flex items-center justify-between gap-3">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Véhicules signalés volés
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {stolenVehiclesCount} véhicule(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('verifications')}
              className="px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-secondary-container"
            >
              Ouvrir Véhicules
            </button>
          </div>

          <div className="rounded-md border border-light-outline-variant p-4 flex items-center justify-between gap-3">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Plaintes &amp; Convocations
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {complaints.length} plainte(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('complaints')}
              className="px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-secondary-container"
            >
              Ouvrir Plaintes
            </button>
          </div>
        </div>
      </section>

      {/* Quick Launch into the 6 SNICS Services + Recent Traceability */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Accès rapide aux 6 pôles SNICS
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                tab: 'dossiers' as const,
                title: '1. Base nationale des dossiers',
                desc: 'Liste des dossiers inscrits, ajout, statuts séparés, scellés.',
                icon: 'folder_shared',
              },
              {
                tab: 'investigations' as const,
                title: '2. Gestion des enquêtes',
                desc: 'OPJ, chronologie, échéances, demandes DGM/ANR en lecture contrôlée.',
                icon: 'policy',
              },
              {
                tab: 'registries' as const,
                title: '3. Mandats, Condamnés & DGM',
                desc: 'Mandats, condamnations vérifiées, renseignements isolés, contrôle frontières.',
                icon: 'gavel',
              },
              {
                tab: 'exchanges' as const,
                title: '4. Échanges PNC–DGM–ANR',
                desc: 'Passerelle sécurisée avec provenance, fiabilité et expiration.',
                icon: 'swap_horiz',
              },
              {
                tab: 'ai_center' as const,
                title: '5. IA Analyse, Contrôle & Conversion',
                desc: 'Analyse PV, contrôle conformité, conversion PV/JSON/CSV, traduction.',
                icon: 'auto_awesome',
              },
              {
                tab: 'specialized_security' as const,
                title: '6. Services & Sécurité 5 niveaux',
                desc: `IMEI, faux documents, scellés · Niveau ${snicsAccessLevel}/5 · Audit immuable.`,
                icon: 'verified_user',
              },
            ].map((card) => (
              <button
                key={card.title}
                type="button"
                onClick={() => onSelectTab(card.tab)}
                className="text-left rounded-md border border-light-outline-variant p-3.5 hover:bg-light-surface-container-low transition-colors flex items-start gap-3"
              >
                <span className="material-symbols-outlined text-[22px] text-light-primary shrink-0 mt-0.5">
                  {card.icon}
                </span>
                <div>
                  <p className="font-headline text-title-sm text-light-on-surface">{card.title}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{card.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Historique récent des consultations &amp; sécurité
            </h3>
            <button
              type="button"
              onClick={() => onSelectTab('specialized_security')}
              className="font-label text-label-sm text-light-primary hover:underline"
            >
              Tout voir
            </button>
          </div>
          {snicsAccessAudits.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Aucune action sensible enregistrée pour le moment. Toute consultation ou transmission
              SNICS est automatiquement horodatée et conservée sans possibilité de suppression.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {snicsAccessAudits.slice(0, 5).map((aud) => (
                <div
                  key={aud.id}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-primary">
                      {aud.institution} · Niv. {aud.accessLevel}
                    </span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      {aud.timestamp}
                    </span>
                  </div>
                  <p className="font-headline text-title-sm text-light-on-surface truncate">
                    {aud.action} {aud.targetRef ? `(${aud.targetRef})` : ''}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    Motif : {aud.justification}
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
