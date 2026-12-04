import { Box } from '@rocket.chat/fuselage';
import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { Contextualbar } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import AbacSecurityLabelsManage from './AbacSecurityLabelsManage';
import { createFakeRoom } from '../../../../../tests/mocks/data';

const policyId = '2.25.61167118399245373540641464296207614648';
const releasableTo = `${policyId}.4.2`;
const specialCategory = `${policyId}.4.1`;

const markings: Record<number, { full: string; short: string; color: string }> = {
	1: { full: 'NS UNCLASSIFIED', short: 'NS-U', color: '#2E7D32' },
	2: { full: 'NS RESTRICTED', short: 'NS-R', color: '#F5B800' },
	3: { full: 'NS CONFIDENTIAL', short: 'NS-C', color: '#1565C0' },
	4: { full: 'NS SECRET', short: 'NS-S', color: '#C62828' },
};

const meta = {
	component: AbacSecurityLabelsManage,
	parameters: { layout: 'fullscreen' },
	args: {
		room: createFakeRoom({ _id: 'rid', t: 'p', name: 'intel-assessments' }),
		onBack: action('onBack'),
		onClose: action('onClose'),
		onSaved: action('onSaved'),
	},
	decorators: [
		mockAppRoot()
			.withTranslations('en', 'core', en)
			.withEndpoint('GET', '/v1/abac/rooms/:rid/security-labels/options', () => ({
				options: {
					policyId,
					policyName: 'NORTH SHIELD',
					classifications: Object.entries(markings).map(([lacv, { full, color }]) => ({
						lacv: Number(lacv),
						name: full.replace('NS ', ''),
						marking: full,
						color,
					})),
					tags: [
						{
							tagSetId: specialCategory,
							tagType: 'restrictive' as const,
							name: 'Special category',
							singleSelection: false,
							categories: [{ tagSetId: specialCategory, tagType: 'restrictive' as const, lacv: '2', name: 'INTEL' }],
						},
						{
							tagSetId: releasableTo,
							tagType: 'permissive' as const,
							name: 'Releasable to',
							singleSelection: false,
							categories: [
								{ tagSetId: releasableTo, tagType: 'permissive' as const, lacv: '1001', name: 'NSO' },
								{ tagSetId: releasableTo, tagType: 'permissive' as const, lacv: '1002', name: 'PARTNERS' },
							],
						},
					],
				},
			}))
			.withEndpoint('POST', '/v1/abac/security-labels/describe', ({ label }) => {
				const { full, short, color } = markings[label.classification];
				return {
					valid: true,
					marking: { text: full, fgcolor: 'black', bgcolor: color },
					portionMarking: { text: short, fgcolor: 'black', bgcolor: color },
					details: { policyName: 'NORTH SHIELD', tags: [] },
				};
			})
			.withEndpoint('POST', '/v1/abac/rooms/:rid/security-labels', () => null)
			.buildStoryDecorator(),
		(fn) => (
			<Box height='100vh'>
				<Contextualbar>{fn()}</Contextualbar>
			</Box>
		),
	],
} satisfies Meta<typeof AbacSecurityLabelsManage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Disabled: Story = {};

export const EnabledWithoutDefault: Story = {
	args: { room: createFakeRoom({ _id: 'rid', t: 'p', securityLabels: { enabled: true } }) },
};

export const EnabledWithDefault: Story = {
	args: {
		room: createFakeRoom({
			_id: 'rid',
			t: 'p',
			securityLabels: {
				enabled: true,
				defaultLabel: {
					policyId,
					classification: 2,
					categories: [
						{ tagSetId: releasableTo, tagType: 'permissive' as const, lacv: '1001' },
						{ tagSetId: releasableTo, tagType: 'permissive' as const, lacv: '1002' },
					],
				},
			},
		}),
	},
};
