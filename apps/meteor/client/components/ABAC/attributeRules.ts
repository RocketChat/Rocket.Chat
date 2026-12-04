import type { AbacAttributeRule } from '@rocket.chat/core-typings';

/**
 * What each rule asks of members, as the hint under an attribute's values.
 */
export const attributeRuleHints = {
	ordered: 'ABAC_Attribute_Rule_Ordered_Hint',
	anyOf: 'ABAC_Attribute_Rule_Any_Of_Hint',
	allOf: 'ABAC_Attribute_Rule_All_Of_Hint',
	informative: 'ABAC_Attribute_Rule_Informative_Hint',
} as const satisfies Record<AbacAttributeRule, string>;

/**
 * The one value an ordered attribute requires: the highest of `values` in the attribute's order, lowest first.
 */
export const highestOrderedValue = (values: string[], order: string[]): string | undefined =>
	values.reduce<string | undefined>(
		(highest, value) => (highest === undefined || order.indexOf(value) > order.indexOf(highest) ? value : highest),
		undefined,
	);
