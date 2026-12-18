import { Box } from '@rocket.chat/fuselage';
import { Contextualbar } from '@rocket.chat/ui-client';
import type { StoryObj, Meta } from '@storybook/react';
import type { ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { action } from 'storybook/actions';

import NotificationsPreferences from './NotificationPreferences';
import type { NotificationPreferencesFormValues } from './NotificationPreferencesForm';

const defaultValues: NotificationPreferencesFormValues = {
	turnOn: true,
	groupMentions: true,
	showCounter: true,
	showMentions: true,
	desktopAlert: 'default',
	desktopSound: 'default',
	mobileAlert: 'default',
	emailAlert: 'default',
};

const FormWrapper = ({ values, children }: { values?: Partial<NotificationPreferencesFormValues>; children: ReactNode }) => {
	const methods = useForm<NotificationPreferencesFormValues>({ defaultValues: { ...defaultValues, ...values } });
	return <FormProvider {...methods}>{children}</FormProvider>;
};

const alertOptions: [string, string][] = [
	['default', 'Default (All messages)'],
	['all', 'All messages'],
	['mentions', 'Mentions'],
	['nothing', 'Nothing'],
];

export default {
	component: NotificationsPreferences,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(fn, { parameters }) => (
			<Box height='100vh'>
				<Contextualbar>
					<FormWrapper values={parameters.formValues}>{fn()}</FormWrapper>
				</Contextualbar>
			</Box>
		),
	],
	args: {
		handleClose: action('handleClose'),
		handleSave: action('handleSave'),
		handlePlaySound: action('handlePlaySound'),
		onOpenAccountPreferences: action('onOpenAccountPreferences'),
		accountPreferencesHref: '/account/preferences',
		roomName: 'general',
		roomKind: 'channel',
		showEmail: true,
		notificationOptions: {
			inApp: alertOptions,
			push: alertOptions,
			email: [['default', 'Default (Mentions)'], ...alertOptions.slice(1)],
			sounds: [
				['none', 'None'],
				['default', 'Default'],
				['chime', 'Chime'],
			],
		},
	},
} satisfies Meta<typeof NotificationsPreferences>;

type Story = StoryObj<typeof NotificationsPreferences>;

export const Default: Story = {
	name: 'NotificationsPreferences',
};

export const NotificationsOff: Story = {
	parameters: { formValues: { turnOn: false } },
};

export const NotMarkedAsUnread: Story = {
	parameters: { formValues: { showCounter: false } },
};

export const DirectMessage: Story = {
	args: {
		roomName: 'rocket.cat',
		roomKind: 'direct',
		notificationOptions: {
			inApp: alertOptions.filter(([value]) => value !== 'mentions'),
			push: alertOptions.filter(([value]) => value !== 'mentions'),
			email: [['default', 'Default (All messages)'], ...alertOptions.slice(1).filter(([value]) => value !== 'mentions')],
			sounds: [
				['none', 'None'],
				['default', 'Default'],
			],
		},
	},
};

export const EmailNotVerified: Story = {
	args: {
		emailError: 'You need to verify your email address to get notifications',
	},
};
