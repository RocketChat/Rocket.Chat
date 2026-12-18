import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import NotificationPreferencesWithData from './NotificationPreferencesWithData';

const mockPlay = jest.fn();
const mockCloseTab = jest.fn();
const mockUseRoomSubscription = jest.fn();
const mockUseRoom = jest.fn();
const mockSaveSettings = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useCustomSound: () => ({ play: mockPlay, list: [] }),
	useRoomToolbox: () => ({ closeTab: mockCloseTab }),
	useToastMessageDispatch: () => jest.fn(),
}));

jest.mock('../../contexts/RoomContext', () => ({
	useRoom: () => mockUseRoom(),
	useRoomSubscription: () => mockUseRoomSubscription(),
}));

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	useEndpointMutation: () => ({ mutateAsync: mockSaveSettings }),
}));

const appRoot = (userPreferences?: Record<string, unknown>) =>
	mockAppRoot()
		.withTranslations('en', 'core', {
			Notification_preferences_in_app: 'In-app',
			Notification_preferences_push: 'Push (mobile)',
			Notification_preferences_default_option: 'Default ({{value}})',
			Notification_preferences_group_mentions: '@all and @here mentions',
			Notification_preferences_receive_from: 'Receive notifications from {{roomName}}',
			All_messages: 'All messages',
			Mentions: 'Mentions',
			Notifications: 'Notifications',
			Save: 'Save',
		})
		.withUserPreference('newMessageNotification', userPreferences?.newMessageNotification ?? 'chime')
		.withUserPreference('desktopNotifications', userPreferences?.desktopNotifications ?? 'default')
		.withSetting('Accounts_Default_User_Preferences_desktopNotifications', 'mentions')
		.withSetting('Accounts_AllowEmailNotifications', true)
		.build();

beforeEach(() => {
	mockPlay.mockClear();
	mockSaveSettings.mockClear();
	mockUseRoom.mockReturnValue({ _id: 'GENERAL', t: 'c', name: 'general' });
	mockUseRoomSubscription.mockReturnValue({
		disableNotifications: false,
		muteGroupMentions: false,
		hideUnreadStatus: false,
		hideMentionStatus: false,
		audioNotificationValue: undefined, // desktopSound defaults to 'default'
	});
});

describe('NotificationPreferencesWithData - handlePlaySound', () => {
	it('plays the user newMessageNotification preference when desktopSound is "default"', async () => {
		render(<NotificationPreferencesWithData />, {
			wrapper: appRoot({ newMessageNotification: 'chime' }),
		});

		await userEvent.click(screen.getByRole('button', { name: 'Play' }));

		expect(mockPlay).toHaveBeenCalledWith('chime');
		expect(mockPlay).not.toHaveBeenCalledWith('default');
	});

	it('plays the user preference sound even when it is not the default chime', async () => {
		render(<NotificationPreferencesWithData />, {
			wrapper: appRoot({ newMessageNotification: 'ringtone' }),
		});

		await userEvent.click(screen.getByRole('button', { name: 'Play' }));

		expect(mockPlay).toHaveBeenCalledWith('ringtone');
	});

	it('plays the specific sound directly when desktopSound is not "default"', async () => {
		mockUseRoomSubscription.mockReturnValue({
			disableNotifications: false,
			muteGroupMentions: false,
			hideUnreadStatus: false,
			hideMentionStatus: false,
			audioNotificationValue: 'door',
		});

		render(<NotificationPreferencesWithData />, {
			wrapper: appRoot({ newMessageNotification: 'chime' }),
		});

		await userEvent.click(screen.getByRole('button', { name: 'Play' }));

		expect(mockPlay).toHaveBeenCalledWith('door');
		expect(mockPlay).not.toHaveBeenCalledWith('chime');
	});
});

describe('NotificationPreferencesWithData - form', () => {
	it('hides the per-channel selects while notifications are off', async () => {
		render(<NotificationPreferencesWithData />, { wrapper: appRoot() });

		expect(screen.getByRole('combobox', { name: 'In-app' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('checkbox', { name: 'Notifications' }));

		expect(screen.queryByRole('combobox', { name: 'In-app' })).not.toBeInTheDocument();
		expect(screen.queryByRole('combobox', { name: 'Push (mobile)' })).not.toBeInTheDocument();
	});

	it('describes a switch only while it is on', async () => {
		render(<NotificationPreferencesWithData />, { wrapper: appRoot() });

		const notifications = screen.getByRole('checkbox', { name: 'Notifications' });
		expect(notifications).toHaveAccessibleDescription('Receive notifications from general');

		await userEvent.click(notifications);

		expect(notifications).not.toHaveAccessibleDescription();
		expect(screen.queryByText('Receive notifications from general')).not.toBeInTheDocument();
	});

	it('names the value the default option falls back to', () => {
		render(<NotificationPreferencesWithData />, { wrapper: appRoot({ desktopNotifications: 'default' }) });

		expect(screen.getByRole('combobox', { name: 'In-app' })).toHaveTextContent('Default (Mentions)');
	});

	it('shows an inherited "mentions" as all messages in a direct message', () => {
		mockUseRoom.mockReturnValue({ _id: 'DM', t: 'd' });

		render(<NotificationPreferencesWithData />, { wrapper: appRoot({ desktopNotifications: 'default' }) });

		expect(screen.getByRole('combobox', { name: 'In-app' })).toHaveTextContent('Default (All messages)');
	});

	it('saves the group mentions switch as the inverse of muteGroupMentions', async () => {
		render(<NotificationPreferencesWithData />, { wrapper: appRoot() });

		await userEvent.click(screen.getByRole('checkbox', { name: '@all and @here mentions' }));
		await userEvent.click(screen.getByRole('button', { name: 'Save' }));

		expect(mockSaveSettings).toHaveBeenCalledWith({
			roomId: 'GENERAL',
			notifications: expect.objectContaining({ muteGroupMentions: '1', disableNotifications: '0' }),
		});
	});
});
