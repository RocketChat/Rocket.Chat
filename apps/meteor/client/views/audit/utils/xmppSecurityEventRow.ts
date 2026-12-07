import type {
	IServerEvents,
	Serialized,
	XmppAuditServerEventKey,
	XmppLinkDirection,
	XmppPeerRejectionReason,
	XmppRoomJoinRefusal,
} from '@rocket.chat/core-typings';
import type { TFunction } from 'i18next';

export type XmppSecurityEvent = Serialized<IServerEvents[XmppAuditServerEventKey]>;

export type XmppSecurityEventRow = {
	id: string;
	ts: string;
	event: string;
	domain: string;
	room: string;
	outcome: string;
	details: string;
};

export const XMPP_SECURITY_EVENT_LABELS = {
	'xmpp.link.established': 'XMPP_Security_Event_Link_Established',
	'xmpp.link.closed': 'XMPP_Security_Event_Link_Closed',
	'xmpp.peer.rejected': 'XMPP_Security_Event_Peer_Rejected',
	'xmpp.room.join.refused': 'XMPP_Security_Event_Room_Join_Refused',
} as const satisfies Record<XmppAuditServerEventKey, string>;

const directionLabels = {
	inbound: 'XMPP_Security_Event_Inbound',
	outbound: 'XMPP_Security_Event_Outbound',
} as const satisfies Record<XmppLinkDirection, string>;

const authMethodLabels = {
	'dialback': 'XMPP_Security_Event_Dialback',
	'sasl-external': 'XMPP_Security_Event_SASL_External',
} as const;

const rejectionLabels = {
	'no-tls': 'XMPP_Security_Event_Rejected_No_TLS',
	'no-certificate': 'XMPP_Security_Event_Rejected_No_Certificate',
	'untrusted-certificate': 'XMPP_Security_Event_Rejected_Untrusted_Certificate',
	'name-mismatch': 'XMPP_Security_Event_Rejected_Name_Mismatch',
} as const satisfies Record<XmppPeerRejectionReason, string>;

const joinRefusalLabels = {
	'no-room': 'XMPP_Security_Event_Join_Refused_No_Room',
	'local-jid': 'XMPP_Security_Event_Join_Refused_Local_JID',
	'banned': 'XMPP_Security_Event_Join_Refused_Banned',
	'not-cleared': 'XMPP_Security_Event_Join_Refused_Not_Cleared',
	'members-only': 'XMPP_Security_Event_Join_Refused_Members_Only',
	'wrong-password': 'XMPP_Security_Event_Join_Refused_Wrong_Password',
} as const satisfies Record<XmppRoomJoinRefusal, string>;

const valueOf = <V>(data: { key: string; value: unknown }[] | undefined, key: string): V | undefined =>
	data?.find((item) => item.key === key)?.value as V | undefined;

/** The domain part of an XMPP address such as `user@domain/resource` */
export const domainOfJid = (jid: string): string => jid.split('/')[0].split('@').pop() ?? '';

const joinDetails = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

/**
 * What an XMPP security event says, as the columns of the events table: which event, which peer domain and room it is
 * about, how it ended and its details.
 */
export const toXmppSecurityEventRow = (event: XmppSecurityEvent, t: TFunction): XmppSecurityEventRow => {
	const base = { id: event._id, ts: event.ts, event: t(XMPP_SECURITY_EVENT_LABELS[event.t]), room: '' };
	const data = event.data as { key: string; value: unknown }[] | undefined;
	const direction = valueOf<XmppLinkDirection>(data, 'direction');
	const directionLabel = direction && t(directionLabels[direction]);

	switch (event.t) {
		case 'xmpp.link.established': {
			const method = valueOf<keyof typeof authMethodLabels>(data, 'authMethod');
			const tls = valueOf<boolean>(data, 'tls');
			return {
				...base,
				domain: valueOf<string>(data, 'domain') ?? '',
				outcome: t('XMPP_Security_Event_Outcome_Authenticated'),
				details: joinDetails([
					directionLabel,
					method && t(authMethodLabels[method]),
					tls ? t('XMPP_Security_Event_TLS') : t('XMPP_Security_Event_No_TLS'),
				]),
			};
		}
		case 'xmpp.link.closed': {
			const outcome = valueOf<'lost' | 'failed'>(data, 'outcome');
			return {
				...base,
				domain: valueOf<string>(data, 'domain') ?? '',
				outcome: outcome === 'failed' ? t('XMPP_Security_Event_Outcome_Failed') : t('XMPP_Security_Event_Outcome_Lost'),
				details: joinDetails([directionLabel, valueOf<string>(data, 'error')]),
			};
		}
		case 'xmpp.peer.rejected': {
			const reason = valueOf<XmppPeerRejectionReason>(data, 'reason');
			return {
				...base,
				domain: valueOf<string>(data, 'domain') ?? '',
				outcome: t('XMPP_Security_Event_Outcome_Refused'),
				details: joinDetails([directionLabel, reason && t(rejectionLabels[reason]), valueOf<string>(data, 'detail')]),
			};
		}
		case 'xmpp.room.join.refused': {
			const occupant = valueOf<string>(data, 'occupant') ?? '';
			const refusal = valueOf<XmppRoomJoinRefusal>(data, 'refusal');
			return {
				...base,
				domain: domainOfJid(occupant),
				room: valueOf<{ name?: string } | null>(data, 'room')?.name ?? '',
				outcome: t('XMPP_Security_Event_Outcome_Refused'),
				details: joinDetails([refusal && t(joinRefusalLabels[refusal]), occupant]),
			};
		}
	}
};
