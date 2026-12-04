import { canAccess } from './accessControl';
import {
	ATOMAL,
	CONFIDENTIAL,
	CRYPTO,
	EXERCISE,
	ORCON,
	REL_GBR,
	REL_USA,
	RESTRICTED,
	SECRET,
	TOP_SECRET,
	UNCLASSIFIED,
	clearance,
	exercisePolicy,
	label,
} from './fixtures/exercisePolicy';
import { labelOptions } from './labelOptions';
import { categoryKey } from './policy/types';

const offeredKeys = (options: ReturnType<typeof labelOptions>) =>
	options.tags.flatMap(({ categories }) => categories.map(categoryKey)).sort();

describe('labelOptions', () => {
	it('offers every element still in use when no clearance applies', () => {
		const options = labelOptions(exercisePolicy, []);

		expect(options.classifications.map(({ lacv }) => lacv)).toEqual([UNCLASSIFIED, RESTRICTED, CONFIDENTIAL, SECRET, TOP_SECRET]);
		expect(offeredKeys(options)).toContain(categoryKey(ATOMAL));
		expect(offeredKeys(options)).not.toContain('2.999.1.1|restrictive|9');
	});

	it('keeps what every clearance covers, and informative categories', () => {
		const sender = clearance([UNCLASSIFIED, CONFIDENTIAL, SECRET], REL_GBR, ATOMAL);
		const room = clearance([UNCLASSIFIED, SECRET, TOP_SECRET], REL_GBR, REL_USA, ATOMAL, CRYPTO);

		const options = labelOptions(exercisePolicy, [sender, room]);

		expect(options.classifications.map(({ lacv }) => lacv)).toEqual([UNCLASSIFIED, SECRET]);
		expect(offeredKeys(options)).toEqual([categoryKey(ATOMAL), categoryKey(REL_GBR), categoryKey(ORCON)].sort());
	});

	it('only offers pieces that, combined, every clearance covers', () => {
		const sender = clearance([UNCLASSIFIED, SECRET], REL_GBR, REL_USA, ATOMAL, EXERCISE);
		const room = clearance([SECRET], REL_GBR, REL_USA, ATOMAL, CRYPTO, EXERCISE);
		const options = labelOptions(exercisePolicy, [sender, room]);

		const everything = label(
			options.classifications[0].lacv,
			...options.tags.flatMap(({ categories }) => categories.map(({ tagSetId, tagType, lacv }) => ({ tagSetId, tagType, lacv }))),
		);
		expect(canAccess(exercisePolicy, everything, sender)).toBe(true);
		expect(canAccess(exercisePolicy, everything, room)).toBe(true);
	});

	it('names tags and their selection rule, with the classification marking and colour', () => {
		const options = labelOptions(exercisePolicy, []);

		expect(options.tags.find(({ name }) => name === 'Special Category')).toMatchObject({
			singleSelection: true,
			tagType: 'enumeratedPermissive',
		});
		expect(options.classifications.find(({ lacv }) => lacv === SECRET)).toMatchObject({ name: 'SECRET', color: expect.any(String) });
		expect(options.classifications.find(({ lacv }) => lacv === SECRET)?.marking).toContain('SECRET');
	});
});
