import type { IRoomSecurityLabels, ISecurityLabel, SecurityLabelOptions } from '@rocket.chat/core-typings';

import { categoryKeyOf } from '../../../../components/ABAC/SecurityLabels';

/** The classification select's value when the room has no default label */
export const NO_DEFAULT = 'none';

export type SecurityLabelsFormData = {
	enabled: boolean;
	/** The default label's classification `lacv`, or {@link NO_DEFAULT} */
	classification: string;
	/** The picked category `lacv`s, one list per tag of the options, in the same order */
	categories: string[][];
};

/**
 * The form's starting values: the room's settings, with the default label spread over the tags it can be picked from.
 */
export const toSecurityLabelsFormData = (
	settings: IRoomSecurityLabels | undefined,
	options: SecurityLabelOptions | undefined,
): SecurityLabelsFormData => {
	const defaultLabel = settings?.defaultLabel;
	const picked = new Set(defaultLabel?.categories.map(categoryKeyOf));

	return {
		enabled: Boolean(settings?.enabled),
		classification: defaultLabel ? String(defaultLabel.classification) : NO_DEFAULT,
		categories: (options?.tags ?? []).map(({ categories }) =>
			categories.filter((category) => picked.has(categoryKeyOf(category))).map(({ lacv }) => lacv),
		),
	};
};

/**
 * The default label the form describes, if it names a classification.
 */
export const toDefaultLabel = (
	{ classification, categories }: Pick<SecurityLabelsFormData, 'classification' | 'categories'>,
	options: SecurityLabelOptions | undefined,
): ISecurityLabel | undefined => {
	if (!options || classification === NO_DEFAULT) {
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
