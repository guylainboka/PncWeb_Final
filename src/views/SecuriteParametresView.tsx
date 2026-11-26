import React, { useState } from 'react';
import { usePnc } from '../context/PncContext';

export const SecuriteParametresView: React.FC = () => {
  const {
    auditLogs,
    securitySettings,
    toggleSecuritySetting,
    currentUser,
    activeClearance,
    mobileWebhookEvents,
    commandGatewayStatus,
    refreshCommandGateway,
    ingestMobileEventToDb,
  } = usePnc();

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [ingestingId, setIngestingId] = useState<string | null>(null);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const webhookUrl = originUrl ? `${originUrl}/api/command/webhook` : '/api/command/webhook';

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleIngest = async (eventId: string) => {
    setIngestingId(eventId);
    try {
      await ingestMobileEventToDb(eventId);
    } finally {
      setIngestingId(null);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Sécurité, Audit &amp; Paramètres
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Journal d&apos;audit Supabase, session authentifiée, permissions RBAC et passerelle mobile
          </p>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Audit Log */}
          <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Journal d&apos;activité &amp; Audit ({auditLogs.length})
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
                Supabase PostgreSQL
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Horodatage
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Opérateur
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        Aucune écriture d&apos;audit enregistrée pour le moment.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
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

          {/* Permissions & Active Session */}
          <section className="lg:col-span-5 flex flex-col gap-5">
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Paramètres de sécurité
              </h2>
              <div className="flex flex-col gap-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface">
                    Diffusion d&apos;alertes officielles (Superviseurs)
                  </span>
                  <input
                    type="checkbox"
                    checked={securitySettings.officialBroadcastSupervisors}
                    onChange={() => toggleSecuritySetting('officialBroadcastSupervisors')}
                    className="rounded border-light-outline-variant text-light-primary-container focus:ring-light-primary"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface">
                    Vérification e-mail Google obligatoire
                  </span>
                  <input
                    type="checkbox"
                    checked={securitySettings.mandatoryMfa}
                    onChange={() => toggleSecuritySetting('mandatoryMfa')}
                    className="rounded border-light-outline-variant text-light-primary-container focus:ring-light-primary"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface">
                    Exportation des rapports PDF/CSV
                  </span>
                  <input
                    type="checkbox"
                    checked={securitySettings.exportPdfCsv}
                    onChange={() => toggleSecuritySetting('exportPdfCsv')}
                    className="rounded border-light-outline-variant text-light-primary-container focus:ring-light-primary"
                  />
                </label>
              </div>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Session Supabase active
              </h2>
              <div className="border border-light-outline-variant rounded-md p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-headline text-title-sm text-light-on-surface truncate">
                    {currentUser?.displayName || currentUser?.email || 'Opérateur authentifié'}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {currentUser?.email} · {activeClearance.label}
                  </p>
                  <p className="font-mono text-label-sm text-light-on-surface-variant truncate">
                    UID : {currentUser?.uid}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">
                  Connectée
                </span>
              </div>
            </article>

            {/* Mobile Gateway Connection Info */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Passerelle Application Mobile
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshCommandGateway()}
                  className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
                >
                  Actualiser
                </button>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Utilisez ces adresses dans les variables d&apos;environnement de l&apos;application
                mobile et définissez la même clé secrète{' '}
                <code className="font-mono text-label-sm">PNC_COMMAND_API_KEY</code> des deux côtés.
              </p>

              <div className="flex flex-col gap-3">
                <div className="border border-light-outline-variant rounded-md p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      PNC_COMMAND_WEBHOOK_URL
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('webhook', webhookUrl)}
                      className="font-label text-label-sm text-light-primary hover:underline"
                    >
                      {copiedField === 'webhook' ? 'Copié' : 'Copier'}
                    </button>
                  </div>
                  <p className="font-mono text-body-sm text-light-on-surface break-all">
                    {webhookUrl}
                  </p>
                </div>

                <div className="border border-light-outline-variant rounded-md p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      PNC_COMMAND_ORIGIN
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('origin', originUrl)}
                      className="font-label text-label-sm text-light-primary hover:underline"
                    >
                      {copiedField === 'origin' ? 'Copié' : 'Copier'}
                    </button>
                  </div>
                  <p className="font-mono text-body-sm text-light-on-surface break-all">
                    {originUrl}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="border border-light-outline-variant rounded-md p-2.5 flex flex-col gap-1">
                    <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                      PNC_COMMAND_API_KEY
                    </span>
                    <span
                      className={`font-label text-label-sm ${
                        commandGatewayStatus?.apiKeyConfigured
                          ? 'text-success-green'
                          : 'text-warning-amber'
                      }`}
                    >
                      {commandGatewayStatus?.apiKeyConfigured ? 'Configurée' : 'À définir'}
                    </span>
                  </div>
                  <div className="border border-light-outline-variant rounded-md p-2.5 flex flex-col gap-1">
                    <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                      PNC_COMMAND_ORIGIN
                    </span>
                    <span
                      className={`font-label text-label-sm ${
                        commandGatewayStatus?.originConfigured
                          ? 'text-success-green'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {commandGatewayStatus?.originConfigured ? 'Restreinte' : 'Auto (Hôte)'}
                    </span>
                  </div>
                  <div className="border border-light-outline-variant rounded-md p-2.5 flex flex-col gap-1">
                    <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                      SESSION_SECRET
                    </span>
                    <span
                      className={`font-label text-label-sm ${
                        commandGatewayStatus?.sessionSecretConfigured
                          ? 'text-success-green'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {commandGatewayStatus?.sessionSecretConfigured ? 'Configuré' : 'Éphémère'}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </section>
        </div>

        {/* Incoming Mobile Webhook Events */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-4 py-3.5 border-b border-light-outline-variant flex items-center justify-between gap-4">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface">
                Flux Webhook Mobile entrant ({mobileWebhookEvents.length})
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Alertes SOS et signalements reçus sur <code className="font-mono">/api/command/webhook</code>
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
              En attente : {mobileWebhookEvents.filter((e) => !e.acknowledged).length}
            </span>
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
                    Localisation (RDC)
                  </th>
                  <th className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                    Citoyen / Source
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
                      Aucun événement mobile reçu sur la passerelle pour cette session.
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
                        {ev.commune} ({ev.provinceCode}) — {ev.gps}
                      </td>
                      <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                        {ev.reporter}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {ev.acknowledged ? (
                          <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                            Synchronisé Supabase
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={ingestingId === ev.id}
                            onClick={() => void handleIngest(ev.id)}
                            className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm hover:bg-light-primary disabled:opacity-60"
                          >
                            {ingestingId === ev.id
                              ? 'Enregistrement...'
                              : 'Enregistrer dans Supabase'}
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
      </main>
    </div>
  );
};

