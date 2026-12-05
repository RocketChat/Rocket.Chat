export type AbacCreationAttributes = Record<string, string[]>;

const ATTRIBUTE_KEY_PATTERN = '^[A-Za-z0-9_-]+$';

/**
 * An attribute value: the characters of a key, plus the inner spaces a security policy or directory uses, as in "TOP SECRET".
 */
export const ABAC_ATTRIBUTE_VALUE_PATTERN = '^[A-Za-z0-9_-](?:[A-Za-z0-9_ -]*[A-Za-z0-9_-])?$';

export const abacCreationAttributesSchema = {
	type: 'object',
	propertyNames: { type: 'string', pattern: ATTRIBUTE_KEY_PATTERN },
	minProperties: 1,
	maxProperties: 10,
	additionalProperties: {
		type: 'array',
		items: { type: 'string', minLength: 1, pattern: ABAC_ATTRIBUTE_VALUE_PATTERN },
		minItems: 1,
		maxItems: 10,
		uniqueItems: true,
	},
} as const;
