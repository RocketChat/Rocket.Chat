import { mockModel } from '@rocket.chat/models/testing';

import { AbacInvalidAttributeValuesError } from './errors';
import {
	MAX_ABAC_ATTRIBUTE_VALUES,
	buildCompliantConditions,
	buildNonCompliantConditions,
	findOrderedWithSeveralValues,
	readAttributeRules,
	requirementsTightened,
	validateAndNormalizeAttributes,
} from './helper';
import type { AttributeRules } from './helper';

const rules: AttributeRules = new Map([
	['classification', { rule: 'ordered', values: ['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL', 'SECRET', 'TOP SECRET'] }],
	['special-category', { rule: 'allOf', values: ['CRYPTO', 'INTEL'] }],
	['releasable-to', { rule: 'anyOf', values: ['NSO', 'PARTNERS', 'FRA'] }],
	['administrative', { rule: 'informative', values: ['STAFF', 'MEDICAL'] }],
]);

const attribute = (key: string, ...values: string[]) => [{ key, values }];

describe('requirementsTightened', () => {
	it.each([
		['ordered raised', attribute('classification', 'SECRET'), attribute('classification', 'TOP SECRET'), true],
		['ordered lowered', attribute('classification', 'TOP SECRET'), attribute('classification', 'SECRET'), false],
		['ordered set to an unknown level', attribute('classification', 'SECRET'), attribute('classification', 'COSMIC'), true],
		['anyOf value added', attribute('releasable-to', 'NSO'), attribute('releasable-to', 'NSO', 'PARTNERS'), false],
		['anyOf value removed', attribute('releasable-to', 'NSO', 'PARTNERS'), attribute('releasable-to', 'NSO'), true],
		['allOf value added', attribute('special-category', 'INTEL'), attribute('special-category', 'INTEL', 'CRYPTO'), true],
		['allOf value removed', attribute('special-category', 'INTEL', 'CRYPTO'), attribute('special-category', 'INTEL'), false],
		['informative changed', attribute('administrative', 'STAFF'), attribute('administrative', 'MEDICAL'), false],
		['informative key added', [], attribute('administrative', 'STAFF'), false],
		['evaluated key added', [], attribute('releasable-to', 'NSO'), true],
		['key removed', attribute('classification', 'SECRET'), [], false],
		['a key without a rule treated as allOf', attribute('dept', 'eng'), attribute('dept', 'eng', 'sales'), true],
	])('%s', (_, previous, next, expected) => {
		expect(requirementsTightened(previous, next, rules)).toBe(expected);
	});
});

describe('validateAndNormalizeAttributes with attributes generated from a policy', () => {
	const many = Array.from({ length: MAX_ABAC_ATTRIBUTE_VALUES + 6 }, (_, index) => `V${index}`);

	it('accepts more values than the limit for an attribute that carries a rule', () => {
		const unlimited = new Map([['releasable-to', rules.get('releasable-to')]]);
		expect(validateAndNormalizeAttributes({ 'releasable-to': many }, { unlimitedValues: unlimited })).toEqual([
			{ key: 'releasable-to', values: many },
		]);
	});

	it('keeps the limit for every other attribute', () => {
		expect(() => validateAndNormalizeAttributes({ dept: many }, { unlimitedValues: rules })).toThrow(AbacInvalidAttributeValuesError);
	});
});

describe('builders when every attribute is informative', () => {
	const informative = attribute('administrative', 'STAFF');

	it('admits everyone', () => {
		expect(buildCompliantConditions(informative, rules)).toEqual([{}]);
	});

	it('removes no one', () => {
		expect(buildNonCompliantConditions(informative, rules)).toEqual([{ _id: { $exists: false } }]);
	});

	it('leaves the result for no attributes as it was', () => {
		expect(buildCompliantConditions([], rules)).toEqual([]);
		expect(buildNonCompliantConditions([], rules)).toEqual([]);
	});
});

describe('readAttributeRules', () => {
	beforeAll(() => {
		mockModel('AbacAttributes', {
			findWithRules: jest.fn().mockReturnValue({
				toArray: async () => [
					{ key: 'classification', values: ['LOW', 'HIGH'], rule: 'ordered' },
					{ key: 'releasable-to', values: ['NSO'], rule: 'anyOf' },
				],
			}),
		});
	});

	it('maps each attribute key to its rule and ordered values', async () => {
		expect(await readAttributeRules()).toEqual(
			new Map([
				['classification', { rule: 'ordered', values: ['LOW', 'HIGH'] }],
				['releasable-to', { rule: 'anyOf', values: ['NSO'] }],
			]),
		);
	});
});

describe('findOrderedWithSeveralValues', () => {
	it('finds an ordered attribute given more than one level, and no other attribute', () => {
		expect(
			findOrderedWithSeveralValues(
				[
					{ key: 'classification', values: ['SECRET', 'TOP SECRET'] },
					{ key: 'releasable-to', values: ['NSO', 'FRA'] },
				],
				rules,
			),
		).toEqual([{ key: 'classification', values: ['SECRET', 'TOP SECRET'] }]);
		expect(findOrderedWithSeveralValues(attribute('classification', 'SECRET'), rules)).toEqual([]);
	});
});
