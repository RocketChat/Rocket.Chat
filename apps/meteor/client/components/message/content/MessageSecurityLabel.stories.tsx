import type { IMessage, ISecurityLabel } from '@rocket.chat/core-typings';
import { MessageBody } from '@rocket.chat/fuselage';
import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';

import MessageSecurityLabel from './MessageSecurityLabel';
import { storyMarkings, topSecretIntel } from '../../../views/room/composer/SecurityLabel/storyFixtures';
import { SecurityLabelLead } from '../../ABAC/SecurityLabels';

const sender = { _id: 'elena', username: 'elena.fischer', name: 'Elena Fischer' };

const labelled = (label: ISecurityLabel): Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'u'> => ({
	u: sender,
	securityLabel: label,
	securityLabelMeta: { source: 'sender', appliedBy: sender, appliedAt: new Date('2026-12-04T09:52:00Z') },
});

type MessageSecurityLabelStoryArgs = {
	message: Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'u'>;
	text: string;
};

const MessageSecurityLabelStory = ({ message, text }: MessageSecurityLabelStoryArgs) => (
	<MessageBody>
		<SecurityLabelLead>
			<MessageSecurityLabel message={message} />
		</SecurityLabelLead>
		{text}
	</MessageBody>
);

const root = (display: 'short' | 'full') =>
	mockAppRoot()
		.withTranslations('en', 'core', en)
		.withSetting('ABAC_Security_Labels_Display', display)
		.withEndpoint('POST', '/v1/abac/security-labels/describe', ({ label }) => {
			const { full, short, color } = storyMarkings[label.classification];
			const categories = label.categories.length ? ' • INTEL' : '';
			return {
				valid: true,
				marking: { text: `${full}${categories}`, fgcolor: 'white', bgcolor: color },
				portionMarking: { text: `${short}${categories}`, fgcolor: 'white', bgcolor: color },
				details: {
					policyName: 'NORTH SHIELD coalition policy',
					policyVersion: '3',
					classification: { name: full.replace('NS ', ''), marking: full, color },
					tags: label.categories.length ? [{ name: 'Special category', tagType: 'restrictive' as const, categories: ['INTEL'] }] : [],
				},
			};
		})
		.buildStoryDecorator();

const longText =
	'Source confirms movement near the crossing overnight. Two vehicles, no markings, heading east along route Kestrel. Cross-checking with the satellite pass from 11:40 before we brief the coalition partners. Full assessment will be in the INTEL folder by 13:00.';

const meta = {
	component: MessageSecurityLabelStory,
	parameters: { layout: 'padded' },
	args: { message: labelled({ ...topSecretIntel, classification: 4 }), text: longText },
	decorators: [root('short')],
} satisfies Meta<typeof MessageSecurityLabelStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ShortMarking: Story = {};

export const FullMarking: Story = {
	decorators: [root('full')],
};

export const NoLabel: Story = {
	args: { message: { u: sender }, text: 'Source report on the northern crossing is in the INTEL folder.' },
};
