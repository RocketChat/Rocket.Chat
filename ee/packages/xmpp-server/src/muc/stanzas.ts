import type Element from 'ltx/lib/Element';

import { xml } from '../xml/build';
import { buildReplace } from '../xml/correction';
import { NS_CONFERENCE, NS_DELAY, NS_MUC, NS_MUC_USER, NS_OCCUPANT_ID, NS_SID } from '../xml/namespaces';
import { buildRetraction } from '../xml/retraction';
import { securityLabelChildren } from '../xml/securityLabel';

export type MucRole = 'moderator' | 'participant' | 'visitor';
export type MucAffiliation = 'owner' | 'admin' | 'member' | 'none';

/** The XEP-0045 status codes this server sends or reads. */
export const MUC_STATUS = {
	nonAnonymous: 100,
	selfPresence: 110,
	logged: 170,
	nowNonAnonymous: 172,
	nowSemiAnonymous: 173,
	banned: 301,
	kicked: 307,
} as const;

export type MucStatusCode = (typeof MUC_STATUS)[keyof typeof MUC_STATUS];

/** An occupant's presence in a hosted room, addressed to the recipient's real JID `to`. */
export function buildOccupantPresence(params: {
	roomJid: string;
	nick: string;
	to: string;
	realJid?: string;
	affiliation: MucAffiliation;
	role: MucRole;
	type?: 'unavailable';
	statusCodes?: MucStatusCode[];
	/** Tells the occupant the room is gone, and why (XEP-0045 §10.9) */
	destroyed?: { reason?: string };
	/** XEP-0421 */
	occupantId?: string;
}): Element {
	const item = xml('item', {
		affiliation: params.affiliation,
		role: params.type === 'unavailable' ? 'none' : params.role,
		jid: params.realJid,
	});

	const x = xml('x', { xmlns: NS_MUC_USER }, item);
	for (const code of params.statusCodes ?? []) {
		x.cnode(xml('status', { code: String(code) }));
	}
	if (params.destroyed) {
		x.cnode(xml('destroy', {}, params.destroyed.reason === undefined ? undefined : xml('reason', {}, params.destroyed.reason)));
	}

	return xml('presence', { from: `${params.roomJid}/${params.nick}`, to: params.to, type: params.type }, x, buildOccupantId(params.occupantId));
}

function buildOccupantId(id: string | undefined): Element | undefined {
	return id ? xml('occupant-id', { xmlns: NS_OCCUPANT_ID, id }) : undefined;
}

/** Tells an occupant the room's configuration changed in a way that affects their privacy (XEP-0045 §10.2.1) */
export function buildConfigChangeMessage(params: { roomJid: string; to: string; statusCodes: MucStatusCode[] }): Element {
	const x = xml('x', { xmlns: NS_MUC_USER });
	for (const code of params.statusCodes) {
		x.cnode(xml('status', { code: String(code) }));
	}
	return xml('message', { from: params.roomJid, to: params.to, type: 'groupchat' }, x);
}

/** Builds a groupchat message reflected from a room occupant to a recipient. */
export function buildGroupchatMessage(params: {
	roomJid: string;
	fromNick: string;
	to: string;
	body: string;
	id?: string;
	replaceId?: string;
	retractId?: string;
	securityLabel?: Element;
	/** The archive id the room assigned (XEP-0359, ADR 0016) */
	stanzaId?: string;
	/** When the message was first sent, for a copy sent later (XEP-0203) */
	delayedAt?: Date;
	/** XEP-0421 */
	occupantId?: string;
}): Element {
	return xml(
		'message',
		{ from: `${params.roomJid}/${params.fromNick}`, to: params.to, type: 'groupchat', id: params.id },
		xml('body', {}, params.body),
		buildReplace(params.replaceId),
		buildRetraction(params.retractId),
		securityLabelChildren(params.securityLabel),
		params.stanzaId ? xml('stanza-id', { xmlns: NS_SID, id: params.stanzaId, by: params.roomJid }) : undefined,
		buildOccupantId(params.occupantId),
		params.delayedAt ? xml('delay', { xmlns: NS_DELAY, from: params.roomJid, stamp: params.delayedAt.toISOString() }) : undefined,
	);
}

/**
 * The room subject, which XEP-0045 §7.2.15 requires as the last step of a join —
 * many clients keep showing "joining…" until it arrives, empty subject included.
 */
export function buildSubjectMessage(params: { roomJid: string; to: string; subject?: string; securityLabel?: Element }): Element {
	return xml(
		'message',
		{ from: params.roomJid, to: params.to, type: 'groupchat' },
		xml('subject', {}, params.subject ?? ''),
		securityLabelChildren(params.securityLabel),
	);
}

/** What a joiner asked of the discussion history (XEP-0045 §7.2.13, §7.2.14) */
export type HistoryRequest = { maxstanzas?: number; maxchars?: number; seconds?: number; since?: Date };

export type ParsedJoin = { nick: string; roomJid: string; history?: HistoryRequest; password?: string };

/** The most history a joiner receives, whatever it asks (fmn-spiral-6 history R2) */
export const MAX_JOIN_HISTORY = 20;

const nonNegativeInteger = (value: string | undefined): number | undefined => {
	if (value === undefined || !/^\d+$/.test(value)) {
		return undefined;
	}
	return Number(value);
};

function parseHistoryRequest(history: Element | undefined): HistoryRequest | undefined {
	if (!history) {
		return undefined;
	}
	const since = history.attrs.since ? new Date(history.attrs.since) : undefined;
	return {
		maxstanzas: nonNegativeInteger(history.attrs.maxstanzas),
		maxchars: nonNegativeInteger(history.attrs.maxchars),
		seconds: nonNegativeInteger(history.attrs.seconds),
		since: since && !Number.isNaN(since.getTime()) ? since : undefined,
	};
}

/** How many messages, from when, a joiner receives: at most {@link MAX_JOIN_HISTORY}, fewer when it asks (fmn-spiral-6 history R2) */
export function historyLimits(request: HistoryRequest | undefined, now: Date): { limit: number; since?: Date; maxchars?: number } {
	const limit = Math.min(MAX_JOIN_HISTORY, request?.maxstanzas ?? MAX_JOIN_HISTORY);
	const bySeconds = request?.seconds === undefined ? undefined : new Date(now.getTime() - request.seconds * 1000);
	const since = [bySeconds, request?.since].filter((date): date is Date => !!date).sort((a, b) => b.getTime() - a.getTime())[0];
	return {
		limit: request?.maxchars === 0 ? 0 : limit,
		...(since && { since }),
		...(request?.maxchars !== undefined && { maxchars: request.maxchars }),
	};
}

/** Parses a join presence to a room: `to` is `room@service/nick` with a MUC `<x/>` child. */
export function parseJoinPresence(presence: Element): ParsedJoin | undefined {
	const { to } = presence.attrs;
	if (!to || presence.attrs.type === 'unavailable') {
		return undefined;
	}
	if (!presence.getChild('x', NS_MUC)) {
		return undefined;
	}
	const [roomJid, nick] = splitOccupantJid(to);
	if (!roomJid || !nick) {
		return undefined;
	}
	const x = presence.getChild('x', NS_MUC);
	const history = parseHistoryRequest(x?.getChild('history'));
	const password = x?.getChildText('password') ?? undefined;
	return { nick, roomJid, ...(history && { history }), ...(password !== undefined && { password }) };
}

export function splitOccupantJid(jid: string): [room: string, nick: string | undefined] {
	const slash = jid.indexOf('/');
	if (slash === -1) {
		return [jid, undefined];
	}
	return [jid.slice(0, slash), jid.slice(slash + 1)];
}

/**
 * Builds a mediated invitation (XEP-0045 §7.8.2): the *room* invites the target,
 * carrying the inviter's JID inside `<invite/>`. This is what a hosted room must
 * send — the invitee's server sees the room as the sender.
 */
export function buildMediatedInvite(params: {
	roomJid: string;
	inviterJid: string;
	to: string;
	reason?: string;
	password?: string;
}): Element {
	const invite = xml('invite', { from: params.inviterJid });
	if (params.reason) {
		invite.cnode(xml('reason', {}, params.reason));
	}
	const secret = params.password === undefined ? undefined : xml('password', {}, params.password);
	return xml('message', { from: params.roomJid, to: params.to, type: 'normal' }, xml('x', { xmlns: NS_MUC_USER }, invite, secret));
}

export type ParsedMucInvite = {
	roomJid: string;
	toLocalJid: string;
	fromJid: string;
	reason?: string;
	password?: string;
};

/**
 * Parses both mediated (XEP-0045 §7.8, `<x muc#user><invite/>`) and direct
 * (XEP-0249, `<x jabber:x:conference>`) MUC invitations. Returns undefined if
 * the message is not an invite.
 */
export function parseMucInvite(message: Element, localRecipientJid: string): ParsedMucInvite | undefined {
	const direct = message.getChild('x', NS_CONFERENCE);
	if (direct?.attrs.jid) {
		return {
			roomJid: direct.attrs.jid,
			toLocalJid: localRecipientJid,
			fromJid: message.attrs.from,
			reason: direct.attrs.reason,
			password: direct.attrs.password,
		};
	}

	const userX = message.getChild('x', NS_MUC_USER);
	const invite = userX?.getChild('invite');
	if (invite) {
		return {
			roomJid: message.attrs.from,
			toLocalJid: localRecipientJid,
			fromJid: invite.attrs.from ?? message.attrs.from,
			reason: invite.getChildText('reason') ?? undefined,
			password: userX?.getChildText('password') ?? undefined,
		};
	}

	return undefined;
}
