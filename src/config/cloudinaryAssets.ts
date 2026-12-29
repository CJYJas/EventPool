import cloudinaryMap from '../../cloudinary-map.json';
import { IMAGES, INITIAL_CLUBS, INITIAL_RESOURCES } from '../data/seedData';
import type { Club, Resource, ResourceCategory } from '../types/eventpool';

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
  /** Recommended URL to load first (Cloudinary when mapped, else localPath). */
  primaryUrl: string;
  /** Optional alternate URL to use on load error. */
  fallbackUrl?: string;
}

export interface ResolveAssetUrlOptions {
  /** Override whether Cloudinary should be preferred over the local path. Defaults to `true`. */
  preferCloudinary?: boolean;
  /** Override production mode check for blocking localhost/127.0.0.1 URLs. Defaults to `PREFER_CLOUDINARY_IN_PROD`. */
  isProd?: boolean;
}

export interface ImageFallbackOptions extends ResolveAssetUrlOptions {
  /** Optional secondary/fallback URL or local path when primary fails or is unavailable. */
  fallbackSrc?: string | null;
}

const LOCALHOST_URL_PATTERN =
  /^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i;
const INLINE_DATA_OR_BLOB_PATTERN = /^(data:|blob:)/i;

/**
 * Exact mapping of local asset paths (`/assets/aistudio/...`, `/src/assets/images/...`)
 * to their uploaded Cloudinary URLs, sourced directly from `cloudinary-map.json`.
 */
export const CLOUDINARY_ASSET_MAP: CloudinaryAssetMap = cloudinaryMap;

/**
 * All local asset paths currently present in `cloudinary-map.json`.
 */
export const CLOUDINARY_LOCAL_ASSET_PATHS: readonly CloudinaryLocalAssetPath[] =
  Object.keys(CLOUDINARY_ASSET_MAP) as CloudinaryLocalAssetPath[];

/**
 * Default environment flag indicating a production build (e.g. deployed on Vercel).
 */
export const PREFER_CLOUDINARY_IN_PROD: boolean = Boolean(import.meta.env?.PROD);

const REVERSE_CLOUDINARY_MAP = new Map<string, CloudinaryLocalAssetPath>();
for (const localPath of CLOUDINARY_LOCAL_ASSET_PATHS) {
  const cloudUrl = CLOUDINARY_ASSET_MAP[localPath]?.trim();
  if (cloudUrl && !REVERSE_CLOUDINARY_MAP.has(cloudUrl)) {
    REVERSE_CLOUDINARY_MAP.set(cloudUrl, localPath);
  }
}

const CATEGORY_DEFAULT_IMAGE_PATH: Record<ResourceCategory, string> = {
  Furniture: IMAGES.chairs,
  'Audio Equipment': IMAGES.speaker,
  Lighting: IMAGES.lights,
  Electronics: IMAGES.projector,
  Decorations: IMAGES.easels,
};

const RESOURCE_KEYWORD_IMAGE_PATHS: Array<{ pattern: RegExp; path: string }> = [
  { pattern: /\b(chair|chairs|seating|stool|table|desk)\b/i, path: IMAGES.chairs },
  { pattern: /\b(speaker|speakers|sound|pa\b|audio|amp)/i, path: IMAGES.speaker },
  { pattern: /\b(mic|microphone|microphones)\b/i, path: IMAGES.microphone },
  { pattern: /\b(projector|screen|cinema)\b/i, path: IMAGES.projector },
  { pattern: /\b(light|lights|lighting|lamp|lantern|festoon)\b/i, path: IMAGES.lights },
  { pattern: /\b(cable|cables|extension|cord|power|wire|soldering)\b/i, path: IMAGES.cables },
  { pattern: /\b(whiteboard|board|marker)\b/i, path: IMAGES.whiteboard },
  { pattern: /\b(easel|easels|tripod)\b/i, path: IMAGES.easels },
  { pattern: /\b(banner|banners|stand|stands|backdrop|signage)\b/i, path: IMAGES.banner },
];

function normalizeKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Detects `http(s)://localhost...` and `http(s)://127.0.0.1...` URLs.
 */
export function isLocalhostUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  return LOCALHOST_URL_PATTERN.test(url.trim());
}

/**
 * Returns true when a URL should be blocked in production (loopback localhost / 127.0.0.1 URLs).
 */
export function isBlockedInProduction(
  url: string | null | undefined,
  isProd: boolean = PREFER_CLOUDINARY_IN_PROD
): boolean {
  return Boolean(isProd && isLocalhostUrl(url));
}

/**
 * Type guard checking whether a local path has a non-empty entry in `cloudinary-map.json`.
 */
export function hasCloudinaryUrl(
  localPath: string | null | undefined
): localPath is CloudinaryLocalAssetPath {
  if (typeof localPath !== 'string') return false;
  const trimmed = localPath.trim();
  if (!Object.prototype.hasOwnProperty.call(CLOUDINARY_ASSET_MAP, trimmed)) {
    return false;
  }
  return Boolean(CLOUDINARY_ASSET_MAP[trimmed as CloudinaryLocalAssetPath]?.trim());
}

/**
 * Non-destructive lookup returning the mapped Cloudinary URL for a known local path,
 * or `undefined` if the path is not in `cloudinary-map.json`.
 * Never alters, guesses, or synthesizes URLs for unmapped assets.
 */
export function getCloudinaryUrl(
  localPath: string | null | undefined
): string | undefined {
  if (typeof localPath !== 'string') return undefined;
  const trimmed = localPath.trim();
  if (!hasCloudinaryUrl(trimmed)) {
    return undefined;
  }
  return CLOUDINARY_ASSET_MAP[trimmed].trim();
}

/**
 * Reverse lookup returning the local path mapped to a Cloudinary URL, if present in `cloudinary-map.json`.
 */
export function getLocalAssetPath(
  cloudUrl: string | null | undefined
): CloudinaryLocalAssetPath | undefined {
  if (typeof cloudUrl !== 'string') return undefined;
  return REVERSE_CLOUDINARY_MAP.get(cloudUrl.trim());
}

function getCloudinaryUrlFromPathname(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return getCloudinaryUrl(parsed.pathname);
  } catch {
    return undefined;
  }
}

function expandSingleSource(
  raw: string | null | undefined,
  preferCloudinary: boolean,
  isProd: boolean
): string[] {
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (INLINE_DATA_OR_BLOB_PATTERN.test(trimmed)) {
    return [trimmed];
  }

  if (isLocalhostUrl(trimmed)) {
    const mappedFromPath = getCloudinaryUrlFromPathname(trimmed);
    if (isProd) {
      return mappedFromPath ? [mappedFromPath] : [];
    }
    if (mappedFromPath) {
      return preferCloudinary
        ? [mappedFromPath, trimmed]
        : [trimmed, mappedFromPath];
    }
    return [trimmed];
  }

  const mappedCloud = getCloudinaryUrl(trimmed);
  if (mappedCloud) {
    return preferCloudinary ? [mappedCloud, trimmed] : [trimmed, mappedCloud];
  }

  const mappedLocal = getLocalAssetPath(trimmed);
  if (mappedLocal) {
    return preferCloudinary ? [trimmed, mappedLocal] : [mappedLocal, trimmed];
  }

  return [trimmed];
}

/**
 * Builds an ordered, deduplicated list of up to 2 image URLs (`[primary, fallback?]`).
 * - Checks `cloudinary-map.json` first by default so cloud URLs load on deployed apps
 *   while keeping local paths working as a one-time fallback.
 * - Blocks `http://localhost:` / `http://127.0.0.1:` URLs in production.
 * - Passes `data:` and `blob:` upload preview URLs straight through.
 */
export function getImageFallbackSources(
  src: string | null | undefined,
  options: ImageFallbackOptions = {}
): string[] {
  const preferCloudinary = options.preferCloudinary ?? true;
  const isProd = options.isProd ?? PREFER_CLOUDINARY_IN_PROD;

  if (typeof src === 'string' && INLINE_DATA_OR_BLOB_PATTERN.test(src.trim())) {
    return [src.trim()];
  }

  const rawCandidates = [
    ...expandSingleSource(src, preferCloudinary, isProd),
    ...expandSingleSource(options.fallbackSrc, preferCloudinary, isProd),
  ];

  const unique: string[] = [];
  for (const candidate of rawCandidates) {
    if (!candidate || isBlockedInProduction(candidate, isProd)) {
      continue;
    }
    if (!unique.includes(candidate)) {
      unique.push(candidate);
    }
    if (unique.length >= 2) {
      break;
    }
  }

  return unique;
}

/**
 * Returns the preferred URL for an asset path without mutating or removing the local path.
 * Checks `cloudinary-map.json` first (by default), blocks localhost URLs in production,
 * and falls back to the local path when unmapped or when `preferCloudinary` is false.
 */
export function resolveAssetUrl(
  localPath: string | null | undefined,
  options: ResolveAssetUrlOptions = {}
): string | undefined {
  const [primary] = getImageFallbackSources(localPath, options);
  return primary;
}

/**
 * Returns primary and one-time fallback URLs for an asset so components can try
 * the alternate source once before showing a placeholder.
 */
export function getAssetWithFallback(
  localPath: string | null | undefined,
  options: ResolveAssetUrlOptions = {}
): AssetUrlWithFallback | undefined {
  if (typeof localPath !== 'string' || !localPath.trim()) {
    return undefined;
  }
  const trimmed = localPath.trim();
  const isProd = options.isProd ?? PREFER_CLOUDINARY_IN_PROD;
  const [primaryUrl, fallbackUrl] = getImageFallbackSources(trimmed, options);

  if (!primaryUrl) {
    return undefined;
  }

  const cloudinaryUrl =
    getCloudinaryUrl(trimmed) ??
    (isLocalhostUrl(trimmed) ? getCloudinaryUrlFromPathname(trimmed) : undefined) ??
    (getLocalAssetPath(trimmed) ? trimmed : undefined);

  const resolvedLocalPath =
    getLocalAssetPath(trimmed) ??
    (isBlockedInProduction(trimmed, isProd) ? primaryUrl : trimmed);

  return {
    localPath: resolvedLocalPath,
    cloudinaryUrl,
    primaryUrl,
    fallbackUrl,
  };
}

/**
 * Non-destructive fallback lookup for clubs whose live Firestore document does not store a logo
 * (or stores a localhost URL blocked in production). Matches against `INITIAL_CLUBS` by ID,
 * normalized name, or normalized acronym, returning a local `/assets/aistudio/...` path that
 * resolves through `cloudinary-map.json` on deployed Vercel builds.
 */
export function getClubFallbackLogoPath(
  club: Pick<Club, 'id' | 'name' | 'acronym'> | null | undefined
): string | undefined {
  if (!club) return undefined;

  const byId = INITIAL_CLUBS.find((seed) => seed.id === club.id && seed.logoUrl);
  if (byId?.logoUrl) return byId.logoUrl;

  const normName = normalizeKey(club.name);
  if (normName) {
    const byName = INITIAL_CLUBS.find(
      (seed) => normalizeKey(seed.name) === normName && seed.logoUrl
    );
    if (byName?.logoUrl) return byName.logoUrl;
  }

  const normAcronym = normalizeKey(club.acronym);
  if (normAcronym) {
    const byAcronym = INITIAL_CLUBS.find(
      (seed) => normalizeKey(seed.acronym) === normAcronym && seed.logoUrl
    );
    if (byAcronym?.logoUrl) return byAcronym.logoUrl;
  }

  return undefined;
}

/**
 * Non-destructive fallback lookup for resources whose live Firestore document has `imageURL: null`
 * (or a localhost URL blocked in production). Matches by resource ID, item name keywords, or
 * resource category, returning a local `/src/assets/images/...` path that resolves through
 * `cloudinary-map.json` on deployed Vercel builds.
 */
export function getResourceFallbackImagePath(
  resource: Pick<Resource, 'id' | 'name' | 'category'> | null | undefined
): string | undefined {
  if (!resource) return undefined;

  const byId = INITIAL_RESOURCES.find(
    (seed) => seed.id === resource.id && seed.images.length > 0
  );
  if (byId?.images[0]) return byId.images[0];

  const normName = normalizeKey(resource.name);
  if (normName) {
    const byName = INITIAL_RESOURCES.find(
      (seed) => normalizeKey(seed.name) === normName && seed.images.length > 0
    );
    if (byName?.images[0]) return byName.images[0];

    for (const rule of RESOURCE_KEYWORD_IMAGE_PATHS) {
      if (rule.pattern.test(resource.name)) {
        return rule.path;
      }
    }
  }

  if (resource.category && resource.category in CATEGORY_DEFAULT_IMAGE_PATH) {
    return CATEGORY_DEFAULT_IMAGE_PATH[resource.category];
  }

  return undefined;
}
