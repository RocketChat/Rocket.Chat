import type Element from 'ltx/lib/Element.js';

import type { ResolvedXMPPServerConfig } from '../config.js';
import { normalizeUserBareJid } from '../jid/normalize.js';
import type { Logger } from '../logger.js';
import { xml } from '../xml/build.js';
import { capsNodeOf, LOCAL_USER_IDENTITY, localUserCapsVer, localUserFeatures } from '../xml/caps.js';
import { buildStanzaError } from '../xml/errors.js';
import { NS_DISCO_INFO, NS_DISCO_ITEMS, NS_MUC, NS_PING, NS_DIALBACK } from '../xml/namespaces.js';

export type DiscoItemsProvider = () => { jid: string; name?: string }[];

export type MucRoomDescription = { roomId: string; public: boolean; subject?: string };

/** Resolves a hosted room by localpart; undefined when we host no such room. */
export type MucRoomDescriber = (roomId: string) => MucRoomDescription | undefined;

/** Builds the reply to a disco#info/#items IQ get, or `undefined` if the query is unsupported. */
export function buildDiscoReply(
	iq: Element,
	config: ResolvedXMPPServerConfig,
	listPublicRooms: DiscoItemsProvider,
	describeRoom?: MucRoomDescriber,
): Element | undefined {
	const { to } = iq.attrs;
	const infoQuery = iq.getChild('query', NS_DISCO_INFO);
	const itemsQuery = iq.getChild('query', NS_DISCO_ITEMS);

	if (!infoQuery && !itemsQuery) {
		return undefined;
	}

	const reply = xml('iq', { from: to, to: iq.attrs.from, id: iq.attrs.id, type: 'result' });
	const bareTo = to?.split('/')[0] ?? '';
	const isMucDomain = bareTo === config.mucDomain;
	// A room JID (`room@conference.domain`) must describe the room, not the service
	const roomId = !isMucDomain && bareTo.endsWith(`@${config.mucDomain}`) ? bareTo.split('@')[0] : undefined;
	// buildUserDiscoReply answers a user's disco#info; the router refuses every other query on a user (service-discovery R8)
	if (roomId === undefined && !isMucDomain && bareTo !== config.domain) {
		return undefined;
	}

	if (roomId !== undefined) {
		const room = describeRoom?.(roomId);
		if (!room) {
			return buildStanzaError(iq, 'item-not-found', 'cancel');
		}
		if (infoQuery) {
			reply.cnode(buildRoomInfo(room));
			return reply;
		}
		// Occupant lists are not disclosed; an empty result is a valid answer
		reply.cnode(xml('query', { xmlns: NS_DISCO_ITEMS }));
		return reply;
	}

	if (infoQuery) {
		const query = xml('query', { xmlns: NS_DISCO_INFO });
		if (isMucDomain) {
			query.cnode(xml('identity', { category: 'conference', type: 'text', name: 'Rocket.Chat Conferences' }));
			query.cnode(xml('feature', { var: NS_DISCO_INFO }));
			query.cnode(xml('feature', { var: NS_MUC }));
		} else {
			query.cnode(xml('identity', { category: 'server', type: 'im', name: 'Rocket.Chat' }));
			query.cnode(xml('feature', { var: NS_DISCO_INFO }));
			query.cnode(xml('feature', { var: NS_DISCO_ITEMS }));
			query.cnode(xml('feature', { var: NS_PING }));
			query.cnode(xml('feature', { var: NS_DIALBACK }));
		}
		reply.cnode(query);
		return reply;
	}

	const query = xml('query', { xmlns: NS_DISCO_ITEMS });
	if (isMucDomain) {
		for (const room of listPublicRooms()) {
			query.cnode(xml('item', { jid: room.jid, name: room.name }));
		}
	} else {
		// The server domain advertises the MUC service as a child item
		query.cnode(xml('item', { jid: config.mucDomain, name: 'Conferences' }));
	}
	reply.cnode(query);
	return reply;
}

export type UserDiscoDeps = {
	/** Read on every query, so that what a user advertises follows the setting at runtime (chat-states R12). */
	chatStatesEnabled: () => boolean;
	logger: Logger;
};

/**
 * Answers a disco#info IQ on a local user's JID on their behalf, to the requesters
 * `authorizeUserDisco` allows (chat-states R6, R14), or returns undefined when the IQ is not one.
 * The answer never rejects: any refusal or failure is `service-unavailable`.
 */
export function buildUserDiscoReply(iq: Element, config: ResolvedXMPPServerConfig, deps: UserDiscoDeps): Promise<Element> | undefined {
	const query = iq.getChild('query', NS_DISCO_INFO);
	const userJid = localUserBareJid(iq.attrs.to ?? '', config.domain);
	// XEP-0030 §3.1: disco#info is a get; any other type is left to the router's error
	if (iq.attrs.type !== 'get' || !query || !userJid) {
		return undefined;
	}

	return answerUserDiscoInfo(iq, query, userJid, config, deps);
}

async function answerUserDiscoInfo(
	iq: Element,
	query: Element,
	userJid: string,
	config: ResolvedXMPPServerConfig,
	{ chatStatesEnabled, logger }: UserDiscoDeps,
): Promise<Element> {
	const { to, from } = iq.attrs;
	const refuse = (): Element => {
		logger.debug({ to, from }, 'Refusing disco#info on a local user');
		return buildStanzaError(iq, 'service-unavailable', 'cancel');
	};

	const authorize = config.delegates.authorizeUserDisco;
	// A server domain is nobody's DM partner, so it is refused without asking
	const requesterJid = userBareJidOf(from ?? '');
	if (!authorize || to?.includes('/') || !requesterJid) {
		return refuse();
	}

	try {
		if (!(await authorize({ userJid, requesterJid }))) {
			return refuse();
		}
	} catch (err) {
		logger.error({ err, to, from }, 'Failed to authorize disco#info on a local user');
		return refuse();
	}

	const enabled = chatStatesEnabled();
	const { node } = query.attrs;
	if (node !== undefined && node !== capsNodeOf(localUserCapsVer(enabled))) {
		return buildStanzaError(iq, 'item-not-found', 'cancel');
	}

	const { category, type, lang, name } = LOCAL_USER_IDENTITY;
	const info = xml('query', { xmlns: NS_DISCO_INFO, node });
	info.cnode(xml('identity', { category, type, 'xml:lang': lang, name }));
	for (const feature of localUserFeatures(enabled)) {
		info.cnode(xml('feature', { var: feature }));
	}
	return xml('iq', { from: to, to: from, id: iq.attrs.id, type: 'result' }, info);
}

function userBareJidOf(jid: string): string | undefined {
	try {
		return normalizeUserBareJid(jid);
	} catch {
		return undefined;
	}
}

function localUserBareJid(jid: string, domain: string): string | undefined {
	const bare = userBareJidOf(jid);
	return bare?.endsWith(`@${domain}`) ? bare : undefined;
}

/**
 * disco#info for a hosted room. Clients read these features before joining to decide
 * whether the JID is a groupchat at all and how to present it.
 */
function buildRoomInfo(room: MucRoomDescription): Element {
	const query = xml('query', { xmlns: NS_DISCO_INFO });
	query.cnode(xml('identity', { category: 'conference', type: 'text', name: room.subject || room.roomId }));
	for (const feature of [
		NS_DISCO_INFO,
		NS_MUC,
		'muc_persistent',
		'muc_unmoderated',
		'muc_nonanonymous',
		room.public ? 'muc_public' : 'muc_hidden',
		room.public ? 'muc_open' : 'muc_membersonly',
	]) {
		query.cnode(xml('feature', { var: feature }));
	}
	return query;
}
