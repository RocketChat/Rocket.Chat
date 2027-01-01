import { Apps, AppEvents } from '@rocket.chat/apps';
import { api, ClientSafeError, Room } from '@rocket.chat/core-services';
import { isUserFederated, type IUser } from '@rocket.chat/core-typings';
import {
	CalendarEvent,
	ExchangeCalendarSyncState,
	Integrations,
	LivechatVisitors,
	LivechatDepartmentAgents,
	Messages,
	Rooms,
	Users,
	ReadReceipts,
	ReadReceiptsArchive,
	LivechatUnitMonitors,
	ModerationReports,
} from '@rocket.chat/models';

import { deleteUserContacts } from '../../../ee/server/lib/contacts/deleteUserContacts';
import { settings } from '../../settings';
import { callbacks } from '../callbacks';
import { i18n } from '../i18n';
import { FileUpload } from '../media/file-upload';
import {
	notifyOnRoomChangedById,
	notifyOnIntegrationChangedByUserId,
	notifyOnIntegrationChangedByChannels,
	notifyOnLivechatDepartmentAgentChanged,
	notifyOnUserChange,
} from '../notifyListener';
import { closeOmnichannelConversations } from '../omnichannel/closeOmnichannelConversations';
import { getSubscribedRoomsForUserWithDetails, shouldRemoveOrChangeOwner } from '../rooms/getRoomsWithSingleOwner';
import { relinquishRoomOwnerships } from '../rooms/relinquishRoomOwnerships';
import { updateGroupDMsName } from '../rooms/updateGroupDMsName';
import { getUserSingleOwnedRooms } from './getUserSingleOwnedRooms';

async function deleteUserMessagesAndFiles(userId: string, deletedBy?: IUser['_id']): Promise<void> {
	const store = FileUpload.getStore('Uploads');
	const cursor = Messages.findFilesByUserId(userId);

	for await (const { file, files } of cursor) {
		const fileIds = files?.map(({ _id }) => _id) || [];
		for (const fileId of fileIds) {
			if (fileId) {
				await store.deleteById(fileId);
			}
		}

		if (file?._id && !fileIds.includes(file._id)) {
			await store.deleteById(file._id);
		}
	}

	await Messages.removeByUserId(userId);
	await ReadReceipts.removeByUserId(userId);
	await ReadReceiptsArchive.removeByUserId(userId);

	await ModerationReports.hideMessageReportsByUserId(
		userId,
		deletedBy || userId,
		deletedBy === userId ? 'user deleted own account' : 'user account deleted',
		'DELETE_USER',
	);
}

export async function deleteUser(userId: string, confirmRelinquish = false, deletedBy?: IUser['_id']): Promise<{ deletedRooms: string[] }> {
	if (userId === 'rocket.cat') {
		throw new ClientSafeError('error-action-not-allowed', 'Deleting the rocket.cat user is not allowed', {
			method: 'deleteUser',
			action: 'Delete_user',
		});
	}

	const user = await Users.findOneById(userId, { projection: { services: 0 } });

	if (!user) {
		return { deletedRooms: [] };
	}

	if (isUserFederated(user)) {
		throw new ClientSafeError('error-not-allowed', 'User participated in federation, this user can only be deactivated permanently', {
			method: 'deleteUser',
		});
	}

	const subscribedRooms = await getSubscribedRoomsForUserWithDetails(userId);

	// omnichannel conversations belong to the visitor, so they are closed and never removed along with the agent
	const chatSubscribedRooms = subscribedRooms.filter(({ t }) => t !== 'l');
	const livechatSubscribedRooms = subscribedRooms.filter(({ t }) => t === 'l');

	if (shouldRemoveOrChangeOwner(chatSubscribedRooms) && !confirmRelinquish) {
		const rooms = await getUserSingleOwnedRooms(chatSubscribedRooms);
		throw new ClientSafeError('user-last-owner', '', rooms);
	}

	let deletedRooms: string[] = [];
	// Users without username can't do anything, so there is nothing to remove
	if (user.username != null) {
		let userToReplaceWhenUnlinking: IUser | null = null;
		const nameAlias = i18n.t('Removed_User');

		if (livechatSubscribedRooms.length) {
			await closeOmnichannelConversations(user, livechatSubscribedRooms, deletedBy);
		}

		deletedRooms = await relinquishRoomOwnerships(userId, chatSubscribedRooms, true);

		const messageErasureType = settings.get<'Delete' | 'Unlink' | 'Keep'>('Message_ErasureType');
		switch (messageErasureType) {
			case 'Delete':
				await deleteUserMessagesAndFiles(userId, deletedBy);

				break;
			case 'Unlink':
				userToReplaceWhenUnlinking = await Users.findOneById('rocket.cat');
				if (!userToReplaceWhenUnlinking?._id || !userToReplaceWhenUnlinking?.username) {
					break;
				}
				await Messages.unlinkUserId(userId, userToReplaceWhenUnlinking?._id, userToReplaceWhenUnlinking?.username, nameAlias);
				break;
		}

		await Rooms.updateGroupDMsRemovingUsernamesByUsername(user.username, userId); // Remove direct rooms with the user
		await Rooms.removeDirectRoomContainingUsername(user.username); // Remove direct rooms with the user

		const rids = subscribedRooms.map((room) => room.rid);
		void notifyOnRoomChangedById(rids);

		await Room.removeUserSubscriptions(userId);

		// Remove user as livechat agent
		if (user.roles.includes('livechat-agent')) {
			const departmentAgents = await LivechatDepartmentAgents.findByAgentId(userId).toArray();

			const { deletedCount } = await LivechatDepartmentAgents.removeByAgentId(userId);

			if (deletedCount > 0) {
				departmentAgents.forEach((depAgent) => {
					void notifyOnLivechatDepartmentAgentChanged(
						{
							_id: depAgent._id,
							agentId: userId,
							departmentId: depAgent.departmentId,
						},
						'removed',
					);
				});
			}
		}

		if (user.roles.includes('livechat-monitor')) {
			// Remove user as Unit Monitor
			await LivechatUnitMonitors.removeByMonitorId(userId);
		}

		// This is for compatibility. Since we allowed any user to be contact manager b4, we need to have the same logic
		// for deletion.
		await LivechatVisitors.removeContactManagerByUsername(user.username);

		// removes user's avatar
		if (user.avatarOrigin === 'upload' || user.avatarOrigin === 'url' || user.avatarOrigin === 'rest') {
			await FileUpload.getStore('Avatars').deleteByName(user.username);
		}

		// Disables all the integrations which rely on the user being deleted.
		await Integrations.disableByUserId(userId);
		void notifyOnIntegrationChangedByUserId(userId);

		const { matchedCount } = await Integrations.disableByUsername(user.username);
		if (matchedCount) {
			void notifyOnIntegrationChangedByChannels([`@${user.username}`]);
		}

		// Don't broadcast user.deleted for Erasure Type of 'Keep' so that messages don't disappear from logged in sessions
		if (messageErasureType === 'Delete') {
			void api.broadcast('user.deleted', user, {
				messageErasureType,
			});
		}
		if (messageErasureType === 'Unlink' && userToReplaceWhenUnlinking) {
			void api.broadcast('user.deleted', user, {
				messageErasureType,
				replaceByUser: { _id: userToReplaceWhenUnlinking._id, username: userToReplaceWhenUnlinking?.username, alias: nameAlias },
			});
		}
	}

	// Remove user from users database
	await Users.removeById(userId);

	// App IPostUserDeleted event hook
	if (deletedBy) {
		await Apps.self?.triggerEvent(AppEvents.IPostUserDeleted, { user, performedBy: await Users.findOneById(deletedBy) });
	}

	// update name and fname of group direct messages
	await updateGroupDMsName(user);

	void notifyOnUserChange({ clientAction: 'removed', id: user._id });

	await callbacks.run('afterDeleteUser', user);

	await deleteUserContacts(userId);
	await CalendarEvent.deleteByUserId(userId);
	await ExchangeCalendarSyncState.deleteByUserId(userId);

	return { deletedRooms };
}
