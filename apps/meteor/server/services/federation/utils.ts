import { ClientSafeError } from '@rocket.chat/core-services';
import { isRoomXMPPFederated, isUserXMPPFederated } from '@rocket.chat/core-typings';
import type { IRoom } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import { isBareJid, normalizeBareJid } from '@rocket.chat/tools';
import { normalizeDomain } from '@rocket.chat/xmpp-server';

import { settings } from '../../settings';

export function isFederationEnabled(): boolean {
	return settings.get<boolean>('Federation_Service_Enabled');
}

export function isXMPPServerEnabled(): boolean {
	return settings.get<boolean>('XMPP_Server_Enabled') && isServableDomain(settings.get<string>('XMPP_Server_Domain'));
}

/** Keeps an XMPP room read-only while the server is off (configuration-and-lifecycle R16). */
export function throwIfXMPPRoomIsReadOnly(room: Partial<IRoom>): void {
	if (isRoomXMPPFederated(room) && !isXMPPServerEnabled()) {
		throw new ClientSafeError('error-xmpp-federation-disabled', 'XMPP federation is not enabled');
	}
}

/** Whether the XMPP server would start with `domain`, so a blank or malformed one counts as unset. */
function isServableDomain(domain: string): boolean {
	try {
		normalizeDomain(domain);
		return true;
	} catch {
		return false;
	}
}

const jidKey = (username: string): string => (normalizeBareJid(username) ?? username).toLowerCase();

/**
 * Each username as the record it names: a JID-shaped one a user of this server holds becomes
 * that user's username, however the JID was spelled, and any other JID becomes the XMPP account
 * it names, listed in `jids`.
 */
export async function resolveXMPPUsernames(usernames: string[]): Promise<{ usernames: string[]; jids: string[] }> {
	const typedJids = usernames.filter(isBareJid);
	if (!typedJids.length) {
		return { usernames, jids: [] };
	}
	const spellings = [...new Set(typedJids.flatMap((jid) => [jid, normalizeBareJid(jid) ?? jid]))];
	const holders = await Users.findByUsernamesIgnoringCase(spellings, { projection: { username: 1, xmppFederation: 1 } }).toArray();
	const localUsernames = holders.flatMap((user) => (user.username && !isUserXMPPFederated(user) ? [user.username] : []));

	const jids = new Set<string>();
	const resolved = usernames.map((username) => {
		const jid = normalizeBareJid(username);
		if (!jid) {
			return username;
		}
		const holder = localUsernames.includes(username) ? username : localUsernames.find((local) => jidKey(local) === jidKey(jid));
		if (holder) {
			return holder;
		}
		jids.add(jid);
		return jid;
	});
	return { usernames: resolved, jids: [...jids] };
}

/** The XMPP accounts the usernames name: shaped like a bare JID, and not held by a user of this server. */
export async function filterXMPPJids(usernames: string[]): Promise<string[]> {
	return (await resolveXMPPUsernames(usernames)).jids;
}

export function throwIfFederationNotEnabled(): void {
	if (!isFederationEnabled()) {
		throw new Error('Federation is not enabled');
	}
}

export class FederationMatrixInvalidConfigurationError extends Error {
	constructor(cause?: string) {
		// oxlint-disable-next-line prefer-template
		const message = 'Federation configuration is invalid' + (cause ? ',' + cause[0].toLowerCase() + cause.slice(1) : '');

		super(message);

		this.name = 'FederationMatrixInvalidConfiguration';
	}
}
