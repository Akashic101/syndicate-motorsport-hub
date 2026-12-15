import { describe, expect, it } from 'vitest';
import { cleanHardware, HARDWARE_MAX, hardwareByGroup, hardwareErrors } from './hardware.ts';

describe('cleanHardware', () => {
	it('trims fields, squeezes spaces and drops empty or unknown ones', () => {
		expect(
			cleanHardware({ wheelbase: '  Simucube   2 Pro ', pedals: '   ', gpu: 7, evil: '<b>x</b>' })
		).toEqual({ wheelbase: 'Simucube 2 Pro' });
	});
	it('copes with nothing stored', () => {
		expect(cleanHardware(null)).toEqual({});
	});
});

describe('hardwareErrors', () => {
	it('flags fields over the limit only', () => {
		expect(hardwareErrors({ cpu: 'x'.repeat(HARDWARE_MAX + 1), gpu: 'RTX 4070' })).toEqual({
			cpu: `Keep it to ${HARDWARE_MAX} characters.`
		});
	});
});

describe('hardwareByGroup', () => {
	it('lists filled fields per group in a fixed order and skips empty groups', () => {
		expect(hardwareByGroup({ pedals: 'Sprint', wheelbase: 'CSL DD' })).toEqual([
			{
				group: 'Sim rig',
				items: [
					{ label: 'Wheelbase', value: 'CSL DD' },
					{ label: 'Pedals', value: 'Sprint' }
				]
			}
		]);
	});
});
