import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import {
	MessageComposer,
	MessageComposerAction,
	MessageComposerActionsDivider,
	MessageComposerInput,
	MessageComposerToolbar,
	MessageComposerToolbarActions,
	MessageComposerToolbarSubmit,
} from '@rocket.chat/ui-composer';
import type { Meta, StoryObj } from '@storybook/react';

import ComposerSecurityLabel from './ComposerSecurityLabel';
import ComposerSecurityLabelHint from './ComposerSecurityLabelHint';
import { storyMarkings, storyOptions, topSecretIntel } from './storyFixtures';

const meta = {
	component: ComposerSecurityLabel,
	args: {
		rid: 'rid',
		state: { offered: true, chosen: false, missing: true, options: storyOptions },
	},
	decorators: [
		(Story, { args }) => (
			<>
				<MessageComposer>
					<MessageComposerInput placeholder='Message #intel-assessments' />
					<MessageComposerToolbar>
						<MessageComposerToolbarActions>
							<MessageComposerAction icon='emoji' title='Emoji' />
							<MessageComposerActionsDivider />
							<MessageComposerAction icon='bold' title='Bold' />
							<MessageComposerAction icon='italic' title='Italic' />
							<MessageComposerAction icon='strike' title='Strike' />
							<MessageComposerAction icon='code' title='Inline code' />
							<MessageComposerAction icon='multiline' title='Multi line' />
							<MessageComposerActionsDivider />
							<MessageComposerAction icon='video' title='Video message' />
							<MessageComposerAction icon='mic' title='Audio message' />
							<MessageComposerAction icon='clip' title='File' />
							<MessageComposerAction icon='plus' title='More' />
						</MessageComposerToolbarActions>
						<MessageComposerToolbarSubmit>
							<Story />
							<MessageComposerAction aria-label='Send' icon='send' disabled />
						</MessageComposerToolbarSubmit>
					</MessageComposerToolbar>
				</MessageComposer>
				{args.state.missing && <ComposerSecurityLabelHint />}
			</>
		),
		mockAppRoot()
			.withTranslations('en', 'core', en)
			.withEndpoint('POST', '/v1/abac/security-labels/describe', ({ label }) => {
				const { full, short, color } = storyMarkings[label.classification];
				const categories = label.categories.length ? ' • INTEL' : '';
				return {
					valid: true,
					marking: { text: `${full}${categories}`, fgcolor: 'white', bgcolor: color },
					portionMarking: { text: `${short}${categories}`, fgcolor: 'white', bgcolor: color },
					details: { policyName: 'NORTH SHIELD', tags: [] },
				};
			})
			.buildStoryDecorator(),
	],
} satisfies Meta<typeof ComposerSecurityLabel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SelectLabel: Story = {};

export const LabelSelected: Story = {
	args: { state: { offered: true, chosen: true, missing: false, label: topSecretIntel, options: storyOptions } },
};

export const LockedByQuote: Story = {
	args: { state: { offered: true, chosen: false, missing: false, label: topSecretIntel, options: storyOptions, locked: 'quote' } },
};

export const LockedWhileEditing: Story = {
	args: {
		state: {
			offered: true,
			chosen: false,
			missing: false,
			label: { ...topSecretIntel, classification: 2, categories: [] },
			options: storyOptions,
			locked: 'edit',
		},
	},
};
