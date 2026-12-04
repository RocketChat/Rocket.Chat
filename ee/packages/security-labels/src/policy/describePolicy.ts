import type { AbacSecurityPolicyDescription } from '@rocket.chat/core-typings';

import type { Markings, SecurityPolicy } from './types';
import { displayMarking } from '../marking/displayMarking';

const allMarkings = (policy: SecurityPolicy): Markings[] => {
	const tags = policy.tagSets.flatMap(({ tags }) => tags);
	return [
		policy.markings,
		...policy.classifications.map(({ markings }) => markings),
		...tags.map(({ markings }) => markings),
		...tags.flatMap(({ categories }) => categories.map(({ markings }) => markings)),
	];
};

/**
 * What an administrator reads about a policy before activating it and while it is active: each classification
 * with its markings, each category tag with its rule and number of values, and the languages and forms the
 * markings come in.
 */
export const describePolicy = (policy: SecurityPolicy): AbacSecurityPolicyDescription => {
	const markings = allMarkings(policy);
	const languages = [...new Set(markings.flatMap((byLanguage) => [...byLanguage.keys()]).filter(Boolean))];
	const phrases = markings.flatMap((byLanguage) => [...byLanguage.values()].flatMap(({ phrases }) => phrases));
	const lang = languages.includes('en') ? 'en' : (languages[0] ?? '');

	return {
		classifications: [...policy.classifications]
			.sort((a, b) => a.hierarchy - b.hierarchy)
			.map((classification) => {
				const label = { policyId: policy.id, classification: classification.lacv, categories: [] };
				return {
					lacv: classification.lacv,
					name: classification.name,
					marking: displayMarking(policy, label, { lang }).text,
					shortMarking: displayMarking(policy, label, { lang, location: 'portion' }).text,
					color: classification.color,
				};
			}),
		categories: policy.tagSets.flatMap(({ tags }) =>
			tags.map(({ name, tagType, categories }) => ({ name, tagType, values: categories.length })),
		),
		markingLanguages: languages,
		markingForms: [
			...(phrases.some(({ locations }) => !locations || locations.some((location) => location !== 'portion')) ? ['full' as const] : []),
			...(phrases.some(({ locations }) => locations?.includes('portion')) ? ['short' as const] : []),
		],
	};
};
