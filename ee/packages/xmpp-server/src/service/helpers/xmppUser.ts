import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { domainOfJid } from './jid.js';
import { perRoomOccupantJid } from './remoteRoom.js';
import { normalizeRoomJid, normalizeUserBareJid } from '../../jid/normalize.js';

/** Creates or refreshes the record of the remote account `jid` names; throws for anything that names no remote account. */
export async function createOrUpdateXMPPUser(options: { jid: string; name?: string }): Promise<IUser> {
	return upsert(normalizeUserBareJid(options.jid), options.name);
}

/** Creates or refreshes the record standing for an occupant of a remote room that never disclosed their real JID; the nick keeps its case, since a room tells nicks apart by it. */
export async function createOrUpdateRoomOccupant(nick: string, roomJid: string): Promise<IUser> {
	return upsert(perRoomOccupantJid(nick, normalizeRoomJid(roomJid)), nick);
}

async function upsert(jid: string, name?: string): Promise<IUser> {
	const user = await Users.upsertXMPPUser(jid, domainOfJid(jid), name);

	if (!user) {
		throw new Error(`Failed to create or update XMPP user: ${jid}`);
	}

	return user;
}
