import React, { useMemo, useState } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { usePnc } from '../context/PncContext';
import type { CitizenConversation } from '../types/pnc';
import { isSafeImageSrc, resizeImageFileToDataUrl } from '../utils/imageResize';

type ConvFilter = 'all' | 'ouverte' | 'en_cours' | 'resolue';

const QUICK_REPLIES = [
  'Bonjour, votre message a bien été pris en charge par notre centre.',
  'Une patrouille de proximité est en cours de vérification sur votre secteur.',
  'Pouvez-vous préciser votre avenue ou un point de repère proche ?',
  'En cas de danger immédiat, appelez le 112 ou activez le bouton SOS.',
];

export const MessagerieAvisView: React.FC = () => {
  const {
    conversations,
    reviews,
    createConversation,
    sendChatReply,
    updateConversationStatus,
    createCitizenReview,
    replyToCitizenReview,
  } = usePnc();

  const [selectedConvId, setSelectedConvId] = useState('');
  const [filterStatus, setFilterStatus] = useState<ConvFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Chat composer
  const [replyText, setReplyText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);

  // New conversation modal/drawer
  const [showNewConv, setShowNewConv] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCommune, setNewCommune] = useState('Gombe');
  const [newPhone, setNewPhone] = useState('');
  const [newTopic, setNewTopic] = useState('Assistance citoyenne');
  const [newMessage, setNewMessage] = useState('');

  // Reviews response & form
  const [showNewReview, setShowNewReview] = useState(false);
  const [revCitizen, setRevCitizen] = useState('');
  const [revCommune, setRevCommune] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [reviewReplyText, setReviewReplyText] = useState('');

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      const st = c.status ?? 'ouverte';
      if (filterStatus !== 'all' && st !== filterStatus) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.commune.toLowerCase().includes(q) ||
        (c.topic ?? '').toLowerCase().includes(q)
      );
    });
  }, [conversations, filterStatus, searchQuery]);

  const activeConv =
    filteredConversations.find((c) => c.id === selectedConvId) ??
    conversations.find((c) => c.id === selectedConvId) ??
    filteredConversations[0] ??
    conversations[0];

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 800, 0.8);
      setAttachmentUrl(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Impossible de joindre l'image.");
    }
    e.target.value = '';
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!replyText.trim() && !attachmentUrl) || !activeConv) return;
    await sendChatReply(
      activeConv.id,
      replyText.trim() || 'Pièce jointe envoyée',
      isSafeImageSrc(attachmentUrl) ? attachmentUrl : undefined,
      'operator'
    );
    setReplyText('');
    setAttachmentUrl('');
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newMessage.trim()) return;
    const id = await createConversation({
      name: newName.trim(),
      commune: newCommune.trim() || 'Kinshasa',
      phone: newPhone.trim(),
      topic: newTopic.trim() || 'Assistance citoyenne',
      initialMessage: newMessage.trim(),
      sender: 'citizen',
    });
    setSelectedConvId(id);
    setNewName('');
    setNewPhone('');
    setNewMessage('');
    setShowNewConv(false);
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revCitizen.trim() || !revComment.trim()) return;
    await createCitizenReview({
      citizen: revCitizen.trim(),
      commune: revCommune.trim(),
      rating: revRating,
      comment: revComment.trim(),
    });
    setRevCitizen('');
    setRevCommune('');
    setRevRating(5);
    setRevComment('');
    setShowNewReview(false);
  };

  const statusBadge = (status?: CitizenConversation['status']) => {
    if (status === 'resolue') return 'bg-success-container text-on-success-container';
    if (status === 'en_cours') return 'bg-info-container text-on-info-container';
    return 'bg-warning-container text-on-warning-container';
  };

  const statusLabel = (status?: CitizenConversation['status']) => {
    if (status === 'resolue') return 'Résolue';
    if (status === 'en_cours') return 'En cours';
    return 'Ouverte';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Messagerie Citoyenne &amp; Assistance
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Échangez directement avec les citoyens de l&apos;application mobile et répondez à leurs
            avis
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="px-3 py-1.5 rounded-full bg-light-surface-container-low text-light-on-surface font-label text-label-md tabular-nums">
            {avgRating ? `Satisfaction : ${avgRating} / 5` : 'Aucun avis enregistré'}
          </span>
          <button
            type="button"
            onClick={() => setShowNewConv((v) => !v)}
            className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_comment
            </span>
            <span>Nouvelle discussion</span>
          </button>
        </div>
      </header>

      <main className="p-6 flex flex-col gap-6">
        {showNewConv && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Ouvrir ou enregistrer une discussion citoyenne
              </h2>
              <button
                type="button"
                onClick={() => setShowNewConv(false)}
                className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
              >
                Fermer
              </button>
            </div>
            <form
              onSubmit={(e) => void handleCreateConversation(e)}
              className="grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nom du citoyen"
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                value={newCommune}
                onChange={(e) => setNewCommune(e.target.value)}
                placeholder="Commune / Quartier"
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Téléphone (+243...)"
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <input
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="Objet de la demande"
                className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <textarea
                rows={2}
                required
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Message du citoyen ou motif du contact..."
                className="md:col-span-3 p-3 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm resize-none"
              />
              <button
                type="submit"
                className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors"
              >
                Démarrer l&apos;échange
              </button>
            </form>
          </section>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Conversations Inbox */}
          <section className="xl:col-span-3 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
            <div className="p-3.5 border-b border-light-outline-variant flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-sm text-light-on-surface">
                  Discussions ({filteredConversations.length})
                </h2>
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un citoyen..."
                className="w-full min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              />
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Toutes' },
                    { key: 'ouverte', label: 'Ouvertes' },
                    { key: 'en_cours', label: 'En cours' },
                    { key: 'resolue', label: 'Résolues' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterStatus(tab.key)}
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm transition-colors ${
                      filterStatus === tab.key
                        ? 'bg-light-primary-container text-light-on-primary-container'
                        : 'bg-light-surface-container-low text-light-on-surface-variant'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-light-outline-variant max-h-[520px] overflow-y-auto">
              {filteredConversations.length === 0 ? (
                <p className="p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                  Aucune discussion dans cette catégorie.
                </p>
              ) : (
                filteredConversations.map((conv) => {
                  const lastMsg = conv.messages[conv.messages.length - 1];
                  const isSelected = activeConv?.id === conv.id;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedConvId(conv.id)}
                      className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1 ${
                        isSelected
                          ? 'bg-info-container/40 border-l-4 border-light-primary'
                          : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-headline text-title-sm text-light-on-surface truncate">
                          {conv.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-[10px] shrink-0 ${statusBadge(
                            conv.status
                          )}`}
                        >
                          {statusLabel(conv.status)}
                        </span>
                      </div>
                      <p className="font-label text-label-sm text-light-primary truncate">
                        {conv.commune} · {conv.topic || 'Assistance'}
                      </p>
                      {lastMsg && (
                        <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                          {lastMsg.text}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Center: Live Chat Window */}
          <section className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md flex flex-col overflow-hidden">
            {!activeConv ? (
              <div className="p-10 text-center flex flex-col items-center gap-3">
                <span
                  className="material-symbols-outlined text-[40px] text-light-on-surface-variant"
                  aria-hidden="true"
                >
                  forum
                </span>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Espace d&apos;assistance en direct
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
                  Sélectionnez une conversation ou ouvrez une nouvelle discussion pour répondre aux
                  demandes des citoyens de l&apos;application mobile.
                </p>
              </div>
            ) : (
              <>
                <div className="px-5 py-3.5 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ResilientImage
                      src={activeConv.avatarUrl}
                      alt={activeConv.name}
                      fallbackText={activeConv.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-headline text-title-sm text-light-on-surface truncate">
                        {activeConv.name}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {activeConv.commune}
                        {activeConv.phone ? ` · ${activeConv.phone}` : ''} —{' '}
                        {activeConv.topic || 'Assistance citoyenne'}
                      </p>
                    </div>
                  </div>
                  <select
                    aria-label="Statut de la discussion"
                    value={activeConv.status ?? 'ouverte'}
                    onChange={(e) =>
                      void updateConversationStatus(
                        activeConv.id,
                        e.target.value as NonNullable<CitizenConversation['status']>
                      )
                    }
                    className={`px-2.5 py-1 rounded-md border border-light-outline-variant font-label text-label-sm ${statusBadge(
                      activeConv.status
                    )}`}
                  >
                    <option value="ouverte">Ouverte</option>
                    <option value="en_cours">En cours</option>
                    <option value="resolue">Résolue</option>
                  </select>
                </div>

                {/* Messages */}
                <div className="p-4 flex flex-col gap-3 min-h-[340px] max-h-[420px] overflow-y-auto bg-light-surface-container-low">
                  {activeConv.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`max-w-[85%] rounded-lg px-4 py-2.5 flex flex-col gap-1.5 ${
                        msg.sender === 'operator'
                          ? 'self-end bg-light-primary-container text-light-on-primary-container'
                          : 'self-start bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {msg.senderName && (
                        <span
                          className={`font-label text-[11px] ${
                            msg.sender === 'operator'
                              ? 'text-light-inverse-primary'
                              : 'text-light-primary'
                          }`}
                        >
                          {msg.senderName}
                        </span>
                      )}
                      {isSafeImageSrc(msg.attachmentUrl) && (
                        <img
                          src={msg.attachmentUrl}
                          alt="Pièce jointe"
                          className="max-w-[220px] rounded-md border border-light-outline-variant object-cover"
                        />
                      )}
                      <p className="font-body text-body-sm whitespace-pre-wrap">{msg.text}</p>
                      <span
                        className={`font-label text-[10px] tabular-nums self-end ${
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

                {/* Quick Replies */}
                <div className="px-4 py-2 border-t border-light-outline-variant bg-light-surface-container-lowest flex items-center gap-2 overflow-x-auto">
                  <span className="font-label text-[11px] text-light-on-surface-variant shrink-0">
                    Réponses rapides :
                  </span>
                  {QUICK_REPLIES.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => setReplyText(qr)}
                      className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface-container-low font-body text-[11px] text-light-on-surface hover:bg-light-surface-container shrink-0"
                    >
                      {qr.slice(0, 38)}...
                    </button>
                  ))}
                </div>

                {photoError && (
                  <p className="px-4 py-1 text-body-sm text-sos-red bg-light-surface-container-lowest">
                    {photoError}
                  </p>
                )}

                {isSafeImageSrc(attachmentUrl) && (
                  <div className="px-4 py-2 border-t border-light-outline-variant bg-light-surface-container-lowest flex items-center gap-3">
                    <img
                      src={attachmentUrl}
                      alt="Aperçu pièce jointe"
                      className="w-14 h-12 rounded object-cover border border-light-outline-variant"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant flex-1">
                      Photo prête à être envoyée
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachmentUrl('')}
                      className="font-label text-label-sm text-sos-red"
                    >
                      Retirer
                    </button>
                  </div>
                )}

                {/* Reply Input */}
                <form
                  onSubmit={(e) => void handleReplySubmit(e)}
                  className="p-4 border-t border-light-outline-variant bg-light-surface-container-lowest flex items-center gap-2"
                >
                  <label
                    title="Joindre une photo"
                    className="min-h-10 px-3 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      attach_file
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePhotoUpload(e)}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Répondre au citoyen..."
                    className="flex-1 min-h-10 px-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                  <button
                    type="submit"
                    className="min-h-10 px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-md hover:bg-light-primary transition-colors flex items-center gap-1.5 shrink-0"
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
          <section className="xl:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-light-on-surface">
                Avis citoyens ({reviews.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowNewReview((v) => !v)}
                className="font-label text-label-sm text-light-primary hover:underline"
              >
                {showNewReview ? 'Annuler' : '+ Enregistrer un avis'}
              </button>
            </div>

            {showNewReview && (
              <form
                onSubmit={(e) => void handleCreateReview(e)}
                className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-3.5 flex flex-col gap-2.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={revCitizen}
                    onChange={(e) => setRevCitizen(e.target.value)}
                    placeholder="Nom du citoyen"
                    className="min-h-9 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                  />
                  <select
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="min-h-9 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                  >
                    <option value={5}>5 / 5 — Excellent</option>
                    <option value={4}>4 / 5 — Satisfaisant</option>
                    <option value={3}>3 / 5 — Moyen</option>
                    <option value={2}>2 / 5 — Insuffisant</option>
                    <option value={1}>1 / 5 — Mécontent</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={revCommune}
                  onChange={(e) => setRevCommune(e.target.value)}
                  placeholder="Commune (optionnel)"
                  className="min-h-9 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                />
                <textarea
                  rows={2}
                  required
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Commentaire ou suggestion..."
                  className="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-body-sm resize-none"
                />
                <button
                  type="submit"
                  className="min-h-9 px-3 py-1.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                >
                  Enregistrer l&apos;avis
                </button>
              </form>
            )}

            {reviews.length === 0 ? (
              <p className="py-8 text-center font-body text-body-sm text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
                Aucun avis citoyen enregistré pour le moment.
              </p>
            ) : (
              <div className="flex flex-col gap-3 max-h-[460px] overflow-y-auto">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="border border-light-outline-variant rounded-md p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-headline text-title-sm text-light-on-surface block">
                          {rev.citizen}
                        </span>
                        {rev.commune && (
                          <span className="font-body text-[11px] text-light-on-surface-variant">
                            {rev.commune}
                          </span>
                        )}
                      </div>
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
                    {rev.response ? (
                      <div className="rounded bg-light-surface-container-low p-2.5 text-[12px] font-body text-light-on-surface">
                        <strong className="font-headline text-light-primary block">
                          Réponse du centre :
                        </strong>
                        {rev.response}
                      </div>
                    ) : replyingReviewId === rev.id ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={reviewReplyText}
                          onChange={(e) => setReviewReplyText(e.target.value)}
                          placeholder="Votre réponse officielle..."
                          className="flex-1 min-h-8 px-2.5 py-1 rounded border border-light-outline-variant text-body-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!reviewReplyText.trim()) return;
                            void replyToCitizenReview(rev.id, reviewReplyText.trim());
                            setReplyingReviewId(null);
                            setReviewReplyText('');
                          }}
                          className="px-2.5 py-1 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                        >
                          Publier
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingReviewId(rev.id);
                          setReviewReplyText('');
                        }}
                        className="self-start font-label text-label-sm text-light-primary hover:underline"
                      >
                        Répondre au citoyen
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
