import { useCallback, useMemo, useState } from 'react';
import {
  getImageFallbackSources,
  type ImageFallbackOptions,
} from '../config/cloudinaryAssets';

export interface UseImageFallbackResult {
  /** Active image URL to render, or `undefined` when no valid source remains. */
  currentSrc: string | undefined;
  /** True once all available sources (at most primary + 1 fallback) have failed or none exist. */
  hasFailed: boolean;
  /** Ordered candidate list resolved for this image (0, 1, or 2 entries). */
  sources: string[];
  /** Attach directly to `<img onError={handleError} />` to try the alternate source once. */
  handleError: () => void;
}

/**
 * Resolves an image's cloud/local candidate URLs (via `cloudinary-map.json`) and
 * manages a single automatic retry to the alternate source before falling back to a placeholder.
 */
export function useImageFallback(
  src: string | null | undefined,
  options: ImageFallbackOptions = {}
): UseImageFallbackResult {
  const { fallbackSrc, preferCloudinary, isProd } = options;

  const sources = useMemo(
    () =>
      getImageFallbackSources(src, {
        fallbackSrc,
        preferCloudinary,
        isProd,
      }),
    [src, fallbackSrc, preferCloudinary, isProd]
  );

  const sourcesKey = sources.join('\0');

  const [failureState, setFailureState] = useState<{
    key: string;
    index: number;
  }>({
    key: sourcesKey,
    index: 0,
  });

  const attemptIndex = failureState.key === sourcesKey ? failureState.index : 0;
  const currentSrc = sources[attemptIndex];
  const hasFailed = !currentSrc;

  const handleError = useCallback(() => {
    setFailureState((prev) => {
      const currentIndex = prev.key === sourcesKey ? prev.index : 0;
      const nextIndex = Math.min(currentIndex + 1, sources.length);
      return { key: sourcesKey, index: nextIndex };
    });
  }, [sourcesKey, sources.length]);

  return {
    currentSrc,
    hasFailed,
    sources,
    handleError,
  };
}
