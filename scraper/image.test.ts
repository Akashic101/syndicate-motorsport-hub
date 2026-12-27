import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { openImage } from './image.ts';
import { MAX_INPUT_PIXELS } from './limits.ts';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
function crc32(buf: Buffer): number {
	let c = 0xffffffff;
	for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length);
	const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(td));
	return Buffer.concat([len, td, crc]);
}
/** A tiny PNG file whose header claims `width` × `height` (the pixel data is missing). */
function claimedPng(width: number, height: number): Buffer {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 0; // greyscale
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(Buffer.from([0, 0]))),
		chunk('IEND', Buffer.alloc(0))
	]);
}

describe('openImage', () => {
	it('converts a normal image', async () => {
		const png = await sharp({
			create: { width: 4, height: 3, channels: 3, background: '#f00' }
		})
			.png()
			.toBuffer();
		const webp = await openImage(png).webp().toBuffer();
		expect((await sharp(webp).metadata()).format).toBe('webp');
	});

	it('refuses an image with more pixels than the limit, from its header', async () => {
		const bomb = claimedPng(10_000, 10_000);
		expect(bomb.length).toBeLessThan(100);
		await expect(openImage(bomb).webp().toBuffer()).rejects.toThrow(/pixel limit/i);
	});

	it('refuses an image just over the limit', async () => {
		const side = Math.ceil(Math.sqrt(MAX_INPUT_PIXELS)) + 1;
		await expect(openImage(claimedPng(side, side)).toBuffer()).rejects.toThrow(/pixel limit/i);
	});

	it('refuses garbage', async () => {
		await expect(openImage(new TextEncoder().encode('<html>')).toBuffer()).rejects.toThrow();
	});
});
