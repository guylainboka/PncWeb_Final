import React from 'react';
import { isSafeImageSrc } from '../utils/imageResize';

export type PreviewSize = 'compact' | 'standard' | 'large';

interface MobilePreviewPhoneProps {
  title?: string;
  size: PreviewSize;
  onSizeChange?: (size: PreviewSize) => void;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<PreviewSize, string> = {
  compact: 'w-[270px]',
  standard: 'w-[320px]',
  large: 'w-[370px]',
};

export const MobilePreviewPhone: React.FC<MobilePreviewPhoneProps> = ({
  title = 'Aperçu sur téléphone citoyen',
  size,
  onSizeChange,
  children,
}) => {
  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4 items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
            smartphone
          </span>
          <span className="font-headline text-title-sm text-light-on-surface">{title}</span>
        </div>

        {onSizeChange && (
          <div
            className="inline-flex rounded-md border border-light-outline-variant bg-light-surface-container-low p-0.5"
            role="group"
            aria-label="Taille de l'aperçu mobile"
          >
            {(
              [
                { key: 'compact', label: 'Petit' },
                { key: 'standard', label: 'Normal' },
                { key: 'large', label: 'Grand' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onSizeChange(opt.key)}
                className={`px-2.5 py-1 rounded font-label text-label-sm transition-colors ${
                  size === opt.key
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Smartphone Frame */}
      <div
        className={`${SIZE_CLASSES[size]} max-w-full rounded-[28px] border-[6px] border-brand-navy bg-light-surface-container-low shadow-md overflow-hidden transition-all`}
      >
        {/* Status Bar */}
        <div className="bg-brand-navy text-on-brand-navy px-4 py-2 flex items-center justify-between text-[11px] font-mono">
          <span>09:41</span>
          <div className="w-16 h-3 rounded-full bg-light-primary/30" />
          <div className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              signal_cellular_alt
            </span>
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              battery_full
            </span>
          </div>
        </div>

        {/* App Top Header */}
        <div className="bg-brand-navy text-on-brand-navy px-4 pb-3 pt-1 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              shield
            </span>
            <span className="font-headline text-label-md">PNC Alerte Citoyen</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sos-red text-on-sos-red font-label text-[10px]">
            SOS 112
          </span>
        </div>

        {/* Dynamic Screen Content */}
        <div className="p-3.5 min-h-[380px] max-h-[500px] overflow-y-auto flex flex-col gap-3">
          {children}
        </div>

        {/* Bottom Mobile Nav Indicator */}
        <div className="bg-light-surface-container-lowest border-t border-light-outline-variant px-5 py-2 flex items-center justify-around text-light-on-surface-variant">
          <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
            home
          </span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            campaign
          </span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            forum
          </span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            person
          </span>
        </div>
      </div>
    </div>
  );
};

export const PreviewImage: React.FC<{
  src?: string;
  alt: string;
  aspectClass?: string;
  fallbackIcon?: string;
}> = ({ src, alt, aspectClass = 'aspect-[16/9]', fallbackIcon = 'image' }) => {
  if (!isSafeImageSrc(src)) {
    return (
      <div
        className={`w-full ${aspectClass} rounded-md bg-light-surface-container border border-dashed border-light-outline-variant flex flex-col items-center justify-center gap-1 text-light-on-surface-variant`}
      >
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          {fallbackIcon}
        </span>
        <span className="font-label text-[11px]">Aucune photo jointe</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={`w-full ${aspectClass} rounded-md object-cover border border-light-outline-variant`}
    />
  );
};
