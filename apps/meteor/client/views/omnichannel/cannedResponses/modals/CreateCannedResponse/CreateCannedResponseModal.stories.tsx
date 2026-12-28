import type { IOmnichannelCannedResponse } from '@rocket.chat/core-typings';
import type { Meta } from '@storybook/react';

import { emojiPickerDecorator } from '../../../../../stories/decorators';
import CreateCannedResponseModal from './CreateCannedResponseModal';

export default {
	component: CreateCannedResponseModal,
	decorators: [emojiPickerDecorator],
	parameters: {
		actions: {
			argTypesRegex: '^on.*',
		},
	},
} satisfies Meta<typeof CreateCannedResponseModal>;

export const Default = {};

export const WithMessage = {
	args: {
		cannedResponseData: {
			_id: 'canned-response-1',
			shortcut: 'greeting',
			text: 'Hello {{contact.name}}, how can I help you today?',
			tags: ['support', 'welcome'],
			scope: 'user',
		} as IOmnichannelCannedResponse,
	},
};
