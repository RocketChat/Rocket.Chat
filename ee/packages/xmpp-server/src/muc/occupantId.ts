import crypto from 'node:crypto';

/**
 * The XEP-0421 id of whoever joins `roomJid` from `realJid`: the same for every resource and nick of one account in
 * one room and across restarts, different from room to room, and telling nothing of the account (fmn-spiral-6
 * occupant-id R2).
 */
export function occupantIdOf(secret: string, roomJid: string, realJid: string): string {
	const slash = realJid.indexOf('/');
	const account = (slash < 0 ? realJid : realJid.slice(0, slash)).toLowerCase();
	return crypto.createHmac('sha256', secret).update(`occupant-id\0${roomJid.toLowerCase()}\0${account}`).digest('base64url').slice(0, 22);
}
