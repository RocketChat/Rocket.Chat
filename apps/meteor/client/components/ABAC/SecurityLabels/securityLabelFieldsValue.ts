import type { ISecurityLabel, SecurityLabelOptions } from '@rocket.chat/core-typings';

import { categoryKeyOf } from './categoryKey';

/** The classification select's value while no classification is picked */
export const NO_CLASSIFICATION = 'none';

/**
 * A label as its fields hold it: the classification `lacv`, or {@link NO_CLASSIFICATION}, and the picked category
 * `lacv`s, one list per tag of the options, in the same order.
 */
export type SecurityLabelFieldsValue = {
	classification: string;
	categories: string[][];
};

/**
 * Spreads a label over the fields it can be picked from.
 */
export const toSecurityLabelFieldsValue = (
	label: Pick<ISecurityLabel, 'classification' | 'categories'> | undefined,
	options: SecurityLabelOptions | undefined,
): SecurityLabelFieldsValue => {
	const picked = new Set(label?.categories.map(categoryKeyOf));

	return {
		classification: label ? String(label.classification) : NO_CLASSIFICATION,
		categories: (options?.tags ?? []).map(({ categories }) =>
			categories.filter((category) => picked.has(categoryKeyOf(category))).map(({ lacv }) => lacv),
		),
	};
};

/**
 * The label the fields describe, if they name a classification.
 */
export const toSecurityLabel = (
	{ classification, categories }: SecurityLabelFieldsValue,
	options: SecurityLabelOptions | undefined,
): ISecurityLabel | undefined => {
	if (!options || classification === NO_CLASSIFICATION) {
		return undefined;
	}

	return {
		policyId: options.policyId,
		classification: Number(classification),
		categories: options.tags.flatMap(({ tagSetId, tagType }, index) =>
			(categories[index] ?? []).map((lacv) => ({ tagSetId, tagType, lacv })),
		),
	};
};
