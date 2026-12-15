import type Element from 'ltx/lib/Element';

import type { MucAffiliation, MucRole } from './stanzas';
import { xml } from '../xml/build';
import { NS_MUC_ADMIN } from '../xml/namespaces';

/** An affiliation as the room's lists know it: an outcast is banned (XEP-0045 §5.2) */
export type MucListAffiliation = MucAffiliation | 'outcast';

/** One item of an admin request: whom it names and the role or affiliation it asks for (XEP-0045 §8, §9, §10) */
export type MucAdminItem = { nick?: string; jid?: string; role?: MucRole | 'none'; affiliation?: MucListAffiliation; reason?: string };

export type MucAdminRequest = { kind: 'set'; items: MucAdminItem[] } | { kind: 'list'; role?: MucRole; affiliation?: MucListAffiliation };

/**
 * A change as the room hands it to Rocket.Chat: who it applies to, by bare JID, and what it does (fmn-spiral-6 managed-rooms R9).
 * `moderator` grants moderator status, which Rocket.Chat keeps as the room's moderator role (R9, R13).
 */
export type MucAdminChange = { targetJid: string; reason?: string } & (
	| { kick: true }
	| { voice: boolean }
	| { moderator: true }
	| { affiliation: MucListAffiliation }
);

/** Whether Rocket.Chat made a change, or the error that answers the request */
export type MucAdminOutcome =
	| { ok: true }
	| { ok: false; condition: 'forbidden' | 'not-allowed' | 'item-not-found' | 'conflict' | 'internal-server-error' };

/** Who in a room holds an affiliation, or the error that answers the request */
export type MucAffiliationList =
	| { allowed: true; items: { jid: string; affiliation: MucListAffiliation }[] }
	| { allowed: false; condition: 'forbidden' | 'item-not-found' };

export type MucAdminError = { condition: 'bad-request' | 'forbidden' | 'not-allowed' | 'item-not-found'; text?: string };

const ROLES: ReadonlyArray<string> = ['moderator', 'participant', 'visitor', 'none'];
const AFFILIATIONS: ReadonlyArray<string> = ['owner', 'admin', 'member', 'none', 'outcast'];

const RANK: Record<MucListAffiliation, number> = { outcast: 0, none: 1, member: 2, admin: 3, owner: 4 };

/** Reads an admin request: changes on a `set`, one list on a `get` */
export function parseAdminQuery(iq: Element): MucAdminRequest | MucAdminError {
	const items: MucAdminItem[] = [];
	for (const item of iq.getChild('query', NS_MUC_ADMIN)?.getChildren('item') ?? []) {
		const { nick, jid, role, affiliation } = item.attrs;
		if ((role !== undefined && !ROLES.includes(role)) || (affiliation !== undefined && !AFFILIATIONS.includes(affiliation))) {
			return { condition: 'bad-request', text: 'Unknown role or affiliation' };
		}
		if ((role === undefined) === (affiliation === undefined)) {
			return { condition: 'bad-request', text: 'An item names either a role or an affiliation' };
		}
		items.push({
			...(nick && { nick }),
			...(jid && { jid }),
			...(role && { role: role as MucAdminItem['role'] }),
			...(affiliation && { affiliation: affiliation as MucListAffiliation }),
			...(item.getChildText('reason') && { reason: item.getChildText('reason') as string }),
		});
	}
	if (!items.length) {
		return { condition: 'bad-request', text: 'No item' };
	}
	if (iq.attrs.type === 'set') {
		return { kind: 'set', items };
	}
	const [only] = items;
	if (items.length > 1 || only.nick || only.jid || only.role === 'none') {
		return { condition: 'bad-request', text: 'A list is asked for with one role or affiliation' };
	}
	return { kind: 'list', ...(only.role && { role: only.role }), ...(only.affiliation && { affiliation: only.affiliation }) };
}

/**
 * Whether a moderator may give an occupant the role asked for: nobody ranked admin or above is kicked, silenced or demoted,
 * and only admins and owners make moderators (XEP-0045 §8.2, §8.4, §9.6, §9.7). Answers the refusal's condition, if any.
 */
export function roleChangeRefusal(
	requester: { affiliation: MucAffiliation; role: MucRole } | undefined,
	target: { affiliation: MucAffiliation },
	to: MucRole | 'none',
): MucAdminError['condition'] | undefined {
	if (requester?.role !== 'moderator') {
		return 'forbidden';
	}
	if (to === 'moderator') {
		return RANK[requester.affiliation] >= RANK.admin ? undefined : 'forbidden';
	}
	return RANK[target.affiliation] >= RANK.admin ? 'not-allowed' : undefined;
}

/** Whether a requester may give a user an affiliation: owners anything, admins only below admin and to someone below admin (XEP-0045 §9, §10) */
export function mayChangeAffiliation(requester: MucListAffiliation, target: MucListAffiliation, to: MucListAffiliation): boolean {
	if (requester === 'owner') {
		return true;
	}
	return requester === 'admin' && RANK[target] < RANK.admin && RANK[to] < RANK.admin;
}

/** Whether a requester may read a list: admins the member and ban lists, owners every list (XEP-0045 §9.2, §9.5, §10.5, §10.8) */
export function mayListAffiliation(requester: MucListAffiliation, list: MucListAffiliation): boolean {
	return requester === 'owner' || (requester === 'admin' && (list === 'member' || list === 'outcast'));
}

/** Whether a requester may read the occupants holding a role: moderators the voice list, admins the moderator list (XEP-0045 §8.5, §9.8) */
export function mayListRole(requester: { affiliation: MucAffiliation; role: MucRole } | undefined, list: MucRole): boolean {
	if (list === 'moderator') {
		return !!requester && RANK[requester.affiliation] >= RANK.admin;
	}
	return requester?.role === 'moderator';
}

/** The answer to a list request */
export function buildAdminList(
	iq: Element,
	items: { jid?: string; nick?: string; affiliation: MucListAffiliation; role?: MucRole | 'none' }[],
): Element {
	return xml(
		'iq',
		{ type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from },
		xml(
			'query',
			{ xmlns: NS_MUC_ADMIN },
			...items.map((item) => xml('item', { affiliation: item.affiliation, role: item.role, jid: item.jid, nick: item.nick })),
		),
	);
}
