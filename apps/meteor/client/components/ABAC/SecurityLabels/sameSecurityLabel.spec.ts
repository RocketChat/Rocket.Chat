import type { ISecurityLabel, SecurityCategory } from '@rocket.chat/core-typings';

import { sameSecurityLabel } from './sameSecurityLabel';

const INTEL: SecurityCategory = { tagSetId: '1.1', tagType: 'restrictive', lacv: '1' };
const NSO: SecurityCategory = { tagSetId: '1.2', tagType: 'permissive', lacv: '1' };

const label = (classification: number, ...categories: SecurityCategory[]): ISecurityLabel => ({
	policyId: 'p',
	classification,
	categories,
});

describe('sameSecurityLabel', () => {
	it('ignores the order of categories', () => {
		expect(sameSecurityLabel(label(4, INTEL, NSO), label(4, NSO, INTEL))).toBe(true);
	});

	it('tells apart labels with another classification, category or policy', () => {
		expect(sameSecurityLabel(label(4, INTEL), label(3, INTEL))).toBe(false);
		expect(sameSecurityLabel(label(4, INTEL), label(4, NSO))).toBe(false);
		expect(sameSecurityLabel(label(4, INTEL), label(4, INTEL, NSO))).toBe(false);
		expect(sameSecurityLabel(label(4), { ...label(4), policyId: 'q' })).toBe(false);
	});

	it('treats a missing label as a label of its own', () => {
		expect(sameSecurityLabel(undefined, undefined)).toBe(true);
		expect(sameSecurityLabel(label(4), undefined)).toBe(false);
	});
});
