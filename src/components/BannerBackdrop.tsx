import React from 'react';
import { isImageBanner, validateBannerValue } from '../domain/avatar';

interface BannerBackdropProps {
  banner?: string;
  alt?: string;
  className?: string;
  fallbackClassName?: string;
}

export const BannerBackdrop: React.FC<BannerBackdropProps> = ({
  banner,
  alt = 'Custom banner',
  className = '',
  fallbackClassName = 'bg-gradient-to-br from-[#1B2236] via-[#171B26] to-[#12151B]',
}) => {
  const valid = validateBannerValue(banner);

  if (!valid) {
    return <div className={`${fallbackClassName} ${className}`} aria-hidden="true" />;
  }

  if (isImageBanner(valid)) {
    return (
      <img
        src={valid}
        alt={alt}
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={className}
      style={{ background: valid }}
      aria-hidden="true"
    />
  );
};
