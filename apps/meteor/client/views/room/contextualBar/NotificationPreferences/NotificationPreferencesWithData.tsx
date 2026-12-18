import type { IRoom } from '@rocket.chat/core-typings';
import type { SelectOption } from '@rocket.chat/fuselage';
import { useEndpointMutation } from '@rocket.chat/ui-client';
import {
	useCustomSound,
	useRouter,
	useSetting,
	useToastMessageDispatch,
	useRoomToolbox,
	useUser,
	useUserPreference,
} from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import NotificationPreferences from './NotificationPreferences';
import type { NotificationPreferencesFormValues, NotificationPreferencesRoomKind } from './NotificationPreferencesForm';

type AlertValue = 'all' | 'mentions' | 'nothing';

const alertLabels = {
	all: 'All_messages',
	mentions: 'Mentions',
	nothing: 'Nothing',
} as const;

const accountPreferencesPath = '/account/preferences';

const getRoomKind = (room: IRoom): NotificationPreferencesRoomKind => {
	if (room.t === 'd') {
		return 'direct';
	}
	if (room.teamMain) {
		return 'team';
	}
	if (room.prid) {
		return 'discussion';
	}
	return 'channel';
};

const isAlertValue = (value: unknown): value is AlertValue => typeof value === 'string' && value in alertLabels;

const NotificationPreferencesWithData = () => {
	const { t } = useTranslation();
	const room = useRoom();
	const subscription = useRoomSubscription();
	const user = useUser();
	const router = useRouter();
	const { closeTab } = useRoomToolbox();
	const customSound = useCustomSound();
	const dispatchToastMessage = useToastMessageDispatch();
	const newMessageNotificationPreference = useUserPreference<string>('newMessageNotification', 'chime') as string;

	const workspaceDesktopDefault = useSetting('Accounts_Default_User_Preferences_desktopNotifications', '');
	const workspacePushDefault = useSetting('Accounts_Default_User_Preferences_pushNotifications', '');
	const workspaceEmailDefault = useSetting('Accounts_Default_User_Preferences_emailNotificationMode', '');
	const userDesktopPreference = useUserPreference<string>('desktopNotifications');
	const userPushPreference = useUserPreference<string>('pushNotifications');
	const userEmailPreference = useUserPreference<string>('emailNotificationMode');
	const allowEmailNotifications = useSetting('Accounts_AllowEmailNotifications', true);

	const roomKind = getRoomKind(room);
	const isDirect = roomKind === 'direct';
	const roomName = subscription?.fname || subscription?.name || room.fname || room.name || '';
	const isEmailVerified = Boolean(user?.emails?.some(({ verified }) => verified));

	const { mutateAsync: saveSettings } = useEndpointMutation('POST', '/v1/rooms.saveNotification', {
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('Room_updated_successfully') });
		},
	});

	// In a direct message every message reaches the user directly, so "mentions" behaves as "all messages".
	const asShownInRoom = (value: AlertValue): AlertValue => (isDirect && value === 'mentions' ? 'all' : value);

	const resolveInherited = (userPreference: string | undefined, workspaceDefault: string | undefined): AlertValue | undefined => {
		const value = userPreference && userPreference !== 'default' ? userPreference : workspaceDefault;
		return isAlertValue(value) ? asShownInRoom(value) : undefined;
	};

	const buildAlertOptions = (inherited: AlertValue | undefined): SelectOption[] => [
		['default', inherited ? t('Notification_preferences_default_option', { value: t(alertLabels[inherited]) }) : t('Default')],
		['all', t('All_messages')],
		...(isDirect ? [] : ([['mentions', t('Mentions')]] as SelectOption[])),
		['nothing', t('Nothing')],
	];

	const customSoundOptions: SelectOption[] = customSound.list?.map((value) => [value._id, value.name]) ?? [];

	const notificationOptions = {
		inApp: buildAlertOptions(resolveInherited(userDesktopPreference, workspaceDesktopDefault)),
		push: buildAlertOptions(resolveInherited(userPushPreference, workspacePushDefault)),
		email: buildAlertOptions(resolveInherited(userEmailPreference, workspaceEmailDefault)),
		sounds: [['none', t('None')], ['default', t('Default')], ...customSoundOptions] as SelectOption[],
	};

	const roomValue = (origin: string | undefined, value: string | undefined): string =>
		origin === 'subscription' && isAlertValue(value) ? asShownInRoom(value) : 'default';

	const methods = useForm<NotificationPreferencesFormValues>({
		defaultValues: {
			turnOn: !subscription?.disableNotifications,
			groupMentions: !subscription?.muteGroupMentions,
			showCounter: !subscription?.hideUnreadStatus,
			showMentions: !subscription?.hideMentionStatus,
			desktopAlert: roomValue(subscription?.desktopPrefOrigin, subscription?.desktopNotifications),
			desktopSound: subscription?.audioNotificationValue || 'default',
			mobileAlert: roomValue(subscription?.mobilePrefOrigin, subscription?.mobilePushNotifications),
			emailAlert: roomValue(subscription?.emailPrefOrigin, subscription?.emailNotifications),
		},
	});

	const desktopSound = useWatch({ control: methods.control, name: 'desktopSound' });

	const handlePlaySound = (): void => {
		customSound.play(desktopSound === 'default' ? newMessageNotificationPreference : desktopSound);
	};

	const handleSave = methods.handleSubmit(
		async ({ turnOn, groupMentions, showCounter, showMentions, desktopAlert, desktopSound, mobileAlert, emailAlert }) => {
			const notifications = {
				disableNotifications: turnOn ? '0' : '1',
				muteGroupMentions: groupMentions ? '0' : '1',
				hideUnreadStatus: showCounter ? '0' : '1',
				hideMentionStatus: showMentions ? '0' : '1',
				desktopNotifications: desktopAlert,
				audioNotificationValue: desktopSound,
				mobilePushNotifications: mobileAlert,
				emailNotifications: emailAlert,
			};

			await saveSettings({
				roomId: room._id,
				notifications,
			});
			methods.reset({ turnOn, groupMentions, showCounter, showMentions, desktopAlert, desktopSound, mobileAlert, emailAlert });
		},
	);

	return (
		<FormProvider {...methods}>
			<NotificationPreferences
				handleClose={closeTab}
				handleSave={handleSave}
				handlePlaySound={handlePlaySound}
				notificationOptions={notificationOptions}
				roomName={roomName}
				roomKind={roomKind}
				showEmail={allowEmailNotifications}
				emailError={isEmailVerified ? undefined : t('You_need_to_verifiy_your_email_address_to_get_notications')}
				accountPreferencesHref={router.buildRoutePath(accountPreferencesPath)}
				onOpenAccountPreferences={() => router.navigate(accountPreferencesPath)}
			/>
		</FormProvider>
	);
};

export default memo(NotificationPreferencesWithData);
