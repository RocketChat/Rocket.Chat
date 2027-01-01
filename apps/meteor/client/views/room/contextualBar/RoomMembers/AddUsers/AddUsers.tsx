import type { IRoom } from '@rocket.chat/core-typings';
import { isRoomFederated, isRoomNativeFederated, isRoomXMPPHostedMuc } from '@rocket.chat/core-typings';
import { Field, FieldError, FieldLabel, Button, ButtonGroup, FieldGroup } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import {
	ContextualbarHeader,
	ContextualbarBack,
	ContextualbarTitle,
	ContextualbarClose,
	ContextualbarScrollableContent,
	ContextualbarFooter,
	ContextualbarDialog,
} from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useSetModal, useEndpoint, useRoomToolbox } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { Controller, useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import UserAutoCompleteMultiple from '../../../../../components/UserAutoCompleteMultiple';
import { roomsQueryKeys } from '../../../../../lib/queryKeys';
import { useRoom } from '../../../contexts/RoomContext';
import { useAddMatrixUsers } from './AddMatrixUsers/useAddMatrixUsers';
import BannedUsersUnbanModal from './BannedUsersUnbanModal';

// The server's default upper limit for `count`; larger pages mean fewer requests against the API rate limit.
const BANNED_USERS_PAGE_SIZE = 100;

const hasExternalUsers = (users: string[]): boolean => users.some((user) => user.startsWith('@'));

export type AddUsersProps = {
	rid: IRoom['_id'];
	onClickBack: () => void;
	reload: () => void;
};

const AddUsers = ({ rid, onClickBack, reload }: AddUsersProps) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const room = useRoom();
	const usersFieldId = useId();
	const roomIsFederated = isRoomFederated(room);
	// we are dropping the non native federation for now
	const isFederationBlocked = room && !isRoomNativeFederated(room);
	const isFederated = roomIsFederated && !isFederationBlocked;
	const isXmppHostedMuc = isRoomXMPPHostedMuc(room);

	const setModal = useSetModal();
	const queryClient = useQueryClient();
	const { closeTab } = useRoomToolbox();
	const inviteToChannel = useEndpoint('POST', '/v1/channels.invite');
	const inviteToGroup = useEndpoint('POST', '/v1/groups.invite');
	const getBannedUsers = useEndpoint('GET', '/v1/rooms.bannedUsers');
	const unbanUser = useEndpoint('POST', '/v1/rooms.unbanUser');

	const { handleSubmit, control, getValues } = useForm({ defaultValues: { users: [] } });
	const { isDirty, isSubmitting, errors } = useFormState({ control });

	// Finds which of the given users are banned from the room, however many bans the room has.
	const findBannedUsers = useStableCallback(async (users: string[]) => {
		const wanted = new Set(users);
		const found = new Set<string>();
		let offset = 0;

		while (found.size < wanted.size) {
			const { bannedUsers, total } = await getBannedUsers({ roomId: rid, offset, count: BANNED_USERS_PAGE_SIZE });
			for (const { username } of bannedUsers) {
				if (wanted.has(username)) {
					found.add(username);
				}
			}
			offset += bannedUsers.length;

			if (bannedUsers.length === 0 || offset >= total) {
				break;
			}
		}

		return users.filter((username) => found.has(username));
	});

	const handleSave = useStableCallback(async ({ users, unbanConfirmed }: { users: string[]; unbanConfirmed?: boolean }) => {
		if (unbanConfirmed) {
			const usersToUnban = await findBannedUsers(users);

			if (usersToUnban.length) {
				await Promise.all(usersToUnban.map((username) => unbanUser({ roomId: rid, username })));
			}
		}
		await Promise.all(
			users.map((username) => (room.t === 'c' ? inviteToChannel({ roomId: rid, username }) : inviteToGroup({ roomId: rid, username }))),
		);
		dispatchToastMessage({ type: 'success', message: t(roomIsFederated && !isFederationBlocked ? 'Users_invited' : 'Users_added') });
		void queryClient.invalidateQueries({ queryKey: roomsQueryKeys.isMember(rid) });
		onClickBack();
		reload();
	});

	const handleSaveWithBannedCheck = useStableCallback(async ({ users }: { users: string[] }) => {
		try {
			await handleSave({ users });
		} catch (error: any) {
			if (error.errorType === 'error-user-is-banned') {
				let usersToUnban: string[];
				try {
					usersToUnban = await findBannedUsers(users);
				} catch (lookupError) {
					dispatchToastMessage({ type: 'error', message: lookupError });
					return;
				}

				if (usersToUnban.length) {
					const unbanned = new Set<string>();

					setModal(
						<BannedUsersUnbanModal
							onClose={() => setModal(null)}
							onConfirm={async () => {
								await Promise.all(
									usersToUnban
										.filter((username) => !unbanned.has(username))
										.map(async (username) => {
											await unbanUser({ roomId: rid, username });
											unbanned.add(username);
										}),
								);
								await Promise.all(
									users.map((username) =>
										room.t === 'c' ? inviteToChannel({ roomId: rid, username }) : inviteToGroup({ roomId: rid, username }),
									),
								);
								setModal(null);
								dispatchToastMessage({
									type: 'success',
									message: t(roomIsFederated && !isFederationBlocked ? 'Users_invited' : 'Users_added'),
								});
								void queryClient.invalidateQueries({ queryKey: roomsQueryKeys.isMember(rid) });
								onClickBack();
								reload();
							}}
						/>,
					);
					return;
				}
			}
			dispatchToastMessage({ type: 'error', message: error as Error });
		}
	});

	const addClickHandler = useAddMatrixUsers();

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				{onClickBack && <ContextualbarBack onClick={onClickBack} />}
				<ContextualbarTitle>{t('Add_users')}</ContextualbarTitle>
				{closeTab && <ContextualbarClose onClick={closeTab} />}
			</ContextualbarHeader>
			<ContextualbarScrollableContent>
				<FieldGroup>
					<Field>
						<FieldLabel>{t('Choose_users')}</FieldLabel>
						<Controller
							name='users'
							control={control}
							rules={{
								validate: (users) => !isFederated && (!hasExternalUsers(users) || t('You_cannot_add_external_users_to_non_federated_room')),
							}}
							render={({ field }) => (
								<UserAutoCompleteMultiple
									federated={isFederated}
									xmpp={isXmppHostedMuc}
									placeholder={t('Choose_users')}
									aria-describedby={`${usersFieldId}-error`}
									{...field}
								/>
							)}
						/>
						{errors.users && (
							<FieldError role='alert' id={`${usersFieldId}-error`}>
								{errors.users.message}
							</FieldError>
						)}
					</Field>
				</FieldGroup>
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					{roomIsFederated ? (
						!isFederationBlocked && (
							<Button
								variant='primary'
								disabled={addClickHandler.isPending || !isDirty}
								onClick={() =>
									addClickHandler.mutate({
										users: getValues('users'),
										handleSave,
									})
								}
							>
								{t('Add_users')}
							</Button>
						)
					) : (
						<Button variant='primary' loading={isSubmitting} disabled={!isDirty} onClick={handleSubmit(handleSaveWithBannedCheck)}>
							{t('Add_users')}
						</Button>
					)}
				</ButtonGroup>
			</ContextualbarFooter>
		</ContextualbarDialog>
	);
};

export default AddUsers;
