import { describe, expect, it } from 'vitest';
import {
	cleanPins,
	isGlb,
	trophyCase,
	trophyLabel,
	trophyProblem,
	type Trophy
} from './trophies.ts';

function trophy(id: number, position: number, champ: number, endDate: string | null): Trophy {
	return {
		id,
		position,
		modelUrl: `https://x.test/${id}.glb`,
		championship: { id: champ, slug: `c${champ}`, name: `Championship ${champ}`, endDate }
	};
}

const old1 = trophy(1, 1, 10, '2025-01-01');
const new3 = trophy(2, 3, 11, '2026-11-01');
const new2 = trophy(3, 2, 12, '2026-06-01');
const mid1 = trophy(4, 1, 13, '2026-03-01');

describe('trophyCase', () => {
	it('shows the picks in their order, the rest newest first', () => {
		const { showcase, rest } = trophyCase([old1, new3, new2, mid1], [4, 1]);
		expect(showcase.map((t) => t.id)).toEqual([4, 1]);
		expect(rest.map((t) => t.id)).toEqual([2, 3]);
	});

	it('without picks, shows wins first, then the newest', () => {
		const { showcase, rest } = trophyCase([old1, new3, new2, mid1]);
		expect(showcase.map((t) => t.id)).toEqual([4, 1, 3, 2]);
		expect(rest).toEqual([]);
	});

	it('ignores picks the driver no longer holds and keeps at most five', () => {
		const many = Array.from({ length: 7 }, (_, i) => trophy(i + 1, 1, i + 1, `2026-0${i + 1}-01`));
		const { showcase, rest } = trophyCase(many, [99, 1, 2, 3, 4, 5, 6]);
		expect(showcase.map((t) => t.id)).toEqual([1, 2, 3, 4, 5]);
		expect(rest.map((t) => t.id)).toEqual([7, 6]);
	});

	it('shows a trophy held in two classes once', () => {
		expect(trophyCase([old1, old1]).showcase).toHaveLength(1);
	});
});

describe('cleanPins', () => {
	it('keeps held ids, once, at most five', () => {
		expect(cleanPins(['3', '3', '9', 'x', '1', '2', '4', '5', '6'], [1, 2, 3, 4, 5, 6])).toEqual([
			3, 1, 2, 4, 5
		]);
	});
});

describe('files', () => {
	it('accepts .glb files only', () => {
		expect(trophyProblem(new File(['x'], 'trophy.GLB'))).toBeNull();
		expect(trophyProblem(new File(['x'], 'trophy.gltf'))).toMatch(/\.glb/);
	});

	it('recognises binary glTF', () => {
		const head = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
		expect(isGlb(head.buffer)).toBe(true);
		expect(isGlb(new Uint8Array(12).buffer)).toBe(false);
	});

	it('labels a trophy', () => {
		expect(trophyLabel(old1)).toBe('P1 trophy, Championship 10');
	});
});
