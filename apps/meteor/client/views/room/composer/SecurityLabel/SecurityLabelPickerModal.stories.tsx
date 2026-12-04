import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import SecurityLabelPickerModal from './SecurityLabelPickerModal';
import { storyOptions, topSecretIntel } from './storyFixtures';

const meta = {
	component: SecurityLabelPickerModal,
	parameters: { layout: 'fullscreen' },
	args: {
		options: storyOptions,
		onDone: action('onDone'),
		onClose: action('onClose'),
	},
	decorators: [mockAppRoot().withTranslations('en', 'core', en).buildStoryDecorator()],
} satisfies Meta<typeof SecurityLabelPickerModal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const AllSet: Story = {
	args: {
		label: {
			...topSecretIntel,
			categories: [
				...topSecretIntel.categories,
				...storyOptions.tags[1].categories.map(({ tagSetId, tagType, lacv }) => ({ tagSetId, tagType, lacv })),
			],
		},
	},
};
