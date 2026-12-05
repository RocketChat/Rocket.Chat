import type { IAbacAttributeDefinition, ISecurityClearance, SecurityCategory, SecurityCategoryTagType } from '@rocket.chat/core-typings';

import type { SecurityPolicy } from './policy/types';

/**
 * How an attribute is evaluated: `ordered` is met by the value or any higher one, `allOf` by holding every value
 * asked for, `anyOf` by holding at least one, and `informative` is never evaluated.
 */
export type SpifAttributeRule = 'ordered' | 'allOf' | 'anyOf' | 'informative';

export type SpifAttributeSource =
	| { policyId: string; kind: 'classification' }
	| { policyId: string; kind: 'tag'; tagSetId: string; tagType: SecurityCategoryTagType; tagName: string };

/**
 * An ABAC attribute generated from a SPIF. `values` are in the SPIF's order, lowest first for `ordered`;
 * `lacvs[i]` is the SPIF value behind `values[i]`.
 */
export type SpifAttribute = IAbacAttributeDefinition & {
	name: string;
	rule: SpifAttributeRule;
	source: SpifAttributeSource;
	lacvs: string[];
};

export const CLASSIFICATION_ATTRIBUTE_KEY = 'classification';

const ruleOf = (tagType: SecurityCategoryTagType): SpifAttributeRule => {
	switch (tagType) {
		case 'restrictive':
		case 'enumeratedRestrictive':
			return 'allOf';
		case 'permissive':
		case 'enumeratedPermissive':
			return 'anyOf';
		case 'informative':
			return 'informative';
	}
};

const slug = (name: string): string => {
	const dashed = name
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-');
	return dashed.slice(dashed.startsWith('-') ? 1 : 0, dashed.endsWith('-') ? -1 : undefined);
};

const uniqueIn = (taken: Set<string>, wanted: string): string => {
	let candidate = wanted;
	for (let suffix = 2; taken.has(candidate); suffix++) {
		candidate = `${wanted}-${suffix}`;
	}
	taken.add(candidate);
	return candidate;
};

const uniqueValues = (entries: Array<{ name: string; lacv: string }>): string[] => {
	const repeated = new Set(entries.map(({ name }) => name).filter((name, index, names) => names.indexOf(name) !== index));
	return entries.map(({ name, lacv }) => (repeated.has(name) ? `${name} (${lacv})` : name));
};

/**
 * The ABAC attributes a SPIF defines: one `ordered` attribute for the classifications, then one per category
 * tag, keyed by a slug of the tag name. Keys and values depend only on names and declaration order, so a new
 * version of the same policy keeps the keys and values it did not rename.
 */
export const attributesFromPolicy = (policy: SecurityPolicy): SpifAttribute[] => {
	const keys = new Set<string>([CLASSIFICATION_ATTRIBUTE_KEY]);
	const classifications = [...policy.classifications].sort((a, b) => a.hierarchy - b.hierarchy);
	const classificationAttribute: SpifAttribute = {
		key: CLASSIFICATION_ATTRIBUTE_KEY,
		name: 'Classification',
		rule: 'ordered',
		source: { policyId: policy.id, kind: 'classification' },
		values: uniqueValues(classifications.map(({ name, lacv }) => ({ name, lacv: String(lacv) }))),
		lacvs: classifications.map(({ lacv }) => String(lacv)),
	};

	const tagAttributes = policy.tagSets.flatMap((tagSet) =>
		tagSet.tags.map((tag): SpifAttribute => ({
			key: uniqueIn(keys, slug(tag.name) || `tag-${slug(tagSet.id)}`),
			name: tag.name,
			rule: ruleOf(tag.tagType),
			source: { policyId: policy.id, kind: 'tag', tagSetId: tagSet.id, tagType: tag.tagType, tagName: tag.name },
			values: uniqueValues(tag.categories),
			lacvs: tag.categories.map(({ lacv }) => lacv),
		})),
	);

	return [classificationAttribute, ...tagAttributes];
};

const heldLacvs = (attribute: SpifAttribute, subject: IAbacAttributeDefinition[]): string[] => {
	const held = new Set(subject.filter(({ key }) => key === attribute.key).flatMap(({ values }) => values));
	return attribute.values.flatMap((value, index) => (held.has(value) ? [attribute.lacvs[index]] : []));
};

/**
 * Reads a person's or a room's ABAC attributes as a clearance under the policy: every classification up to the
 * highest one held, plus the categories held in evaluated tags. Without a classification there is no clearance.
 */
export const clearanceFromAttributes = (
	policy: SecurityPolicy,
	subject: IAbacAttributeDefinition[] | undefined,
	attributes: SpifAttribute[] = attributesFromPolicy(policy),
): ISecurityClearance | undefined => {
	if (!subject?.length) {
		return undefined;
	}
	const classificationAttribute = attributes.find(({ source }) => source.kind === 'classification');
	if (!classificationAttribute) {
		return undefined;
	}
	const highest = Math.max(
		-Infinity,
		...heldLacvs(classificationAttribute, subject).map((lacv) => policy.classificationsByLacv.get(Number(lacv))?.hierarchy ?? -Infinity),
	);
	if (highest === -Infinity) {
		return undefined;
	}

	const categories = attributes
		.filter(({ rule, source }) => source.kind === 'tag' && rule !== 'informative')
		.flatMap((attribute): SecurityCategory[] => {
			if (attribute.source.kind !== 'tag') return [];
			const { tagSetId, tagType } = attribute.source;
			return heldLacvs(attribute, subject).map((lacv) => ({ tagSetId, tagType, lacv }));
		});

	return {
		policyId: policy.id,
		classifications: policy.classifications.filter(({ hierarchy }) => hierarchy <= highest).map(({ lacv }) => lacv),
		categories,
	};
};
