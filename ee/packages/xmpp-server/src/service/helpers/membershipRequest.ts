import type { IMessage } from '@rocket.chat/core-typings';

import type { MucRegistration } from '../../muc/register';

/** The core UiKit app that handles an owner's decision; its handler lives in Rocket.Chat (fmn-spiral-6 managed-rooms R12) */
export const MEMBERSHIP_REQUEST_APP_ID = 'xmpp-membership-core';

/** What each button carries: the request, and every owner's copy of it, so a decision closes them all */
export type MembershipRequestValue = { rid: string; jid: string; nick: string; messageIds: string[] };

type MessageBlocks = NonNullable<IMessage['blocks']>;

const LABELS: Array<[keyof MucRegistration, string, string]> = [
	['nick', 'Nickname', 'Nickname'],
	['firstName', 'First_name', 'First name'],
	['lastName', 'Last_name', 'Last name'],
	['email', 'Email', 'Email'],
	['url', 'Website', 'Website'],
	['faqEntry', 'XMPP_Membership_Request_FAQ_Entry', 'FAQ entry'],
];

/** The direct message that asks one owner to approve or deny a membership request; everything the user typed stays plain text */
export function membershipRequestMessage(params: {
	roomName: string;
	jid: string;
	registration: MucRegistration;
	request: MembershipRequestValue;
}): Pick<IMessage, 'msg' | 'blocks'> {
	const { roomName, jid, registration, request } = params;
	const appId = MEMBERSHIP_REQUEST_APP_ID;
	const text = `${jid} asks to become a member of ${roomName}.`;
	const value = JSON.stringify(request);
	const fields = LABELS.flatMap(([key, i18nKey, label]) => {
		const answer = registration[key];
		return answer
			? [{ type: 'plain_text', text: label, i18n: { key: i18nKey } } as const, { type: 'plain_text', text: answer, emoji: false } as const]
			: [];
	});
	const button = (actionId: 'approve' | 'deny', i18nKey: string, label: string, style: 'primary' | 'danger') =>
		({
			type: 'button',
			appId,
			blockId: 'xmpp-membership-decision',
			actionId,
			value,
			style,
			text: { type: 'plain_text', text: label, i18n: { key: i18nKey } },
		}) as const;

	const blocks: MessageBlocks = [
		{
			type: 'section',
			appId,
			blockId: 'xmpp-membership-request',
			text: { type: 'plain_text', text, emoji: false, i18n: { key: 'XMPP_Membership_Request', args: { jid, roomName } } },
			fields,
		},
		{
			type: 'actions',
			appId,
			blockId: 'xmpp-membership-decision',
			elements: [
				button('approve', 'XMPP_Membership_Request_Approve', 'Approve', 'primary'),
				button('deny', 'XMPP_Membership_Request_Deny', 'Deny', 'danger'),
			],
		},
	];
	return { msg: text, blocks };
}
