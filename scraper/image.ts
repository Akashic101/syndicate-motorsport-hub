import sharp, { type Sharp } from 'sharp';
import { MAX_INPUT_PIXELS } from './limits.ts';

/**
 * sharp for an image from a server. Images with more than MAX_INPUT_PIXELS pixels are refused
 * from their header, before they are decoded (a small PNG can claim 100000 × 100000).
 */
export function openImage(input: Uint8Array): Sharp {
	return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS });
}
