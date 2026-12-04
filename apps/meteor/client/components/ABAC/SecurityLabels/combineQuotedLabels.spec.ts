import type { ISecurityLabel, SecurityCategory, SecurityLabelOptions } from '@rocket.chat/core-typings';

import { combineQuotedLabels } from './combineQuotedLabels';

const INTEL: SecurityCategory = { tagSetId: '1.1', tagType: 'restrictive', lacv: '1' };
const STAFF: SecurityCategory = { tagSetId: '1.3', tagType: 'informative', lacv: '1' };
const NSO: SecurityCategory = { tagSetId: '1.2', tagType: 'permissive', lacv: '1' };
const BRA: SecurityCategory = { tagSetId: '1.2', tagType: 'permissive', lacv: '2' };

const options = {
	policyId: 'p',
	policyName: 'NORTH SHIELD',
	classifications: [1, 2, 4, 3].map((lacv) => ({ lacv, name: `C${lacv}`, marking: `C${lacv}`, color: '' })),
	tags: [],
} as SecurityLabelOptions;

const label = (classification: number, ...categories: SecurityCategory[]): ISecurityLabel => ({
	policyId: 'p',
	classification,
	categories,
});

describe('combineQuotedLabels', () => {
	it('takes the highest classification in the policy order, not the highest number', () => {
		expect(combineQuotedLabels([label(3), label(4)], options)?.classification).toBe(3);
	});

	it('keeps every restrictive and informative category and the releases all labels share', () => {
		expect(combineQuotedLabels([label(1, INTEL, NSO, BRA), label(2, STAFF, NSO)], options)).toEqual(label(2, INTEL, STAFF, NSO));
		expect(combineQuotedLabels([label(1, NSO), label(1)], options)).toEqual(label(1, NSO));
	});

	it('finds no label for releases with nothing in common or labels of different policies', () => {
		expect(combineQuotedLabels([label(1, NSO), label(1, BRA)], options)).toBeUndefined();
		expect(combineQuotedLabels([label(1), { ...label(1), policyId: 'q' }], options)).toBeUndefined();
		expect(combineQuotedLabels([], options)).toBeUndefined();
	});
});
