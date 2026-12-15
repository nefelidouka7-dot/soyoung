/**
 * Product photos uploaded since images are optimized on upload are stored as
 * `uploads/<uuid>.webp` (up to 1600px) next to `uploads/<uuid>-card.webp`
 * (640px) for product cards. Safe on client and server.
 */
const OPTIMIZED_UPLOAD = /\/uploads\/[0-9a-f-]{36}\.webp$/i;

export const CARD_IMAGE_SUFFIX = "-card";

/** The small copy of an optimized upload; any other URL is returned unchanged. */
export function cardImageUrl(url: string) {
  return OPTIMIZED_UPLOAD.test(url)
    ? url.replace(/\.webp$/i, `${CARD_IMAGE_SUFFIX}.webp`)
    : url;
}

export function isOptimizedUpload(url: string) {
  return OPTIMIZED_UPLOAD.test(url);
}
