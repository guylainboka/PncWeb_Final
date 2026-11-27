/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AgentOnboardingGate } from './components/AgentOnboardingGate';
import { LiveServiceChat } from './components/LiveServiceChat';
import { Sidebar } from './components/Sidebar';
import { SnicsAiCenterTab } from './components/snics/SnicsAiCenterTab';
import { PncProvider, usePnc } from './context/PncContext';
import { AlertDetailView } from './views/AlertDetailView';
import { AmendesStatistiquesView } from './views/AmendesStatistiquesView';
import { AnrPortalViews } from './views/anr/AnrPortalViews';
import { AuthMfaView } from './views/AuthMfaView';
import { CartographieView } from './views/CartographieView';
import { DashboardView } from './views/DashboardView';
import { DgmPortalViews } from './views/dgm/DgmPortalViews';
import { DiffusionAlertesView } from './views/DiffusionAlertesView';
import { GestionAgentsView } from './views/GestionAgentsView';
import { InterventionsView } from './views/InterventionsView';
import { MessagerieAvisView } from './views/MessagerieAvisView';
import { PatrouillesPostesView } from './views/PatrouillesPostesView';
import { PlaintesConvocationsView } from './views/PlaintesConvocationsView';
import { PncLiaisonView } from './views/pnc/PncLiaisonView';
import { ReferentielGeoView } from './views/ReferentielGeoView';
import { SecuriteParametresView } from './views/SecuriteParametresView';
import { SicsAccountsView, SicsLogsView, SicsMobileHubView } from './views/sics/SicsAdminViews';
import { SignalementsSosView } from './views/SignalementsSosView';
import { SnicsPortalView } from './views/SnicsPortalView';
import { VerificationsDisparusView } from './views/VerificationsDisparusView';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-light-surface-container-low p-6">
          <div className="max-w-lg w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-3">
            <h1 className="font-headline text-headline-md text-sos-red">
              Erreur d&apos;accès ou de synchronisation
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="w-fit px-4 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md"
            >
              Réessayer
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppShell: React.FC = () => {
  const { authReady, isAuthenticated, activeScreen, schemaNotice, portalMode, sicsAccount } = usePnc();

  if (!authReady) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-light-surface-container-low p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            className="material-symbols-outlined text-[36px] text-light-primary animate-spin"
            aria-hidden="true"
          >
            progress_activity
          </span>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Chargement...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthMfaView />;
  }

  if (sicsAccount && sicsAccount.profileCompleted === false) {
    return <AgentOnboardingGate />;
  }

  const portalHome = () => {
    if (portalMode === 'dgm') return <DgmPortalViews />;
    if (portalMode === 'anr') return <AnrPortalViews />;
    return <DashboardView />;
  };

  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return portalHome();
      case 'live-chat':
        return <LiveServiceChat />;
      case 'ai-assistant':
        return <SnicsAiCenterTab fullScreen />;
      case 'reports':
        return <SignalementsSosView />;
      case 'alert-detail':
        return <AlertDetailView />;
      case 'broadcast':
        return <DiffusionAlertesView />;
      case 'verifications':
        return <VerificationsDisparusView />;
      case 'patrols':
        return <PatrouillesPostesView />;
      case 'complaints':
        return <PlaintesConvocationsView />;
      case 'messaging':
        return <MessagerieAvisView />;
      case 'fines':
        return <AmendesStatistiquesView />;
      case 'map':
        return <CartographieView />;
      case 'referentiel':
        return <ReferentielGeoView />;
      case 'interventions':
        return <InterventionsView />;
      case 'agents':
        return <GestionAgentsView />;
      case 'settings':
        return <SecuriteParametresView />;
      case 'snics':
        return portalMode === 'super_admin' ? <SnicsPortalView /> : portalHome();
      case 'pnc-liaison':
        return portalMode === 'pnc' || portalMode === 'super_admin' ? (
          <PncLiaisonView />
        ) : (
          portalHome()
        );
      case 'dgm-dashboard':
      case 'dgm-requisitions':
      case 'dgm-verification':
      case 'dgm-anomalies':
      case 'dgm-audit':
        return portalMode === 'dgm' || portalMode === 'super_admin' ? (
          <DgmPortalViews />
        ) : (
          portalHome()
        );
      case 'anr-dashboard':
      case 'anr-declassify':
      case 'anr-preventive':
      case 'anr-crosscheck':
      case 'anr-liaison':
        return portalMode === 'anr' || portalMode === 'super_admin' ? (
          <AnrPortalViews />
        ) : (
          portalHome()
        );
      case 'sics-accounts':
        return portalMode === 'super_admin' ? <SicsAccountsView /> : portalHome();
      case 'sics-logs':
        return portalMode === 'super_admin' ? <SicsLogsView /> : portalHome();
      case 'sics-mobile-hub':
        return portalMode === 'super_admin' ? <SicsMobileHubView /> : portalHome();
      default:
        return portalHome();
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-light-surface-container-low">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        {schemaNotice && (
          <div
            role="alert"
            className="bg-warning-container text-on-warning-container px-6 py-3 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3"
          >
            <span className="font-body text-body-sm">{schemaNotice}</span>
          </div>
        )}
        {renderScreen()}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <PncProvider>
        <AppShell />
      </PncProvider>
    </AppErrorBoundary>
  );
}
