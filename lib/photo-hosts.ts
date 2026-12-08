// Single source of truth for iNaturalist photo hosts.
// Used by lib/inaturalist.ts (to accept a photo URL) and next.config.ts
// (images.remotePatterns). Keep this file free of app imports: next.config.ts loads it.
export const PHOTO_HOSTS = [
  "inaturalist-open-data.s3.amazonaws.com",
  "static.inaturalist.org",
] as const;
