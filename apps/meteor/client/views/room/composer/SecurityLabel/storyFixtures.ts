import type { SecurityLabelOptions } from '@rocket.chat/core-typings';

const policyId = '2.25.61167118399245373540641464296207614648';
const specialCategory = `${policyId}.4.1`;
const releasableTo = `${policyId}.4.2`;

export const storyMarkings: Record<number, { full: string; short: string; color: string }> = {
	1: { full: 'NS UNCLASSIFIED', short: 'NS-U', color: '#2E7D32' },
	2: { full: 'NS RESTRICTED', short: 'NS-R', color: '#F5B800' },
	3: { full: 'NS CONFIDENTIAL', short: 'NS-C', color: '#1565C0' },
	4: { full: 'NS SECRET', short: 'NS-S', color: '#C62828' },
	5: { full: 'NS TOP SECRET', short: 'NS-TS', color: '#E26D0E' },
};

export const storyOptions: SecurityLabelOptions = {
	policyId,
	policyName: 'NORTH SHIELD',
	classifications: Object.entries(storyMarkings).map(([lacv, { full, color }]) => ({
		lacv: Number(lacv),
		name: full.replace('NS ', ''),
		marking: full,
		color,
	})),
	tags: [
		{
			tagSetId: specialCategory,
			tagType: 'restrictive',
			name: 'Special category',
			singleSelection: false,
			categories: [{ tagSetId: specialCategory, tagType: 'restrictive', lacv: '2', name: 'INTEL' }],
		},
		{
			tagSetId: releasableTo,
			tagType: 'permissive',
			name: 'Releasable to',
			singleSelection: false,
			categories: ['FRA', 'GER', 'USA'].map((name, index) => ({
				tagSetId: releasableTo,
				tagType: 'permissive' as const,
				lacv: String(1001 + index),
				name,
			})),
		},
	],
};

export const topSecretIntel = {
	policyId,
	classification: 5,
	categories: [{ tagSetId: specialCategory, tagType: 'restrictive' as const, lacv: '2' }],
};
