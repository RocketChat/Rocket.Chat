import { describePolicy } from './describePolicy';
import { parseSpif } from './parseSpif';
import { northShieldSpif } from '../testing/northShield';

describe('describePolicy', () => {
	const description = describePolicy(parseSpif(northShieldSpif));

	it('lists the classifications lowest first, with their full and short markings', () => {
		expect(description.classifications.map(({ name, marking, shortMarking }) => [name, marking, shortMarking])).toEqual([
			['UNCLASSIFIED', 'NORTH SHIELD NS UNCLASSIFIED', 'NORTH SHIELD NS-U'],
			['RESTRICTED', 'NORTH SHIELD NS RESTRICTED', 'NORTH SHIELD NS-R'],
			['CONFIDENTIAL', 'NORTH SHIELD NS CONFIDENTIAL', 'NORTH SHIELD NS-C'],
			['SECRET', 'NORTH SHIELD NS SECRET', 'NORTH SHIELD NS-S'],
			['TOP SECRET', 'NORTH SHIELD NS TOP SECRET', 'NORTH SHIELD NS-TS'],
		]);
	});

	it('lists each category tag with its type and number of values', () => {
		expect(description.categories).toEqual([
			{ name: 'Special Category', tagType: 'restrictive', values: 3 },
			{ name: 'Releasable To', tagType: 'permissive', values: 16 },
			{ name: 'Administrative', tagType: 'informative', values: 4 },
			{ name: 'Operation', tagType: 'permissive', values: 2 },
			{ name: 'Handling', tagType: 'informative', values: 1 },
		]);
	});

	it('names the marking languages and forms', () => {
		expect(description.markingLanguages).toEqual(['en', 'fr']);
		expect(description.markingForms).toEqual(['full', 'short']);
	});
});
