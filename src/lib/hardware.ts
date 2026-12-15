// A driver's hardware: their sim rig and PC, filled in on /settings and shown (collapsed) on
// their driver page. Stored as one JSON object in driver_settings.hardware, plain text per
// field; the page renders it as text, never as HTML or links.

export const HARDWARE_GROUPS = ['Sim rig', 'PC'] as const;
export type HardwareGroup = (typeof HARDWARE_GROUPS)[number];

export const HARDWARE = [
	{ key: 'wheelbase', label: 'Wheelbase', group: 'Sim rig', placeholder: 'Fanatec CSL DD 8 Nm' },
	{ key: 'wheel', label: 'Wheel', group: 'Sim rig', placeholder: 'Formula V2.5' },
	{ key: 'pedals', label: 'Pedals', group: 'Sim rig', placeholder: 'Heusinkveld Sprint' },
	{ key: 'shifter', label: 'Shifter', group: 'Sim rig', placeholder: 'H-pattern and sequential' },
	{ key: 'handbrake', label: 'Handbrake', group: 'Sim rig', placeholder: '' },
	{ key: 'cockpit', label: 'Cockpit', group: 'Sim rig', placeholder: 'Sim-Lab GT1 Evo' },
	{
		key: 'display',
		label: 'Display',
		group: 'Sim rig',
		placeholder: 'Triple 27″, or Quest 3 (VR)'
	},
	{ key: 'extras', label: 'Extras', group: 'Sim rig', placeholder: 'Button box, bass shakers…' },
	{ key: 'cpu', label: 'Processor', group: 'PC', placeholder: 'Ryzen 7 7800X3D' },
	{ key: 'gpu', label: 'Graphics card', group: 'PC', placeholder: 'RTX 4070' },
	{ key: 'ram', label: 'Memory', group: 'PC', placeholder: '32 GB DDR5' }
] as const satisfies readonly {
	key: string;
	label: string;
	group: HardwareGroup;
	placeholder: string;
}[];

export type HardwareKey = (typeof HARDWARE)[number]['key'];
export type Hardware = Partial<Record<HardwareKey, string>>;

export const HARDWARE_MAX = 80;

/** Trims every field and drops empty ones; unknown keys and non-text values are ignored. */
export function cleanHardware(input: Record<string, unknown> | null | undefined): Hardware {
	const out: Hardware = {};
	if (!input || typeof input !== 'object') return out;
	for (const { key } of HARDWARE) {
		const v = input[key];
		if (typeof v !== 'string') continue;
		const text = v.replace(/\s+/g, ' ').trim();
		if (text) out[key] = text;
	}
	return out;
}

/** Fields that are too long, with the message to show next to them. */
export function hardwareErrors(hw: Hardware): Partial<Record<HardwareKey, string>> {
	const errors: Partial<Record<HardwareKey, string>> = {};
	for (const { key } of HARDWARE) {
		if ((hw[key]?.length ?? 0) > HARDWARE_MAX)
			errors[key] = `Keep it to ${HARDWARE_MAX} characters.`;
	}
	return errors;
}

/** The filled-in fields per group, in the order above (empty groups left out). */
export function hardwareByGroup(
	hw: Hardware
): { group: HardwareGroup; items: { label: string; value: string }[] }[] {
	return HARDWARE_GROUPS.map((group) => ({
		group,
		items: HARDWARE.filter((f) => f.group === group && hw[f.key]).map((f) => ({
			label: f.label,
			value: hw[f.key] ?? ''
		}))
	})).filter((g) => g.items.length > 0);
}
