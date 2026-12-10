import type Element from 'ltx/lib/Element';

import { CAPS_NODE, NS_CAPS, capsElement, capsVerification } from './caps';
import type { ResolvedXMPPServerConfig } from '../config';
import type { MucRoomSettings } from '../muc/standing';
import { xml } from '../xml/build';
import { buildStanzaError } from '../xml/errors';
import {
	NS_DISCO_INFO,
	NS_DISCO_ITEMS,
	NS_MUC,
	NS_OCCUPANT_ID,
	NS_PING,
	NS_DIALBACK,
	NS_SEC_LABEL,
	NS_SEC_LABEL_CATALOG,
	NS_SID,
	NS_TIME,
	NS_LAST_ACTIVITY,
	NS_VCARD,
	NS_MAM,
	NS_DATA_FORMS,
	NS_SEARCH,
	NS_RETRACT,
} from '../xml/namespaces';

/** XEP-0045 extended room information. */
const NS_MUC_ROOMINFO = 'http://jabber.org/protocol/muc#roominfo';
/** XEP-0157 contact addresses for XMPP services. */
const NS_SERVER_INFO = 'http://jabber.org/network/serverinfo';
/** Rocket.Chat's own names for what XEP-0157 registers no field for (XEP-0068) */
const RC_SERVER_INFO = '{https://rocket.chat/xmpp/serverinfo}';

export type DiscoItemsProvider = () => { jid: string; name?: string }[];

/**
 * `archive`: whether the room answers archive queries (fmn-spiral-6 history R5); `subjectLabelled`: whether the subject is sent
 * labelled (security-labels R15); `occupants`: the bare real JIDs of the room's occupants (fmn-spiral-6 server-info R1, R2)
 */
export type MucRoomDescription = {
	roomId: string;
	public: boolean;
	subject?: string;
	subjectLabelled?: boolean;
	occupants?: string[];
	archive?: boolean;
} & MucRoomSettings;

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
	// Users at our domain have no disco identity of their own (service-discovery R8)
	if (roomId === undefined && !isMucDomain && bareTo !== config.domain) {
		return undefined;
	}

	const securityLabels = config.securityLabelsOn();

	if (roomId !== undefined) {
		const room = describeRoom?.(roomId);
		if (!room) {
			return buildStanzaError(iq, 'item-not-found', 'cancel');
		}
		if (infoQuery) {
			reply.cnode(buildRoomInfo(room, securityLabels, iq.attrs.from?.split('/')[0]));
			return reply;
		}
		// Occupant lists are not disclosed; an empty result is a valid answer
		reply.cnode(xml('query', { xmlns: NS_DISCO_ITEMS }));
		return reply;
	}

	if (infoQuery && !isMucDomain) {
		const query = buildServerInfo(config);
		const { node } = infoQuery.attrs;
		if (node !== undefined) {
			// Only the node our capabilities name is known here (fmn-spiral-6 info-handlers R7)
			if (node !== `${CAPS_NODE}#${capsVerification(query)}`) {
				return buildStanzaError(iq, 'item-not-found', 'cancel');
			}
			query.attrs.node = node;
		}
		reply.cnode(query);
		return reply;
	}

	if (infoQuery) {
		const query = xml('query', { xmlns: NS_DISCO_INFO });
		query.cnode(xml('identity', { category: 'conference', type: 'text', name: 'Rocket.Chat Conferences' }));
		query.cnode(xml('feature', { var: NS_DISCO_INFO }));
		query.cnode(xml('feature', { var: NS_MUC }));
		if (securityLabels) {
			query.cnode(xml('feature', { var: NS_SEC_LABEL }));
			query.cnode(xml('feature', { var: NS_SEC_LABEL_CATALOG }));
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
		// The server domain advertises its services as child items, the forms service while it publishes forms (fmn-spiral-6 pubsub-forms R1)
		query.cnode(xml('item', { jid: config.mucDomain, name: 'Conferences' }));
		if (config.formsOn()) {
			query.cnode(xml('item', { jid: config.pubsubDomain, name: 'Forms' }));
		}
	}
	reply.cnode(query);
	return reply;
}

/** disco#info for the server domain: what this server is and supports */
export function buildServerInfo(config: ResolvedXMPPServerConfig): Element {
	const query = xml('query', { xmlns: NS_DISCO_INFO });
	query.cnode(xml('identity', { category: 'server', type: 'im', name: 'Rocket.Chat' }));
	for (const feature of [
		NS_DISCO_INFO,
		NS_DISCO_ITEMS,
		NS_PING,
		NS_DIALBACK,
		NS_TIME,
		NS_LAST_ACTIVITY,
		NS_VCARD,
		NS_CAPS,
		NS_RETRACT,
		...(config.securityLabelsOn() ? [NS_SEC_LABEL, NS_SEC_LABEL_CATALOG] : []),
		...(config.userSearchOn() ? [NS_SEARCH] : []),
	]) {
		query.cnode(xml('feature', { var: feature }));
	}
	const serverInfo = buildServerInfoForm(config);
	if (serverInfo) {
		query.cnode(serverInfo);
	}
	return query;
}

/** Where the service is and where to read about it or ask for an account, when the administrator gave any (fmn-spiral-6 server-info R4, R5) */
function buildServerInfoForm(config: ResolvedXMPPServerConfig): Element | undefined {
	const { location, registrationUrl, informationUrl } = config.serverInfo();
	const values = (value: string | undefined): string[] => (value?.trim() ? [value.trim()] : []);
	const fields: FormField[] = [
		{ var: 'support-addresses', type: 'list-multi', values: values(informationUrl) },
		{ var: `${RC_SERVER_INFO}location`, type: 'text-single', values: values(location) },
		{ var: `${RC_SERVER_INFO}registration`, type: 'text-single', values: values(registrationUrl) },
	];
	return fields.some((field) => field.values.length > 0) ? buildResultForm(NS_SERVER_INFO, fields) : undefined;
}

/** The capabilities the server domain advertises to peers (fmn-spiral-6 info-handlers R6) */
export function buildServerCaps(config: ResolvedXMPPServerConfig): Element {
	return capsElement(buildServerInfo(config));
}

/**
 * disco#info for a hosted room. Clients read these features before joining to decide
 * whether the JID is a groupchat at all and how to present it.
 */
function buildRoomInfo(room: MucRoomDescription, securityLabels: boolean, requester: string | undefined): Element {
	const query = xml('query', { xmlns: NS_DISCO_INFO });
	query.cnode(xml('identity', { category: 'conference', type: 'text', name: room.subject || room.roomId }));
	for (const feature of [
		NS_DISCO_INFO,
		NS_MUC,
		NS_RETRACT,
		// Clients keep a room's stanza ids, and retract in it, only when it advertises both (fmn-spiral-6 occupant-id R1)
		NS_SID,
		NS_OCCUPANT_ID,
		room.temporary ? 'muc_temporary' : 'muc_persistent',
		room.moderated ? 'muc_moderated' : 'muc_unmoderated',
		room.whois === 'moderators' ? 'muc_semianonymous' : 'muc_nonanonymous',
		room.passwordProtected ? 'muc_passwordprotected' : 'muc_unsecured',
		room.public ? 'muc_public' : 'muc_hidden',
		room.public ? 'muc_open' : 'muc_membersonly',
		...(securityLabels ? [NS_SEC_LABEL, NS_SEC_LABEL_CATALOG] : []),
		...(room.archive ? [NS_MAM] : []),
	]) {
		query.cnode(xml('feature', { var: feature }));
	}
	// A hidden room tells more than its type only to those already in it (fmn-spiral-6 server-info R2)
	if (room.public || (requester !== undefined && room.occupants?.includes(requester))) {
		query.cnode(buildRoomInfoForm(room));
	}
	return query;
}

type FormField = { var: string; type: string; values: string[] };

/** A result data form of `formType`, leaving out the fields that have no value */
function buildResultForm(formType: string, fields: FormField[]): Element {
	return xml(
		'x',
		{ xmlns: NS_DATA_FORMS, type: 'result' },
		xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, formType)),
		...fields
			.filter((field) => field.values.length > 0)
			.map((field) => xml('field', { var: field.var, type: field.type }, ...field.values.map((value) => xml('value', {}, value)))),
	);
}

/** Extended room information (XEP-0045 section 6.4, XEP-0128); a labelled subject and the description stay with cleared occupants (R1, R3) */
function buildRoomInfoForm(room: MucRoomDescription): Element {
	const text = (value: string | undefined): string[] => (value && !room.subjectLabelled ? [value] : []);
	return buildResultForm(NS_MUC_ROOMINFO, [
		{ var: 'muc#roominfo_description', type: 'text-single', values: text(room.description) },
		{ var: 'muc#roominfo_subject', type: 'text-single', values: text(room.subject) },
		{ var: 'muc#roomconfig_changesubject', type: 'boolean', values: ['0'] },
		{ var: 'muc#roominfo_occupants', type: 'text-single', values: room.occupants ? [String(room.occupants.length)] : [] },
	]);
}
