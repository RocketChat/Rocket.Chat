import type { ISecurityLabel, SecurityLabelDetails } from '@rocket.chat/core-typings';

import { displayMarking } from './marking/displayMarking';
import type { DisplayMarkingOptions } from './marking/displayMarking';
import { categoryKey } from './policy/types';
import type { SecurityPolicy } from './policy/types';

/**
 * What a label is made of, named as the SPIF names it: the policy, the classification with its colour and its marking, and the
 * categories of each tag the label uses, in SPIF order. Elements the policy does not define are left out.
 */
export const labelDetails = (
	policy: SecurityPolicy,
	label: ISecurityLabel,
	{ lang }: Pick<DisplayMarkingOptions, 'lang'> = {},
): SecurityLabelDetails => {
	const classification = label.policyId === policy.id ? policy.classificationsByLacv.get(label.classification) : undefined;
	const present = new Set(label.policyId === policy.id ? label.categories.map(categoryKey) : []);
	const tags = policy.tagSets.flatMap((tagSet) =>
		tagSet.tags.flatMap((tag) => {
			const categories = tag.categories.filter((category) => present.has(categoryKey(category))).map(({ name }) => name);
			return categories.length ? [{ name: tag.name, tagType: tag.tagType, categories }] : [];
		}),
	);

	return {
		policyName: policy.name,
		...(policy.version && { policyVersion: policy.version }),
		...(classification && {
			classification: {
				name: classification.name,
				color: classification.color,
				marking: displayMarking(policy, { policyId: policy.id, classification: classification.lacv, categories: [] }, { lang }).text,
			},
		}),
		tags,
	};
};
