import type { SecurityLabelOptions } from '@rocket.chat/core-typings';

import { NO_CLASSIFICATION, toSecurityLabel, toSecurityLabelFieldsValue } from './securityLabelFieldsValue';

const options = {
	policyId: '1.2.3',
	policyName: 'NORTH SHIELD',
	classifications: [],
	tags: [
		{
			tagSetId: 'a',
			tagType: 'restrictive',
			name: 'Special',
			singleSelection: false,
			categories: [{ tagSetId: 'a', tagType: 'restrictive', lacv: '1', name: 'INTEL' }],
		},
		{
			tagSetId: 'b',
			tagType: 'permissive',
			name: 'Releasable',
			singleSelection: false,
			categories: [{ tagSetId: 'b', tagType: 'permissive', lacv: '7', name: 'NSO' }],
		},
	],
} satisfies SecurityLabelOptions;

describe('security label fields', () => {
	it('spreads a label over the tags of the options, and reads it back', () => {
		const label = { policyId: '1.2.3', classification: 4, categories: [{ tagSetId: 'b', tagType: 'permissive' as const, lacv: '7' }] };
		const value = toSecurityLabelFieldsValue(label, options);

		expect(value).toEqual({ classification: '4', categories: [[], ['7']] });
		expect(toSecurityLabel(value, options)).toEqual(label);
	});

	it('describes no label until a classification is picked', () => {
		expect(toSecurityLabelFieldsValue(undefined, options)).toEqual({ classification: NO_CLASSIFICATION, categories: [[], []] });
		expect(toSecurityLabel({ classification: NO_CLASSIFICATION, categories: [['1'], []] }, options)).toBeUndefined();
	});

	it('drops categories the options no longer offer', () => {
		const label = { policyId: '1.2.3', classification: 2, categories: [{ tagSetId: 'z', tagType: 'restrictive' as const, lacv: '9' }] };
		expect(toSecurityLabelFieldsValue(label, options).categories).toEqual([[], []]);
	});
});
