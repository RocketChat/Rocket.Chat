import type { SelectOption } from '@rocket.chat/fuselage';
import { Divider, Field, FieldGroup, FieldHint, FieldLink, IconButton } from '@rocket.chat/fuselage';
import type { MouseEvent } from 'react';
import { useFormContext, Controller, useWatch } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';

import NotificationPreference from './components/NotificationPreference';
import NotificationToggle from './components/NotificationToggle';

export type NotificationPreferencesRoomKind = 'channel' | 'team' | 'discussion' | 'direct';

export type NotificationPreferencesFormValues = {
	turnOn: boolean;
	groupMentions: boolean;
	showCounter: boolean;
	showMentions: boolean;
	desktopAlert: string;
	desktopSound: string;
	mobileAlert: string;
	emailAlert: string;
};

export type NotificationPreferencesFormProps = {
	roomName: string;
	roomKind: NotificationPreferencesRoomKind;
	notificationOptions: {
		inApp: SelectOption[];
		push: SelectOption[];
		email: SelectOption[];
		sounds: SelectOption[];
	};
	showEmail: boolean;
	emailError?: string;
	accountPreferencesHref: string;
	onOpenAccountPreferences: () => void;
	handlePlaySound: () => void;
};

const NotificationPreferencesForm = ({
	roomName,
	roomKind,
	notificationOptions,
	showEmail,
	emailError,
	accountPreferencesHref,
	onOpenAccountPreferences,
	handlePlaySound,
}: NotificationPreferencesFormProps) => {
	const { t } = useTranslation();
	const { control } = useFormContext<NotificationPreferencesFormValues>();

	const { turnOn, showCounter } = useWatch({ control });

	const handleAccountPreferencesClick = (event: MouseEvent<HTMLAnchorElement>) => {
		event.preventDefault();
		onOpenAccountPreferences();
	};

	return (
		<>
			<FieldGroup>
				<Controller
					control={control}
					name='turnOn'
					render={({ field: { value, onChange } }) => (
						<NotificationToggle
							label={t('Notifications')}
							description={t('Notification_preferences_receive_from', { roomName })}
							onChange={onChange}
							checked={value}
						/>
					)}
				/>
				{turnOn && (
					<>
						<Controller
							control={control}
							name='desktopAlert'
							render={({ field: { value, onChange } }) => (
								<NotificationPreference
									label={t('Notification_preferences_in_app')}
									hint={t('Notification_preferences_in_app_hint')}
									options={notificationOptions.inApp}
									optionValue={value}
									onChange={onChange}
								/>
							)}
						/>
						<Controller
							control={control}
							name='desktopSound'
							render={({ field: { value, onChange } }) => (
								<NotificationPreference
									label={t('Sound')}
									hint={t('Notification_preferences_sound_hint')}
									options={notificationOptions.sounds}
									optionValue={value}
									onChange={onChange}
								>
									<IconButton icon='play' onClick={handlePlaySound} aria-label={t('Play')} />
								</NotificationPreference>
							)}
						/>
						<Controller
							control={control}
							name='mobileAlert'
							render={({ field: { value, onChange } }) => (
								<NotificationPreference
									label={t('Notification_preferences_push')}
									hint={t('Notification_preferences_push_hint')}
									options={notificationOptions.push}
									optionValue={value}
									onChange={onChange}
								/>
							)}
						/>
						{showEmail && (
							<Controller
								control={control}
								name='emailAlert'
								render={({ field: { value, onChange } }) => (
									<NotificationPreference
										label={t('Email')}
										hint={t('Notification_preferences_email_hint')}
										error={emailError}
										options={notificationOptions.email}
										optionValue={value}
										onChange={onChange}
									/>
								)}
							/>
						)}
						<Controller
							control={control}
							name='groupMentions'
							render={({ field: { value, onChange } }) => (
								<NotificationToggle
									label={t('Notification_preferences_group_mentions')}
									description={t('Notification_preferences_group_mentions_hint')}
									onChange={onChange}
									checked={value}
								/>
							)}
						/>
					</>
				)}
			</FieldGroup>
			<Divider />
			<FieldGroup>
				<Controller
					control={control}
					name='showCounter'
					render={({ field: { value, onChange } }) => (
						<NotificationToggle
							label={t('Show_counter')}
							description={t('Notification_preferences_mark_unread_hint', { context: roomKind })}
							onChange={onChange}
							checked={value}
						/>
					)}
				/>
				{!showCounter && (
					<Controller
						control={control}
						name='showMentions'
						render={({ field: { value, onChange } }) => (
							<NotificationToggle
								label={t('Show_mentions')}
								description={t('Notification_preferences_mention_badge_hint')}
								onChange={onChange}
								checked={value}
							/>
						)}
					/>
				)}
			</FieldGroup>
			<Divider />
			<Field>
				<FieldHint>
					<Trans
						i18nKey='Notification_preferences_scope_note'
						context={roomKind}
						components={{ a: <FieldLink href={accountPreferencesHref} onClick={handleAccountPreferencesClick} /> }}
					/>
				</FieldHint>
			</Field>
		</>
	);
};

export default NotificationPreferencesForm;
