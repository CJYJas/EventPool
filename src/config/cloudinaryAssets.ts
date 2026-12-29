import cloudinaryMap from '../../cloudinary-map.json';

export type CloudinaryLocalAssetPath = keyof typeof cloudinaryMap;
export type CloudinaryAssetUrl = (typeof cloudinaryMap)[CloudinaryLocalAssetPath];
export type CloudinaryAssetMap = Readonly<
  Record<CloudinaryLocalAssetPath, CloudinaryAssetUrl>
>;

export interface AssetUrlWithFallback {
  /** Original local asset path, always preserved intact. */
  localPath: string;
  /** Mapped Cloudinary URL when present in cloudinary-map.json. */
  cloudinaryUrl?: string;
  /** Recommended URL to load first (Cloudinary in production when mapped, else localPath). */
  primaryUrl: string;
  /** Optional alternate URL to use on load error. */
  fallbackUrl?: string;
}

export interface ResolveAssetUrlOptions {
  /** Override whether Cloudinary should be preferred over the local path. Defaults to `PREFER_CLOUDINARY_IN_PROD`. */
  preferCloudinary?: boolean;
}

/**
 * Exact mapping of local `/assets/aistudio/...` paths to their uploaded Cloudinary URLs,
 * sourced directly from `cloudinary-map.json` at the project root.
 */
export const CLOUDINARY_ASSET_MAP: CloudinaryAssetMap = cloudinaryMap;

/**
 * All local asset paths currently present in `cloudinary-map.json`.
 */
export const CLOUDINARY_LOCAL_ASSET_PATHS: readonly CloudinaryLocalAssetPath[] =
  Object.keys(CLOUDINARY_ASSET_MAP) as CloudinaryLocalAssetPath[];

/**
 * Default environment flag: prefer Cloudinary URLs in production builds while
 * keeping local `/assets/aistudio/...` paths available in development and as fallbacks.
 */
export const PREFER_CLOUDINARY_IN_PROD: boolean = Boolean(import.meta.env?.PROD);

/**
 * Type guard checking whether a local path has an exact entry in `cloudinary-map.json`.
 */
export function hasCloudinaryUrl(
  localPath: string | null | undefined
): localPath is CloudinaryLocalAssetPath {
  return (
    typeof localPath === 'string' &&
    Object.prototype.hasOwnProperty.call(CLOUDINARY_ASSET_MAP, localPath)
  );
}

/**
 * Non-destructive lookup returning the mapped Cloudinary URL for a known local path,
 * or `undefined` if the path is not in `cloudinary-map.json`.
 * Never alters, guesses, or synthesizes URLs for unmapped assets.
 */
export function getCloudinaryUrl(
  localPath: string | null | undefined
): string | undefined {
  if (!hasCloudinaryUrl(localPath)) {
    return undefined;
  }
  return CLOUDINARY_ASSET_MAP[localPath];
}

/**
 * Returns the preferred URL for a local asset path without mutating or removing the local path.
 * In production (or when `preferCloudinary: true`), returns the mapped Cloudinary URL if one exists;
 * otherwise returns the original `localPath` unchanged.
 */
export function resolveAssetUrl(
  localPath: string | null | undefined,
  options: ResolveAssetUrlOptions = {}
): string | undefined {
  if (!localPath) {
    return undefined;
  }
  const preferCloudinary = options.preferCloudinary ?? PREFER_CLOUDINARY_IN_PROD;
  if (preferCloudinary) {
    return getCloudinaryUrl(localPath) ?? localPath;
  }
  return localPath;
}

/**
 * Returns both primary and fallback URLs for an asset so components can prefer Cloudinary
 * in production while falling back cleanly to the local `/assets/aistudio/...` path (and vice versa).
 */
export function getAssetWithFallback(
  localPath: string | null | undefined,
  options: ResolveAssetUrlOptions = {}
): AssetUrlWithFallback | undefined {
  if (!localPath) {
    return undefined;
  }
  const cloudinaryUrl = getCloudinaryUrl(localPath);
  const preferCloudinary = options.preferCloudinary ?? PREFER_CLOUDINARY_IN_PROD;

  if (preferCloudinary && cloudinaryUrl) {
    return {
      localPath,
      cloudinaryUrl,
      primaryUrl: cloudinaryUrl,
      fallbackUrl: localPath,
    };
  }

  return {
    localPath,
    cloudinaryUrl,
    primaryUrl: localPath,
    fallbackUrl: cloudinaryUrl,
  };
}
