import type { IAbacAttributeDefinition, IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { domainOfJid } from './jid';
import { perRoomOccupantJid } from './remoteRoom';
import { normalizeRoomJid, normalizeUserBareJid } from '../../jid/normalize';

/** What the server of `origin` is cleared for; a remote user holds exactly that (security-labels ADR SL-0003) */
export type PeerClearanceOf = (origin: string) => Promise<IAbacAttributeDefinition[] | undefined>;

/** Creates or refreshes the record of the remote account `jid` names; throws for anything that names no remote account. */
export async function createOrUpdateXMPPUser(options: { jid: string; name?: string; clearanceOf?: PeerClearanceOf }): Promise<IUser> {
	return upsert(normalizeUserBareJid(options.jid), options.name, options.clearanceOf);
}

/** Creates or refreshes the record standing for an occupant of a remote room that never disclosed their real JID; the nick keeps its case, since a room tells nicks apart by it. */
export async function createOrUpdateRoomOccupant(nick: string, roomJid: string, clearanceOf?: PeerClearanceOf): Promise<IUser> {
	return upsert(perRoomOccupantJid(nick, normalizeRoomJid(roomJid)), nick, clearanceOf);
}

async function upsert(jid: string, name?: string, clearanceOf?: PeerClearanceOf): Promise<IUser> {
	const origin = domainOfJid(jid);
	const user = await Users.upsertXMPPUser(jid, origin, name, await clearanceOf?.(origin));

	if (!user) {
		throw new Error(`Failed to create or update XMPP user: ${jid}`);
	}

	return user;
}
