import { ClientSafeError, XMPPServer } from '@rocket.chat/core-services';
import {
	isEditedMessage,
	isRoomXMPPFederated,
	isRoomXMPPHostedMuc,
	isRoomXMPPRemoteMuc,
	isUserXMPPFederated,
} from '@rocket.chat/core-typings';
import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { Subscriptions, Users } from '@rocket.chat/models';
import { isBareJid } from '@rocket.chat/tools';
import { escapeLocalpart, XMPP_SERVER_DEFAULTS } from '@rocket.chat/xmpp-server';

import { callbacks } from '../../../../server/lib/callbacks';
import { afterBanFromRoomCallback } from '../../../../server/lib/callbacks/afterBanFromRoomCallback';
import { afterLeaveRoomCallback } from '../../../../server/lib/callbacks/afterLeaveRoomCallback';
import { afterRemoveFromRoomCallback } from '../../../../server/lib/callbacks/afterRemoveFromRoomCallback';
import { beforeAddUsersToRoom } from '../../../../server/lib/callbacks/beforeAddUserToRoom';
import { beforeCreateRoomCallback } from '../../../../server/lib/callbacks/beforeCreateRoomCallback';
import { filterXMPPJids, isXMPPServerEnabled } from '../../../../server/services/federation/utils';
import { settings } from '../../../../server/settings';

const logger = new Logger('XMPPServerHooks');

callbacks.add(
	'afterSaveMessage',
	async (message, { room, user }) => {
		if (!isRoomXMPPFederated(room)) {
			return;
		}
		// Only messages written here by local users go out
		if (message.federation?.eventId || message.t || isUserXMPPFederated(user)) {
			return;
		}
		// XMPP only accepts a correction from the original sender, so a moderator's edit stays local
		if (isEditedMessage(message) && message.editedBy._id !== message.u._id) {
			return;
		}

		try {
			await XMPPServer.sendMessage(message, room, user);
		} catch (error) {
			logger.error({ msg: 'Failed to relay message to XMPP', err: error });
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-after-save-message',
);

callbacks.add('federation.beforeCreateDirectMessage', async (roomUsers, extraData) => {
	if (!isXMPPServerEnabled()) {
		return;
	}

	const jid = roomUsers
		.map((user) => (typeof user === 'string' ? user : isUserXMPPFederated(user) && user.username))
		.find((username): username is string => typeof username === 'string' && isBareJid(username));
	if (jid) {
		extraData.xmppFederation = {
			version: 1,
			role: 'dm',
			with: jid,
			origin: jid.split('@').pop() as string,
		};
	}
});

callbacks.add(
	'beforeCreateDirectRoom',
	async (members, room) => {
		if (!isXMPPServerEnabled() || !isRoomXMPPFederated(room)) {
			return;
		}
		const jids = await filterXMPPJids(members);
		if (jids.length) {
			await XMPPServer.ensureXMPPUsersExistLocally(jids);
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-before-create-direct-room',
);

// `xmppFederated` is a request flag, never stored; it needs the final room name to become the MUC JID.
beforeCreateRoomCallback.add(
	({ room }) => {
		const data = room as Omit<IRoom, '_id' | '_updatedAt'> & { xmppFederated?: boolean };
		if (!data.xmppFederated) {
			return;
		}
		delete data.xmppFederated;

		if (!isXMPPServerEnabled()) {
			throw new ClientSafeError('error-xmpp-federation-disabled', 'XMPP federation is not enabled');
		}
		if (data.federated || data.encrypted || data.ro) {
			throw new ClientSafeError(
				'error-xmpp-room-options-not-allowed',
				'An XMPP federated room cannot also be Matrix federated, encrypted, read-only or broadcast',
			);
		}
		if (!data.name) {
			return;
		}

		const mucSubdomain = settings.get<string>('XMPP_Server_MUC_Subdomain') || XMPP_SERVER_DEFAULTS.mucSubdomain;
		const domain = settings.get<string>('XMPP_Server_Domain');
		data.xmppFederation = {
			version: 1,
			role: 'host-muc',
			muc: `${escapeLocalpart(data.name)}@${mucSubdomain}.${domain}`,
			origin: domain,
		};
	},
	// Ahead of the guards that let XMPP federated rooms through, so they see the room as one
	callbacks.priority.HIGH - 1,
	'xmpp-server-before-create-room',
);

// After the stamping hook, so a hosted room is already recognised as one
beforeCreateRoomCallback.add(
	async ({ room, members }) => {
		if (!isRoomXMPPHostedMuc(room) && (await filterXMPPJids(members)).length) {
			throw new ClientSafeError('error-xmpp-users-in-non-xmpp-rooms', 'Cannot add XMPP users to non-XMPP-federated rooms');
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-before-create-room-members',
);

callbacks.add(
	'afterCreateRoom',
	async (owner, room) => {
		if (!isXMPPServerEnabled() || !isRoomXMPPHostedMuc(room)) {
			return;
		}
		try {
			await XMPPServer.registerHostedRoom(room);
		} catch (error) {
			// The service registers every hosted room again when it starts
			logger.error({ msg: 'Failed to register hosted XMPP room', err: error });
			return;
		}

		// Members added at creation time never go through addUserToRoom, so afterAddedToRoom does not fire for them
		const members = await Subscriptions.findByRoomId(room._id, { projection: { 'u._id': 1 } }).toArray();
		for (const { u } of members) {
			await syncHostedRoomMember(room, u._id, owner._id).catch((error) =>
				logger.error({ msg: 'Failed to publish initial hosted MUC member', err: error }),
			);
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-after-create-room',
);

/** Publishes one member of a hosted room to XMPP: an invite for remote users, an occupant for locals. */
async function syncHostedRoomMember(room: IRoom, userId: string, inviterId?: string): Promise<void> {
	const user = await Users.findOneById(userId, { projection: { username: 1, federated: 1, xmppFederation: 1 } });
	if (!user) {
		return;
	}

	if (!isUserXMPPFederated(user)) {
		await XMPPServer.addHostedRoomMember(room._id, userId);
		return;
	}

	// A self-join has no inviter to speak for
	if (user.username && inviterId && inviterId !== userId) {
		await XMPPServer.inviteToHostedRoom(room._id, inviterId, user.username);
	}
}

beforeAddUsersToRoom.add(
	async ({ usernames }, room) => {
		const jids = await filterXMPPJids(usernames);
		if (!jids.length) {
			return;
		}

		if (!isRoomXMPPHostedMuc(room)) {
			throw new ClientSafeError('error-xmpp-users-in-non-xmpp-rooms', 'Cannot add XMPP users to non-XMPP-federated rooms');
		}

		// With the feature off nothing may be materialized; the JID then fails to resolve as a user
		if (isXMPPServerEnabled()) {
			await XMPPServer.ensureXMPPUsersExistLocally(jids);
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-before-add-users-to-room',
);

callbacks.add(
	'afterAddedToRoom',
	async ({ user, inviter }, room) => {
		if (!isXMPPServerEnabled()) {
			return;
		}

		try {
			if (isRoomXMPPRemoteMuc(room)) {
				await XMPPServer.joinRemoteMUC(user._id, room._id);
				return;
			}

			if (!isRoomXMPPHostedMuc(room)) {
				return;
			}
			// An inviter who is themselves remote means the membership originated on the wire
			if (inviter && isUserXMPPFederated(inviter)) {
				return;
			}
			await syncHostedRoomMember(room, user._id, inviter?._id);
		} catch (error) {
			logger.error({ msg: 'Failed to publish XMPP room member', err: error });
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-after-added-to-room',
);

const withdrawRoomMember = async ({ user }: { user: IUser }, room: IRoom): Promise<void> => {
	if (!isXMPPServerEnabled()) {
		return;
	}
	try {
		if (isRoomXMPPRemoteMuc(room)) {
			await XMPPServer.leaveRemoteMUC(user._id, room._id);
			return;
		}
		if (isRoomXMPPHostedMuc(room)) {
			await XMPPServer.removeHostedRoomMember(room._id, user._id);
		}
	} catch (error) {
		logger.error({ msg: 'Failed to withdraw XMPP room member', err: error });
	}
};

afterLeaveRoomCallback.add(withdrawRoomMember, callbacks.priority.HIGH, 'xmpp-server-after-leave-room');
afterRemoveFromRoomCallback.add(
	async ({ removedUser }, room) => withdrawRoomMember({ user: removedUser }, room),
	callbacks.priority.HIGH,
	'xmpp-server-after-remove-from-room',
);

callbacks.add(
	'beforeDeleteRoom',
	async (rid) => {
		if (!isXMPPServerEnabled()) {
			return;
		}
		try {
			await XMPPServer.destroyHostedRoom(rid);
		} catch (error) {
			logger.error({ msg: 'Failed to close deleted XMPP room', err: error });
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-before-delete-room',
);

afterBanFromRoomCallback.add(
	async ({ bannedUser }, room) => {
		if (!isXMPPServerEnabled()) {
			return;
		}
		try {
			if (isRoomXMPPRemoteMuc(room)) {
				await XMPPServer.leaveRemoteMUC(bannedUser._id, room._id);
				return;
			}
			if (isRoomXMPPHostedMuc(room)) {
				await XMPPServer.banFromHostedRoom(room._id, bannedUser._id);
			}
		} catch (error) {
			logger.error({ msg: 'Failed to ban XMPP room member', err: error });
		}
	},
	callbacks.priority.HIGH,
	'xmpp-server-after-ban-from-room',
);
