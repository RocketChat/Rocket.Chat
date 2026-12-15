import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUiKitCoreApp, UiKitCoreAppBlockActionPayload } from '@rocket.chat/core-services';
import { isBannedSubscription, isRoomXMPPHostedMuc } from '@rocket.chat/core-typings';
import type { IMessage } from '@rocket.chat/core-typings';
import { Messages, Rooms, ServerEvents, Subscriptions, Users } from '@rocket.chat/models';
import type { ContextBlock } from '@rocket.chat/ui-kit';

import { notifyOnMessageChange } from '../../../../server/lib/notifyListener';
import { addUsersToRoomMethod } from '../../../../server/meteor-methods/rooms/addUsersToRoom';

/** Must stay the app id of the membership requests the XMPP server sends (fmn-spiral-6 managed-rooms R12) */
const APP_ID = 'xmpp-membership-core';
const DECISION_BLOCK_ID = 'xmpp-membership-decision';
const SYSTEM_USER_ID = 'rocket.cat';

type MembershipRequest = { rid: string; jid: string; nick: string; messageIds: string[] };

const parseRequest = (value: unknown): MembershipRequest | undefined => {
	try {
		const request = typeof value === 'string' ? (JSON.parse(value) as Partial<MembershipRequest>) : undefined;
		const valid =
			typeof request?.rid === 'string' &&
			typeof request.jid === 'string' &&
			typeof request.nick === 'string' &&
			Array.isArray(request.messageIds) &&
			request.messageIds.every((id) => typeof id === 'string');
		return valid ? (request as MembershipRequest) : undefined;
	} catch {
		return undefined;
	}
};

const isUndecided = (message: Pick<IMessage, 'blocks'>): boolean =>
	!!message.blocks?.some((block) => block.type === 'actions' && block.blockId === DECISION_BLOCK_ID);

const notAllowed = () => new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'xmppMembershipRequest' });

/**
 * An owner's answer to a remote user's request to join a members-only XMPP room: Approve makes the user a member as that owner,
 * so Rocket.Chat's permissions decide; Deny only records the refusal. Either closes every owner's copy of the request.
 */
export class XmppMembershipRequestModule implements IUiKitCoreApp {
	appId = APP_ID;

	async blockAction({ actionId, payload, user, message: messageId }: UiKitCoreAppBlockActionPayload): Promise<undefined> {
		const request = parseRequest(payload.value);
		if (!user?.username || !request || !messageId || !request.messageIds.includes(messageId)) {
			throw notAllowed();
		}
		if (actionId !== 'approve' && actionId !== 'deny') {
			throw notAllowed();
		}

		const message = await Messages.findOneById(messageId, { projection: { 'rid': 1, 'u._id': 1, 'blocks': 1 } });
		const reader = message && (await Subscriptions.findOneByRoomIdAndUserId(message.rid, user._id, { projection: { _id: 1 } }));
		if (message?.u._id !== SYSTEM_USER_ID || !reader) {
			throw notAllowed();
		}
		if (!isUndecided(message)) {
			return undefined;
		}

		const room = await Rooms.findOneById(request.rid, { projection: { _id: 1, name: 1, xmppFederation: 1 } });
		const owner = room && (await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, { projection: { roles: 1 } }));
		if (!room || !isRoomXMPPHostedMuc(room) || !owner?.roles?.includes('owner')) {
			throw notAllowed();
		}

		if (actionId === 'approve') {
			const requester = await Users.findOneByUsername(request.jid, { projection: { _id: 1 } });
			const subscription =
				requester && (await Subscriptions.findOneByRoomIdAndUserId(room._id, requester._id, { projection: { status: 1 } }));
			if (!subscription || isBannedSubscription(subscription)) {
				await addUsersToRoomMethod(user._id, { rid: room._id, users: [request.jid] }, user);
			}
		}

		await ServerEvents.createAuditServerEvent(
			actionId === 'approve' ? 'xmpp.room.membership.approved' : 'xmpp.room.membership.denied',
			{ room: { _id: room._id, name: room.name }, requester: request.jid, owner: user.username },
			{ type: 'system', reason: 'xmpp-federation' },
		);
		await this.close(request.messageIds, actionId, user.username);
		return undefined;
	}

	/** Replaces the buttons of every owner's copy of a request with who decided it */
	private async close(messageIds: string[], decision: 'approve' | 'deny', username: string): Promise<void> {
		const outcome: ContextBlock = {
			type: 'context',
			appId: APP_ID,
			blockId: DECISION_BLOCK_ID,
			elements: [
				decision === 'approve'
					? { type: 'plain_text', text: `Approved by ${username}`, i18n: { key: 'XMPP_Membership_Request_Approved', args: { username } } }
					: { type: 'plain_text', text: `Denied by ${username}`, i18n: { key: 'XMPP_Membership_Request_Denied', args: { username } } },
			],
		};
		for (const id of messageIds) {
			const copy = await Messages.findOneById(id, { projection: { 'blocks': 1, 'u._id': 1 } });
			if (copy?.u._id !== SYSTEM_USER_ID || !copy.blocks) {
				continue;
			}
			await Messages.setBlocksById(
				id,
				copy.blocks.map((block) => (block.blockId === DECISION_BLOCK_ID ? outcome : block)),
			);
			void notifyOnMessageChange({ id });
		}
	}
}
