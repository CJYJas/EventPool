import React from 'react';
import { Package } from 'lucide-react';
import { useImageFallback } from '../hooks/useImageFallback';

interface ResourceImageProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}

export const ResourceImage: React.FC<ResourceImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className = '',
}) => {
  const { currentSrc, hasFailed, handleError } = useImageFallback(src, {
    fallbackSrc,
  });

  if (!currentSrc || hasFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#DCE7D8] to-[#EFECE2] text-[#2D4A35] p-4 text-center ${className}`}
      >
        <Package className="w-7 h-7 opacity-70 mb-1.5" />
        <span className="text-xs font-medium line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleError}
      className={className}
    />
  );
};
