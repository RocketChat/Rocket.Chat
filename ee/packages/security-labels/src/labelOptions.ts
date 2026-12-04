import type { ISecurityClearance, SecurityLabelOptions } from '@rocket.chat/core-typings';

import { displayMarking } from './marking/displayMarking';
import type { DisplayMarkingOptions } from './marking/displayMarking';
import { categoryKey } from './policy/types';
import type { SecurityCategoryDefinition, SecurityPolicy } from './policy/types';

const heldByAll = (clearances: ISecurityClearance[], category: SecurityCategoryDefinition): boolean =>
	clearances.every((clearance) => clearance.categories.some((held) => categoryKey(held) === categoryKey(category)));

/**
 * What a label may be composed of where every given clearance applies, typically the sender's and the room's:
 * classifications they all cover and, for each tag, the categories they all hold. Informative categories grant
 * nothing, so they are always offered. Obsolete elements are never offered.
 */
export const labelOptions = (
	policy: SecurityPolicy,
	clearances: ISecurityClearance[],
	{ lang }: Pick<DisplayMarkingOptions, 'lang'> = {},
): SecurityLabelOptions => {
	const applicable = clearances.filter((clearance) => clearance.policyId === policy.id);
	const classifications = policy.classifications
		.filter(({ obsolete, lacv }) => !obsolete && applicable.every((clearance) => clearance.classifications.includes(lacv)))
		.sort((a, b) => a.hierarchy - b.hierarchy)
		.map(({ lacv, name, color }) => ({
			lacv,
			name,
			color,
			marking: displayMarking(policy, { policyId: policy.id, classification: lacv, categories: [] }, { lang }).text,
		}));

	const tags = policy.tagSets.flatMap((tagSet) =>
		tagSet.tags.flatMap((tag) => {
			const categories = tag.categories
				.filter((category) => !category.obsolete && (category.tagType === 'informative' || heldByAll(applicable, category)))
				.map(({ tagSetId, tagType, lacv, name }) => ({ tagSetId, tagType, lacv, name }));
			return categories.length
				? [{ tagSetId: tagSet.id, tagType: tag.tagType, name: tag.name, singleSelection: tag.singleSelection, categories }]
				: [];
		}),
	);

	return { policyId: policy.id, policyName: policy.name, classifications, tags };
};
