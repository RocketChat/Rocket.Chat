import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ISecurityLabel } from '@rocket.chat/core-typings';

import { readableTextColor } from './colors';
import { displayMarking } from './displayMarking';
import {
	ATOMAL,
	CRYPTO,
	EXERCISE,
	KFOR,
	ORCON,
	REL_GBR,
	REL_USA,
	SECRET,
	TOP_SECRET,
	UNCLASSIFIED,
	exercisePolicy,
	label,
} from '../fixtures/exercisePolicy';
import { parseSpif } from '../policy/parseSpif';

const northShield = parseSpif(readFileSync(join(__dirname, '../fixtures/north-shield-policy.xml'), 'utf8'));

const northShieldLabel = (classification: number): ISecurityLabel => ({ policyId: northShield.id, classification, categories: [] });

describe('displayMarking', () => {
	it('renders policy, classification and the classification color', () => {
		expect(displayMarking(exercisePolicy, label(UNCLASSIFIED))).toEqual({
			text: 'EXERCISE UNCLASSIFIED',
			fgcolor: 'white',
			bgcolor: 'green',
		});
	});

	it('groups categories by tag with the tag qualifiers, in SPIF order', () => {
		const marking = displayMarking(exercisePolicy, label(SECRET, REL_USA, CRYPTO, REL_GBR, ATOMAL));
		expect(marking).toEqual({ text: 'EXERCISE SECRET ATOMAL CRYPTO REL TO GBR, USA', fgcolor: 'black', bgcolor: 'red' });
	});

	it('uses category phrases and the default tag separator', () => {
		expect(displayMarking(exercisePolicy, label(SECRET, REL_GBR, EXERCISE, ORCON)).text).toBe(
			'EXERCISE SECRET REL TO GBR EXERCISE ORIGINATOR CONTROLLED',
		);
	});

	it('lets a classification replace the policy name', () => {
		expect(displayMarking(exercisePolicy, label(TOP_SECRET)).text).toBe('COSMIC TOP SECRET');
	});

	it('lets a category replace the policy name while hiding its own', () => {
		expect(displayMarking(exercisePolicy, label(SECRET, REL_GBR, KFOR)).text).toBe('EXERCISE/KFOR SECRET REL TO GBR');
	});

	it('renders a language, then its base language, then untagged markings', () => {
		expect(displayMarking(exercisePolicy, label(TOP_SECRET), { lang: 'fr' }).text).toBe('COSMIC TRES SECRET');
		expect(displayMarking(exercisePolicy, label(TOP_SECRET), { lang: 'fr-CA' }).text).toBe('COSMIC TRES SECRET');
		expect(displayMarking(exercisePolicy, label(UNCLASSIFIED), { lang: 'fr' }).text).toBe('EXERCISE UNCLASSIFIED');
	});

	it('falls back to English where the language asked for has no phrase', () => {
		expect(displayMarking(northShield, northShieldLabel(1), { lang: '' }).text).toBe('NORTH SHIELD NS UNCLASSIFIED');
		expect(displayMarking(northShield, northShieldLabel(1), { lang: 'pt-BR' }).text).toBe('NORTH SHIELD NS UNCLASSIFIED');
		expect(displayMarking(northShield, northShieldLabel(1), { lang: 'fr' }).text).toBe('NORTH SHIELD NS SANS CLASSIFICATION');
	});

	it('leaves the policy name out of a portion marking unless a phrase replaces it', () => {
		expect(displayMarking(northShield, northShieldLabel(1), { location: 'portion' }).text).toBe('NS-U');
		expect(displayMarking(exercisePolicy, label(TOP_SECRET), { location: 'portion' }).text).toBe('COSMIC TOP SECRET');
	});

	it('sets the parts of a portion marking apart and leaves out qualifiers the SPIF gives only to page markings', () => {
		const partnersPolarDawn: ISecurityLabel = {
			policyId: northShield.id,
			classification: 4,
			categories: [
				{ tagSetId: '2.25.61167118399245373540641464296207614648.4.2', tagType: 'permissive', lacv: '1002' },
				{ tagSetId: '2.25.61167118399245373540641464296207614648.4.4', tagType: 'permissive', lacv: '1001' },
			],
		};
		expect(displayMarking(northShield, partnersPolarDawn, { location: 'portion' }).text).toBe('NS-S • PARTNERS • POLAR DAWN');
		expect(displayMarking(northShield, partnersPolarDawn).text).toBe('NORTH SHIELD NS SECRET Releasable To Partner nations POLAR DAWN');
		expect(displayMarking(exercisePolicy, label(SECRET, REL_USA, REL_GBR), { location: 'portion' }).text).toBe('SECRET • GBR/USA');
	});

	it('only applies phrases at their locations', () => {
		expect(displayMarking(exercisePolicy, label(TOP_SECRET), { lang: 'fr', location: 'documentStart' }).text).toBe('COSMIC TOP SECRET');
	});
});

describe('readableTextColor', () => {
	it.each([
		['white', 'black'],
		['gold', 'black'],
		['navy', 'white'],
		['#FFA500', 'black'],
		['#00f', 'white'],
		['not-a-color', 'black'],
	])('picks %s text on %s', (background, expected) => {
		expect(readableTextColor(background)).toBe(expected);
	});
});
