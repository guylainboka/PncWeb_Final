import React, { useMemo, useState } from 'react';
import { usePnc } from '../../context/PncContext';
import type { InterInstitutionalExchange, SnicsInstitution } from '../../types/pnc';

export const SnicsExchangesTab: React.FC = () => {
  const {
    snicsExchanges,
    snicsInstitution,
    snicsAccessLevel,
    createInterInstitutionalExchange,
    updateExchangeStatus,
  } = usePnc();

  const [kind, setKind] = useState<InterInstitutionalExchange['kind']>('Demande officielle');
  const [toInst, setToInst] = useState<SnicsInstitution>('DGM');
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [confidentiality, setConfidentiality] =
    useState<InterInstitutionalExchange['confidentiality']>('Confidentiel');
  const [reliability, setReliability] =
    useState<InterInstitutionalExchange['reliabilityLevel']>('Officiel provisoire');
  const [provenance, setProvenance] = useState('');
  const [reuseConditions, setReuseConditions] = useState(
    'Consultation limitée au dossier visé — rediffusion interdite'
  );
  const [expiresAt, setExpiresAt] = useState('');
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [institutionFilter, setInstitutionFilter] = useState<string>('ALL');

  const filteredExchanges = useMemo(() => {
    return snicsExchanges.filter((ex) => {
      const okStatus = statusFilter === 'ALL' || ex.status === statusFilter;
      const okInst =
        institutionFilter === 'ALL' ||
        ex.fromInstitution === institutionFilter ||
        ex.toInstitution === institutionFilter;
      return okStatus && okInst;
    });
  }, [snicsExchanges, statusFilter, institutionFilter]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left: Créer une transmission */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!subject.trim() || !content.trim()) return;
          await createInterInstitutionalExchange({
            kind,
            fromInstitution: snicsInstitution,
            toInstitution: toInst,
            subject: subject.trim(),
            content: content.trim(),
            confidentiality,
            reliabilityLevel: reliability,
            provenance: provenance.trim() || `Direction ${snicsInstitution}`,
            reuseConditions: reuseConditions.trim(),
            expiresAt: expiresAt || '30 jours',
          });
          setSubject('');
          setContent('');
          setProvenance('');
        }}
        className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Passerelle sécurisée PNC – DGM – ANR – Justice
          </h3>
          <span className="font-label text-label-sm text-light-primary">
            Émetteur : {snicsInstitution}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as InterInstitutionalExchange['kind'])}
            className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            <option value="Demande officielle">Demande officielle de renseignements</option>
            <option value="Réponse institutionnelle">Réponse institutionnelle</option>
            <option value="Note partageable">Note partageable</option>
            <option value="Alerte administrative">Alerte administrative</option>
            <option value="Demande de complément">Demande de complément d&apos;information</option>
          </select>

          <select
            value={toInst}
            onChange={(e) => setToInst(e.target.value as SnicsInstitution)}
            className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            {(['PNC', 'DGM', 'ANR', 'Justice'] as SnicsInstitution[]).map((inst) => (
              <option key={inst} value={inst}>
                Destinataire : {inst}
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          required
          placeholder="Objet de la transmission *"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
        />

        <textarea
          rows={4}
          required
          placeholder="Contenu strictement nécessaire à la procédure (sans exposer les dossiers internes non autorisés)..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={confidentiality}
            onChange={(e) =>
              setConfidentiality(e.target.value as InterInstitutionalExchange['confidentiality'])
            }
            className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            <option value="Restreint">Niveau : Restreint</option>
            <option value="Confidentiel">Niveau : Confidentiel</option>
            <option value="Très Confidentiel">Très Confidentiel</option>
          </select>

          <select
            value={reliability}
            onChange={(e) =>
              setReliability(e.target.value as InterInstitutionalExchange['reliabilityLevel'])
            }
            className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          >
            <option value="Vérifié">Fiabilité : Vérifié</option>
            <option value="Officiel provisoire">Officiel provisoire</option>
            <option value="À confirmer">À confirmer</option>
          </select>

          <input
            type="date"
            title="Date d'expiration de consultation"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Origine / Provenance exacte"
            value={provenance}
            onChange={(e) => setProvenance(e.target.value)}
            className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          />
          <input
            type="text"
            placeholder="Conditions de réutilisation"
            value={reuseConditions}
            onChange={(e) => setReuseConditions(e.target.value)}
            className="min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
          />
        </div>

        <button
          type="submit"
          className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary"
        >
          Transmettre via la passerelle SNICS
        </button>
      </form>

      {/* Right: Journal des échanges */}
      <section className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-headline text-title-md text-light-on-surface">
            Journal des échanges interinstitutionnels ({filteredExchanges.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={institutionFilter}
              onChange={(e) => setInstitutionFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-label-sm"
            >
              <option value="ALL">Toutes institutions</option>
              <option value="PNC">PNC</option>
              <option value="DGM">DGM</option>
              <option value="ANR">ANR</option>
              <option value="Justice">Justice</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-label-sm"
            >
              <option value="ALL">Tous statuts</option>
              <option value="Validation requise">Validation requise</option>
              <option value="Transmis">Transmis</option>
              <option value="Répondu">Répondu</option>
            </select>
          </div>
        </div>

        {filteredExchanges.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant py-8 text-center">
            Aucun échange interinstitutionnel enregistré pour ces filtres.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredExchanges.map((ex) => (
              <div
                key={ex.id}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-label-sm text-light-primary">
                    {ex.reference} · {ex.fromInstitution} → {ex.toInstitution}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
                    {ex.confidentiality} · {ex.status}
                  </span>
                </div>
                <p className="font-headline text-title-sm text-light-on-surface">
                  [{ex.kind}] {ex.subject}
                </p>
                <p className="font-body text-body-sm text-light-on-surface">{ex.content}</p>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Origine : {ex.provenance} ({ex.reliabilityLevel}) · Expiration :{' '}
                  {ex.expiresAt || 'Non fixée'} · {ex.reuseConditions}
                </p>
                {ex.responseText && (
                  <div className="rounded-md bg-success-container/40 px-3 py-2 text-body-sm">
                    <strong>Réponse ({ex.toInstitution}) :</strong> {ex.responseText}
                  </div>
                )}
                {ex.status === 'Validation requise' && snicsAccessLevel >= 3 && (
                  <button
                    type="button"
                    onClick={() => void updateExchangeStatus(ex.id, 'Transmis')}
                    className="w-fit px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                  >
                    Approuver &amp; transmettre (Responsable)
                  </button>
                )}
                {ex.status === 'Transmis' && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Répondre avec provenance & fiabilité..."
                      value={replyMap[ex.id] ?? ''}
                      onChange={(e) =>
                        setReplyMap((prev) => ({ ...prev, [ex.id]: e.target.value }))
                      }
                      className="flex-1 min-h-9 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = (replyMap[ex.id] ?? '').trim();
                        if (!txt) return;
                        void updateExchangeStatus(ex.id, 'Répondu', txt);
                      }}
                      className="px-3 py-1 rounded-md bg-success text-white font-label text-label-sm"
                    >
                      Répondre
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
