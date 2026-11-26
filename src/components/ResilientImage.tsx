import React, { useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackText?: string;
  fallbackIcon?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackText,
  fallbackIcon = 'person',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-light-primary-container text-light-on-primary-container font-headline font-semibold select-none ${className}`}
      >
        {fallbackText ? (
          <span className="text-xs tracking-wide">{fallbackText}</span>
        ) : (
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {fallbackIcon}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
