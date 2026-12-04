import type { ISecurityLabel, SecurityCategory, SecurityLabelOptions } from '@rocket.chat/core-typings';

const categoryKey = ({ tagSetId, tagType, lacv }: SecurityCategory) => `${tagSetId}|${tagType}|${lacv}`;
const isPermissive = ({ tagType }: SecurityCategory) => tagType === 'permissive' || tagType === 'enumeratedPermissive';

/**
 * The label a message quoting labelled messages will carry, for the composer to show before the server decides it:
 * the highest classification, every category that restricts or informs, and for each permissive tag only the values
 * all the quoted labels using it allow. Nothing when the quoted labels cannot be combined.
 */
export const combineQuotedLabels = (labels: ISecurityLabel[], options?: SecurityLabelOptions): ISecurityLabel | undefined => {
	const [first] = labels;
	if (!first || labels.some(({ policyId }) => policyId !== first.policyId)) {
		return undefined;
	}

	// A classification the sender may not use ranks above every one they may
	const known = options?.classifications ?? [];
	const rank = (lacv: number) => {
		const index = known.findIndex((classification) => classification.lacv === lacv);
		return index < 0 ? known.length + lacv : index;
	};
	const classification = labels.map((label) => label.classification).reduce((top, lacv) => (rank(lacv) > rank(top) ? lacv : top));

	const kept = new Map<string, SecurityCategory>();
	const permissive = new Map<string, Map<string, SecurityCategory>>();
	for (const label of labels) {
		const tags = new Map<string, Map<string, SecurityCategory>>();
		for (const category of label.categories) {
			if (!isPermissive(category)) {
				kept.set(categoryKey(category), category);
				continue;
			}
			const tag = `${category.tagSetId}|${category.tagType}`;
			tags.set(tag, (tags.get(tag) ?? new Map()).set(categoryKey(category), category));
		}
		for (const [tag, values] of tags) {
			const common = permissive.get(tag);
			permissive.set(tag, common ? new Map([...common].filter(([key]) => values.has(key))) : values);
		}
	}
	if ([...permissive.values()].some((values) => !values.size)) {
		return undefined;
	}

	return {
		policyId: first.policyId,
		classification,
		categories: [...kept.values(), ...[...permissive.values()].flatMap((values) => [...values.values()])],
	};
};
