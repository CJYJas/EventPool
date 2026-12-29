import React from 'react';
import { getClubFallbackLogoPath } from '../config/cloudinaryAssets';
import { useImageFallback } from '../hooks/useImageFallback';
import type { Club } from '../types/eventpool';

interface ClubLogoProps {
  club?: Club;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'white' | 'tint';
  className?: string;
  /** When false, disables the default seed/catalog fallback (e.g. inside logo removal previews). */
  allowDefaultFallback?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<ClubLogoProps['size']>, string> = {
  sm: 'w-10 h-10 rounded-xl text-xs',
  md: 'w-14 h-14 rounded-2xl text-base',
  lg: 'w-16 h-16 rounded-2xl text-sm',
};

export const ClubLogo: React.FC<ClubLogoProps> = ({
  club,
  size = 'md',
  tone = 'tint',
  className = '',
  allowDefaultFallback = true,
}) => {
  const isInactive = club?.status === 'Inactive';
  const sizeClass = SIZE_CLASSES[size];

  const primaryLogo = club?.logoCloudinaryUrl || club?.logoUrl;
  const fallbackLogo =
    club?.logoFallbackUrl ||
    (club?.logoCloudinaryUrl ? club.logoUrl : undefined) ||
    (allowDefaultFallback ? getClubFallbackLogoPath(club) : undefined);

  const { currentSrc, hasFailed, handleError } = useImageFallback(primaryLogo, {
    fallbackSrc: fallbackLogo,
  });

  if (currentSrc && !hasFailed) {
    return (
      <div
        className={`${sizeClass} overflow-hidden border border-[#E5E2D9] bg-white p-1 flex items-center justify-center shrink-0 ${className}`}
      >
        <img
          src={currentSrc}
          alt={`${club?.acronym || 'Club'} logo`}
          referrerPolicy="no-referrer"
          onError={handleError}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const fallbackColors =
    tone === 'white'
      ? 'bg-white border border-[#C9DBC4] text-[#2D4A35]'
      : isInactive
      ? 'bg-[#ECEAE4] text-[#6B6962]'
      : 'bg-[#DCE7D8] text-[#1F3626]';

  return (
    <div
      className={`${sizeClass} ${fallbackColors} flex items-center justify-center font-bold shrink-0 ${className}`}
    >
      {club?.acronym.slice(0, 4).toUpperCase() || 'UM'}
    </div>
  );
};
