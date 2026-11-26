import React, { useState } from 'react';
import { usePnc } from '../context/PncContext';
import type { OfficialAlert } from '../types/pnc';

export const DiffusionAlertesView: React.FC = () => {
  const { officialAlerts, publishOfficialAlert, removeOfficialAlert } = usePnc();
  const [category, setCategory] = useState<OfficialAlert['category']>('Sécurité');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    publishOfficialAlert(category, title.trim(), message.trim());
    setTitle('');
    setMessage('');
  };

  const badgeStyle = (cat: OfficialAlert['category']) => {
    if (cat === 'Sécurité') return 'bg-sos-container text-on-sos-container';
    if (cat === 'Avis') return 'bg-warning-container text-on-warning-container';
    return 'bg-info-container text-on-info-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Diffusion d&apos;alertes officielles
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Publiez des alertes push et avis de recherche vers l&apos;application mobile citoyenne
          </p>
        </div>
      </header>

      <main className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Publish New Alert Form */}
        <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <h2 className="font-headline text-title-md text-light-on-surface">
            Nouvelle alerte officielle
          </h2>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Catégorie</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OfficialAlert['category'])}
                className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              >
                <option value="Sécurité">Sécurité</option>
                <option value="Avis">Avis de recherche</option>
                <option value="Info">Info</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Titre de l&apos;alerte
              </span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Alerte Kuluna — Bandalungwa"
                className="w-full min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Message diffusé aux citoyens
              </span>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Précisez la zone, les consignes de sécurité ou le signalement..."
                className="w-full p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary resize-none"
              />
            </label>

            <button
              type="submit"
              className="w-full min-h-12 px-6 py-3 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-lg hover:bg-light-primary transition-colors flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                send
              </span>
              <span>Publier sur l&apos;application</span>
            </button>
          </form>
        </section>

        {/* Right: Active Official Alerts Feed */}
        <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Alertes publiées en ligne
            </h2>
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
              {officialAlerts.length} active{officialAlerts.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {officialAlerts.length === 0 ? (
              <p className="py-8 text-center font-body text-body-md text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
                Aucune alerte officielle publiée pour le moment.
              </p>
            ) : (
              officialAlerts.map((item) => (
                <article
                  key={item.id}
                  className="border border-light-outline-variant rounded-md p-4 flex items-start justify-between gap-4"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${badgeStyle(
                          item.category
                        )}`}
                      >
                        {item.category}
                      </span>
                      <h3 className="font-headline text-title-sm text-light-on-surface">
                        {item.title}
                      </h3>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {item.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeOfficialAlert(item.id)}
                    className="px-3 py-1.5 rounded-md border border-light-outline-variant text-label-sm font-label text-light-on-surface-variant hover:bg-light-surface-container-low shrink-0"
                  >
                    Retirer
                  </button>
                </article>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
