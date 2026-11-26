import type { SecuritySettings } from '../types/pnc';

export const STITCH_IMAGES = {
  pncCrest: '/assets/aistudio/Emblem_of_the_Congolese_National_Police__DR_Congo_.svg_e16f7249.png',
  pncCrestClassic: '/assets/aistudio/joomla_logo_black_25cd2282.png',
  avatarAgent: '/assets/aistudio/Emblem_of_the_Congolese_National_Police__DR_Congo_.svg_e16f7249.png',
};

export const LIFECYCLE_STEPS: string[] = [
  '1. Nouvelle',
  '2. Vérifiée',
  '3. Affectée',
  '4. Acceptée',
  '5. Départ vers le lieu',
  '6. Intervention en cours',
  '7. Rapport déposé',
  '8. Clôturée',
];

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  officialBroadcastSupervisors: true,
  mandatoryMfa: true,
  exportPdfCsv: true,
};
