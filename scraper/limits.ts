/**
 * Size limits for data the scrapers read from servers they don't control. A server (or a mod
 * author) can send anything; these keep one bad response from eating all memory or CPU.
 */

/** Largest HTML page or JSON file read as text (result files with many laps reach a few MB). */
export const MAX_TEXT_BYTES = 25 * 1024 * 1024;
/** Largest source image downloaded for compression (previews, skins, maps, icons). */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
/** sharp refuses images with more pixels than this (decompression bombs). About 7070 × 7070. */
export const MAX_INPUT_PIXELS = 50_000_000;
/** Highest list page (0-based) the catalogue walks, whatever a page links to. */
export const MAX_LIST_PAGE = 500;
