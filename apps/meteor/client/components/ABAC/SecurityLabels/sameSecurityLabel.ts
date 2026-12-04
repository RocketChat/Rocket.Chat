import type { ISecurityLabel } from '@rocket.chat/core-typings';

import { categoryKeyOf } from './categoryKey';

/**
 * Whether two messages are under the same label, whatever order their categories were given in; two unlabelled
 * messages are.
 */
export const sameSecurityLabel = (a: ISecurityLabel | undefined, b: ISecurityLabel | undefined): boolean => {
	if (!a || !b) {
		return a === b;
	}
	if (a.policyId !== b.policyId || a.classification !== b.classification || a.categories.length !== b.categories.length) {
		return false;
	}
	const keys = new Set(a.categories.map(categoryKeyOf));
	return b.categories.every((category) => keys.has(categoryKeyOf(category)));
};
