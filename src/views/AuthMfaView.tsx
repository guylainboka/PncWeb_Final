import React, { useState } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { usePnc } from '../context/PncContext';
import { STITCH_IMAGES } from '../data/initialData';

export const AuthMfaView: React.FC = () => {
  const {
    signInWithPassword,
    signUpWithEmail,
    signInWithGoogle,
    authError,
    supabaseConfigured,
  } = usePnc();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    setInfoMessage(null);
    try {
      if (mode === 'login') {
        await signInWithPassword(email, password);
      } else {
        const res = await signUpWithEmail(email, password, fullName);
        if (res.needsConfirmation) {
          setInfoMessage(
            'Compte créé. Vérifiez votre boîte e-mail pour confirmer votre adresse puis connectez-vous.'
          );
          setMode('login');
        }
      }
    } catch {
      // authError is handled in PncContext
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setInfoMessage(null);
    try {
      await signInWithGoogle();
    } catch {
      // authError is handled in PncContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-light-surface-container-low">
      {/* Left Institutional Panel */}
      <aside className="lg:col-span-5 bg-brand-navy text-on-brand-navy p-8 lg:p-12 flex flex-col justify-between gap-8">
        <div className="flex items-center gap-4">
          <ResilientImage
            src={STITCH_IMAGES.pncCrest}
            alt="Emblème officiel de la Police Nationale Congolaise"
            fallbackIcon="shield"
            className="h-14 w-auto object-contain shrink-0"
          />
          <div>
            <span className="font-headline text-headline-md text-on-brand-navy block">
              PNC ALERTE WEB
            </span>
            <span className="font-label text-label-md text-light-inverse-primary">
              Plateforme Opérationnelle &amp; Supervision
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-6 max-w-md">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-light-primary text-on-brand-navy font-label text-label-sm w-fit">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              shield_lock
            </span>
            <span>Authentification Supabase — PostgreSQL &amp; RLS</span>
          </span>
          <h1 className="font-display text-display-lg text-on-brand-navy text-balance">
            Centre de Contrôle et de Commandement — RDC
          </h1>
          <p className="font-body text-body-lg text-light-inverse-primary text-pretty">
            Supervision des alertes SOS, validation du référentiel géographique des 26 provinces et
            coordination des unités d&apos;intervention de la Police Nationale Congolaise.
          </p>
        </div>

        <div className="border-t border-light-primary pt-6 flex items-center justify-between text-light-inverse-primary gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ResilientImage
              src={STITCH_IMAGES.pncCrestClassic}
              alt="Insigne Police R.D.C. — Loi Unité Patrie"
              fallbackIcon="local_police"
              className="h-10 w-auto object-contain shrink-0"
            />
            <span className="font-body text-body-sm">
              Police Nationale Congolaise — République Démocratique du Congo
            </span>
          </div>
          <span className="font-mono text-mono-md tabular-nums shrink-0">Supabase Auth</span>
        </div>
      </aside>

      {/* Right Auth Workspace */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-8 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm text-light-primary uppercase tracking-wider">
              Accès sécurisé Supabase
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              {mode === 'login' ? 'Connexion opérateur' : 'Créer un compte opérateur'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Authentifiez-vous sur votre projet Supabase pour synchroniser les opérations, le
              référentiel PostGIS et la passerelle mobile en temps réel.
            </p>
          </div>

          {!supabaseConfigured && (
            <div
              role="alert"
              className="p-3.5 rounded-md bg-warning-container text-on-warning-container font-body text-body-sm flex flex-col gap-1.5"
            >
              <strong className="font-headline text-title-sm">Configuration Supabase requise</strong>
              <span>
                Ajoutez <code className="font-mono">VITE_SUPABASE_URL</code> et{' '}
                <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> dans Paramètres → Secrets,
                puis exécutez le script SQL dans Supabase.
              </span>
              <a
                href="/api/schema/supabase"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-label text-label-sm w-fit"
              >
                Voir le script SQL (db/supabase_web_command.sql)
              </a>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-md bg-sos-container text-on-sos-container font-body text-body-sm"
            >
              {authError}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="p-3.5 rounded-md bg-success-container text-on-success-container font-body text-body-sm"
            >
              {infoMessage}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3.5">
            {mode === 'signup' && (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Nom complet &amp; grade
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Commissaire Munie"
                  className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md"
                />
              </label>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Adresse e-mail</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operateur@pnc.cd"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface">Mot de passe</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-body-md"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || !supabaseConfigured}
              className="w-full min-h-11 px-6 py-2.5 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-label-lg hover:bg-light-primary transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Connexion en cours...'
                  : mode === 'login'
                  ? 'Se connecter'
                  : 'Créer le compte opérateur'}
              </span>
            </button>
          </form>

          <div className="flex items-center justify-between text-body-sm">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setInfoMessage(null);
              }}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              {mode === 'login' ? 'Créer un compte opérateur' : 'Déjà inscrit ? Se connecter'}
            </button>

            <button
              type="button"
              disabled={submitting || !supabaseConfigured}
              onClick={() => void handleGoogleSignIn()}
              className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface disabled:opacity-50"
            >
              OAuth Google (Supabase)
            </button>
          </div>

          <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-2 text-body-sm text-light-on-surface-variant">
            <p className="flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
                lock
              </span>
              <span>
                Toutes les requêtes sont protégées par Row Level Security (RLS) sur Supabase
                PostgreSQL avec votre identifiant utilisateur (<code className="font-mono">auth.uid()</code>).
              </span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
