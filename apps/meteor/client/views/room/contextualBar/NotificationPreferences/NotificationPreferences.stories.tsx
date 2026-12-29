import type { StoryObj, Meta } from '@storybook/react';
import { action } from 'storybook/actions';

import { contextualbarDecorator, formDecorator } from '../../../../stories/decorators';
import NotificationsPreferences from './NotificationPreferences';

const alerts: [string, string][] = [
	['default', 'Default'],
	['all', 'All_messages'],
	['mentions', 'Mentions'],
	['nothing', 'Nothing'],
];

export default {
	tags: ['visual-regression'],
	component: NotificationsPreferences,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		contextualbarDecorator,
		formDecorator({
			turnOn: true,
			muteGroupMentions: false,
			showCounter: true,
			showMentions: true,
			desktopAlert: 'default',
			desktopSound: 'default',
			mobileAlert: 'default',
			emailAlert: 'default',
		}),
	],
	args: {
		handleClose: action('handleClose'),
		handleSave: action('handleSave'),
		handlePlaySound: action('handlePlaySound'),
		notificationOptions: {
			alerts,
			sounds: [
				['none', 'None'],
				['default', 'Default'],
				['chime', 'Chime'],
			],
		},
	},
} satisfies Meta<typeof NotificationsPreferences>;

export const Default: StoryObj<typeof NotificationsPreferences> = {
	name: 'NotificationsPreferences',
};
