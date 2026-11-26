import React, { useState } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { usePnc } from '../context/PncContext';

export const MessagerieAvisView: React.FC = () => {
  const { conversations, reviews, sendChatReply } = usePnc();
  const [selectedConvId, setSelectedConvId] = useState('');
  const [replyText, setReplyText] = useState('');

  const activeConv =
    conversations.find((c) => c.id === selectedConvId) ?? conversations[0];

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !activeConv) return;
    sendChatReply(activeConv.id, replyText.trim());
    setReplyText('');
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Messagerie Citoyenne &amp; Avis
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Canal d&apos;assistance citoyenne et retours d&apos;expérience en temps réel
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1.5 rounded-full bg-light-surface-container-low text-light-on-surface font-label text-label-md tabular-nums">
            {avgRating ? `Note moyenne : ${avgRating} / 5` : 'Aucun avis enregistré'}
          </span>
        </div>
      </header>

      <main className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Chat Console */}
        <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md flex flex-col overflow-hidden">
          {!activeConv ? (
            <div className="p-8 text-center flex flex-col items-center gap-2">
              <span
                className="material-symbols-outlined text-[32px] text-light-on-surface-variant"
                aria-hidden="true"
              >
                forum
              </span>
              <h2 className="font-headline text-title-md text-light-on-surface">
                Aucune conversation citoyenne active
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
                Les échanges en direct apparaîtront dès qu&apos;un citoyen ouvrira un ticket
                d&apos;assistance depuis l&apos;application mobile connectée au backend.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-light-outline-variant flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ResilientImage
                    src={activeConv.avatarUrl}
                    alt={activeConv.name}
                    fallbackText={activeConv.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)}
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                  <div>
                    <h2 className="font-headline text-title-sm text-light-on-surface">
                      {activeConv.name}
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {activeConv.commune} — {activeConv.online ? 'En ligne' : 'Hors ligne'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {conversations.length > 1 && (
                    <select
                      aria-label="Sélectionner une conversation"
                      value={activeConv.id}
                      onChange={(e) => setSelectedConvId(e.target.value)}
                      className="rounded-md border border-light-outline-variant text-label-sm py-1 px-2 bg-light-surface-container-low text-light-on-surface"
                    >
                      {conversations.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm whitespace-nowrap">
                    Chat actif
                  </span>
                </div>
              </div>

              <div className="p-5 flex flex-col gap-3 min-h-[340px] max-h-[420px] overflow-y-auto bg-light-surface-container-low">
                {activeConv.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`max-w-md rounded-md px-4 py-2.5 ${
                      msg.sender === 'operator'
                        ? 'self-end bg-light-primary-container text-light-on-primary-container'
                        : 'self-start bg-light-surface-container-lowest border border-light-outline-variant'
                    }`}
                  >
                    <p
                      className={`font-body text-body-sm ${
                        msg.sender === 'operator' ? '' : 'text-light-on-surface'
                      }`}
                    >
                      {msg.text}
                    </p>
                    <span
                      className={`font-label text-label-sm tabular-nums ${
                        msg.sender === 'operator'
                          ? 'text-light-inverse-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {msg.time}
                    </span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleReplySubmit}
                className="p-4 border-t border-light-outline-variant bg-light-surface-container-lowest flex items-center gap-3"
              >
                <input
                  type="text"
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Répondre au citoyen..."
                  className="flex-1 min-h-10 px-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="submit"
                  className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2 shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    send
                  </span>
                  <span>Envoyer</span>
                </button>
              </form>
            </>
          )}
        </section>

        {/* Right: Citizen Feedback & Ratings */}
        <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Avis citoyens récents
            </h2>
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
              {reviews.length} avis
            </span>
          </div>

          {reviews.length === 0 ? (
            <p className="py-6 text-center font-body text-body-sm text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
              Aucun avis citoyen enregistré pour le moment.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="border border-light-outline-variant rounded-md p-4 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-title-sm text-light-on-surface">
                      {rev.citizen}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                        rev.rating >= 4
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {rev.rating} / 5
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {rev.comment}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
