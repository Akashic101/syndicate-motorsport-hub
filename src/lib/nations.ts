import countries from 'i18n-iso-countries';

const { alpha3ToAlpha2, isValid } = countries;

/** Assetto Corsa's nation codes are mostly ISO 3166 alpha-3, plus the UK home nations. */
const HOME_NATIONS: Record<string, { flag: string; name: string }> = {
	ENG: { flag: 'gb-eng', name: 'England' },
	SCT: { flag: 'gb-sct', name: 'Scotland' },
	WLS: { flag: 'gb-wls', name: 'Wales' },
	NIR: { flag: 'gb-nir', name: 'Northern Ireland' }
};

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

export interface Nation {
	/** File name in flag-icons, e.g. "de" or "gb-sct". */
	flag: string;
	/** English name, e.g. "Germany". */
	name: string;
}

/**
 * The flag and name for a driver's nation code, or null for codes that aren't a country
 * (the game's defaults such as PLA or WOR, typos, empty).
 */
export function nation(code: string | null | undefined): Nation | null {
	const c = code?.trim().toUpperCase();
	if (!c) return null;
	const home = HOME_NATIONS[c];
	if (home) return home;

	const alpha2 = c.length === 3 ? alpha3ToAlpha2(c) : c.length === 2 && isValid(c) ? c : undefined;
	if (!alpha2) return null;
	let name = alpha2;
	try {
		name = regionNames.of(alpha2) ?? alpha2;
	} catch {
		// keep the code
	}
	return { flag: alpha2.toLowerCase(), name };
}
