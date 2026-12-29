import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { normalizeUserBareJid } from '../../jid/normalize.js';
import { domainOfJid } from './jid.js';
import { remoteAuthorUsername } from './remoteRoom.js';

/** Creates or refreshes the record of the remote account `jid` names; throws for anything that names no remote account. */
export async function createOrUpdateXMPPUser(options: { jid: string; name?: string }): Promise<IUser> {
	return upsert(normalizeUserBareJid(options.jid), options.name);
}

/** Creates or refreshes the record standing for an occupant of a remote room that never disclosed their real JID; the nick keeps its case, since a room tells nicks apart by it. */
export async function createOrUpdateRoomOccupant(nick: string, roomJid: string): Promise<IUser> {
	return upsert(remoteAuthorUsername({ roomJid, nick }), nick);
}

/** Creates or refreshes the record standing for an author in a remote room, under the name their nick gives (remote-muc R6). */
export async function createOrUpdateRemoteAuthor(params: { roomJid: string; nick: string; fromJid?: string }): Promise<IUser> {
	return upsert(remoteAuthorUsername(params), params.nick);
}

async function upsert(jid: string, name?: string): Promise<IUser> {
	const user = await Users.upsertXMPPUser(jid, domainOfJid(jid), name);

	if (!user) {
		throw new Error(`Failed to create or update XMPP user: ${jid}`);
	}

	return user;
}
