import { createHash } from 'node:crypto';

import { escapeLocalpart } from '../../jid/escaping.js';
import { normalizeRoomJid, normalizeUserBareJid } from '../../jid/normalize.js';
import { domainOfJid } from './jid.js';

/** The unique Rocket.Chat room name of the channel that mirrors a remote MUC, readable but distinct for every room JID. */
export function mirroredRoomName(roomJid: string): string {
	const hash = createHash('sha256').update(roomJid).digest('hex').slice(0, 8);
	return `${roomJid.replace(/[^0-9a-zA-Z-_.]/g, '_')}-${hash}`;
}

/** The name users see for the channel that mirrors a remote MUC, written the way Matrix rooms are. */
export function mirroredRoomDisplayName(roomJid: string): string {
	return `${roomJid.split('@')[0]}:${domainOfJid(roomJid)}`;
}

/** The address standing for a remote-room occupant whose real JID the room never disclosed; one per nick and room. */
export function perRoomOccupantJid(nick: string, roomJid: string): string {
	// Bracketed so escaping keeps the nick's outer whitespace: `alice` and `alice ` are different occupants
	const escapedNick = escapeLocalpart(`[${nick}]`).slice(1, -1);
	return `${escapedNick.replaceAll('#', '\\23')}#${roomJid}`;
}

/** The username of the record standing for an author in a remote room: the real JID the room disclosed, or one address per nick and room when it disclosed none (remote-muc R6). */
export function remoteAuthorUsername({ roomJid, nick, fromJid }: { roomJid: string; nick: string; fromJid?: string }): string {
	return fromJid ? normalizeUserBareJid(fromJid) : perRoomOccupantJid(nick, normalizeRoomJid(roomJid));
}
