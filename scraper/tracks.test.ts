import { describe, expect, it } from 'vitest';
import { inferTrack } from './tracks.ts';

/** [track_name, track_config, name, year, decade, layout] */
const cases: [string, string, string, number | null, boolean, string | null][] = [
	// four-digit years glued to or after the name
	['albi1967', '', 'Albi', 1967, false, null],
	['la_herradura1967', '', 'La Herradura', 1967, false, null],
	['anneau_du_rhin2016', 'real', 'Anneau du Rhin', 2016, false, 'Real'],
	['nepliget_1936', '', 'Népliget', 1936, false, null],
	['interlagos_1975_updated', '', 'Interlagos', 1975, false, null],
	// two-digit years
	['fuji68', 'gp', 'Fuji Speedway', 1968, false, 'GP'],
	['ks_monza66', 'wsc', 'Monza', 1966, false, 'WSC'],
	['67sachsenring', 'normal', 'Sachsenring', 1967, false, 'Normal'],
	['longford_67', '', 'Longford', 1967, false, null],
	['asrl_hockenheim_78', 'chicane', 'Hockenheim', 1978, false, 'Chicane'],
	['mine_circuit_99', '', 'Mine Circuit', 1999, false, null],
	['6thgpmexico67', 'gp_no_tires', 'Mexico City', 1967, false, 'GP No Tires'],
	['ted_zolder67_reworked', '', 'Zolder', 1967, false, null],
	// decades
	['zeltweg60s', '', 'Zeltweg', 1960, true, null],
	['indianapolis_1960s', '', 'Indianapolis', 1960, true, null],
	['js_thruxton90s', '', 'Thruxton', 1990, true, null],
	// a year in the layout wins over the name
	['spielberg_hist', '1974', 'Spielberg', 1974, false, null],
	['jarama_2009', '1995_bpr', 'Jarama', 1995, false, 'BPR'],
	['jr_mosport_2023', '60s-reskin', 'Mosport', 1960, true, null],
	['detroit_belle_isle_1992', '1992', 'Detroit Belle Isle', 1992, false, null],
	// numbers that are not years
	['asr_owc_1992_round_08', '', 'OWC Round 08', 1992, false, null],
	['btbfin_kanniranni_16_pits', '', 'Kanniranni', null, false, null],
	['simtraxx_pikes_peak_0.81', 'pp100ahc', 'Pikes Peak', null, false, 'PP100AHC'],
	['imola1972', '34pitboxes', 'Imola', 1972, false, null],
	[
		'ks_nordschleife',
		'endurance_cup_108',
		'Nürburgring Nordschleife',
		null,
		false,
		'Endurance Cup'
	],
	[
		'autodrome_de_linas-montlhery',
		'bruyeres_2_ponts',
		'Linas-Montlhéry',
		null,
		false,
		'Bruyeres 2 Ponts'
	],
	// layouts
	['nurburgring1967', 'sudschleife', 'Nürburgring', 1967, false, 'Südschleife'],
	['ks_red_bull_ring', 'layout_gp_NODRS', 'Red Bull Ring', null, false, 'GP No DRS'],
	['ks_red_bull_ring', 'layout_gp_syndicate_fix', 'Red Bull Ring', null, false, 'GP'],
	['ks_silverstone1967', 'silverstone1967_osrw', 'Silverstone', 1967, false, null],
	['spa', 'spa_osrw113', 'Spa-Francorchamps', null, false, null],
	['rt_suzuka', 'suzukagp', 'Suzuka', null, false, 'GP'],
	['angleseynew', 'angleseyinternational', 'Anglesey', null, false, 'International'],
	['snetterton', 'snetterton300', 'Snetterton', null, false, '300'],
	['circuit_charade2023', 'charade2023_4km', 'Circuit Charade', 2023, false, '4 km'],
	['willow_springs', 'big_willow', 'Willow Springs', null, false, 'Big Willow'],
	['asrl_indy_v2', 'indy500', 'Indianapolis', null, false, 'Indy 500'],
	['cadwell_park', 'fullcircuit_28pits', 'Cadwell Park', null, false, 'Full Circuit'],
	['doningtonpark', 'national_THR', 'Donington Park', null, false, 'National'],
	['rj_lemans_1967', 'lm54', 'Le Mans', 1967, false, null],
	// prefixes and tags
	['lilski_watkins_glen', 'short_classic', 'Watkins Glen', null, false, 'Short Classic'],
	['rmi_gtr2_spa1993', '', 'Spa-Francorchamps', 1993, false, null],
	['F1PJV_Nancy-Seichamps', '', 'Nancy-Seichamps', null, false, null],
	['fln_long beach', '', 'Long Beach', null, false, null],
	['sportsland_sugo_syn', '', 'Sportsland Sugo', null, false, null]
];

describe('inferTrack', () => {
	it.each(cases)('%s / %s', (track, config, name, year, decade, layout) => {
		expect(inferTrack(track, config)).toEqual({ name, year, decade, layout });
	});

	it('never returns an empty name', () => {
		expect(inferTrack('ks').name).toBe('Ks');
		expect(inferTrack('osrw').name).toBe('osrw');
	});
});

describe('folder names that are Object.prototype members', () => {
	it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'isPrototypeOf'])(
		'names the track %j without crashing',
		(name) => {
			const info = inferTrack(name, '');
			expect(typeof info.name).toBe('string');
			expect(info.name.toLowerCase()).toBe(name.replace(/_/g, ' ').trim().toLowerCase());
		}
	);

	it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'])(
		'names the layout %j as itself',
		(layout) => {
			const info = inferTrack('monza', layout);
			expect(typeof info.layout).toBe('string');
			expect(info.layout?.toLowerCase()).toBe(layout.replace(/_/g, ' ').trim().toLowerCase());
		}
	);

	it('still uses the overrides', () => {
		expect(inferTrack('spa', 'int').name).toBe('Spa-Francorchamps');
		expect(inferTrack('spa', 'int').layout).toBe('International');
	});
});
