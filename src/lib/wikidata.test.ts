import { describe, expect, it } from 'vitest';
import {
	namesMatch,
	nameVariants,
	parseCircuitRef,
	parseRacingCircuitsUrl,
	plainText,
	safeWebsite,
	sameCountry,
	yearOf
} from './wikidata.ts';

describe('yearOf', () => {
	it('reads years from Wikidata times precise to a year or better', () => {
		expect(yearOf('+1924-00-00T00:00:00Z', 9)).toBe(1924);
		expect(yearOf('+1950-05-13T00:00:00Z', 11)).toBe(1950);
	});
	it('ignores decades, centuries and missing values', () => {
		expect(yearOf('+1920-00-00T00:00:00Z', 8)).toBeNull();
		expect(yearOf(undefined)).toBeNull();
	});
});

describe('parseCircuitRef', () => {
	it('reads Wikidata ids and links', () => {
		expect(parseCircuitRef('Q172851')).toEqual({ qid: 'Q172851' });
		expect(parseCircuitRef('q172851')).toEqual({ qid: 'Q172851' });
		expect(parseCircuitRef('https://www.wikidata.org/wiki/Q172851')).toEqual({ qid: 'Q172851' });
	});
	it('reads English Wikipedia article links', () => {
		expect(parseCircuitRef('https://en.wikipedia.org/wiki/Circuit_de_Spa-Francorchamps')).toEqual({
			wikipedia: 'Circuit de Spa-Francorchamps'
		});
		expect(parseCircuitRef('en.m.wikipedia.org/wiki/Autodromo_Nazionale_di_Monza')).toEqual({
			wikipedia: 'Autodromo Nazionale di Monza'
		});
	});
	it('refuses everything else', () => {
		expect(parseCircuitRef('Spa')).toBeNull();
		expect(parseCircuitRef('https://de.wikipedia.org/wiki/Spa')).toBeNull();
		expect(parseCircuitRef('https://en.wikipedia.org/wiki/Category:Race_tracks')).toBeNull();
		expect(parseCircuitRef('https://www.wikidata.org/wiki/P31')).toBeNull();
	});
});

describe('parseRacingCircuitsUrl', () => {
	it('keeps pages on racingcircuits.info as clean https links', () => {
		expect(
			parseRacingCircuitsUrl('racingcircuits.info/europe/belgium/spa-francorchamps.html?x=1#top')
		).toBe('https://www.racingcircuits.info/europe/belgium/spa-francorchamps.html');
	});
	it('keeps pages with accents or commas, percent-encoded', () => {
		expect(
			parseRacingCircuitsUrl('https://www.racingcircuits.info/europe/france/lédenon.html')
		).toBe('https://www.racingcircuits.info/europe/france/l%C3%A9denon.html');
		expect(
			parseRacingCircuitsUrl(
				'https://www.racingcircuits.info/north-america/canada/circuit-gilles-villeneuve,-montreal.html'
			)
		).toBe(
			'https://www.racingcircuits.info/north-america/canada/circuit-gilles-villeneuve,-montreal.html'
		);
	});
	it('refuses other sites and the home page', () => {
		expect(parseRacingCircuitsUrl('https://racingcircuits.info.evil.example/x')).toBeNull();
		expect(parseRacingCircuitsUrl('https://www.racingcircuits.info/')).toBeNull();
		expect(parseRacingCircuitsUrl('javascript:alert(1)')).toBeNull();
	});
});

describe('sameCountry', () => {
	it('matches names and common aliases', () => {
		expect(sameCountry('Belgium', ['Belgium'])).toBe(true);
		expect(sameCountry('Great Britain', ['United Kingdom', 'UK'])).toBe(true);
		expect(sameCountry('U.S.A.', ['United States'])).toBe(true);
		expect(sameCountry('France', ['Belgium'])).toBe(false);
	});
});

describe('nameVariants', () => {
	it('drops years and trailing words, but never ends on generic words', () => {
		expect(nameVariants('Autodrom Most No Chicane', true)).toEqual([
			'Autodrom Most No Chicane',
			'Autodrom Most No',
			'Autodrom Most'
		]);
		expect(nameVariants('International', true)).toEqual([]);
		expect(nameVariants('Knr Silverstone', true)).toEqual(['Knr Silverstone', 'Silverstone']);
		expect(nameVariants('Fuji Speedway 1993', true)).toEqual(['Fuji Speedway', 'Fuji']);
	});
	it('only tries the full name when the country is unknown', () => {
		expect(nameVariants('Monaco Faux Vintage', false)).toEqual(['Monaco Faux Vintage']);
	});
});

describe('plainText and safeWebsite', () => {
	it('strips HTML from credits', () => {
		expect(plainText('<a href="x">United&nbsp;Autosports</a> &amp; friends')).toBe(
			'United Autosports & friends'
		);
	});
	it('keeps only web links', () => {
		expect(safeWebsite('https://www.spa-francorchamps.be')).toBe(
			'https://www.spa-francorchamps.be/'
		);
		expect(safeWebsite('javascript:alert(1)')).toBeNull();
	});
});

describe('namesMatch', () => {
	it('needs a real word of the search in the item names', () => {
		expect(namesMatch('Albi', ["Circuit d'Albi"])).toBe(true);
		expect(namesMatch('Nemuno Ziedas', ['Nemuno Žiedas'])).toBe(true);
		expect(namesMatch('Sebring', ['Sebring International Raceway'])).toBe(true);
		expect(namesMatch('International', ['Daytona International Speedway'])).toBe(false);
		expect(namesMatch('Riverside', ['Daytona International Speedway'])).toBe(false);
	});
});
