import type { XMPPServer } from '../XMPPServer';
import { normalizeRoomJid } from '../jid/normalize';

/** How a remote room answered a join: accepted, refused with the room's error condition, or not within the time allowed */
export type RemoteJoinOutcome = { joined: true } | { joined: false; condition: string } | { joined: false; timedOut: true };

const sameRoom = (a: string, b: string): boolean => {
	try {
		return normalizeRoomJid(a) === normalizeRoomJid(b);
	} catch {
		return a === b;
	}
};

const sameUser = (a: string, b: string): boolean => a.split('/')[0].toLowerCase() === b.split('/')[0].toLowerCase();

/**
 * Waits for the room `roomJid` to accept or refuse the join of `localJid`, whoever started it (fmn-spiral-6 remote-rooms R3).
 * Listening starts at once, so a join started afterwards cannot answer before anyone listens; `cancel` stops it.
 */
export function awaitRemoteJoin(
	events: Pick<XMPPServer, 'on'>,
	{ localJid, roomJid, timeoutMs }: { localJid: string; roomJid: string; timeoutMs: number },
): { outcome: Promise<RemoteJoinOutcome>; cancel: () => void } {
	let stop = (): void => undefined;
	const outcome = new Promise<RemoteJoinOutcome>((resolve) => {
		const offJoined = events.on('muc.remoteJoined', (event) => {
			if (sameRoom(event.roomJid, roomJid) && sameUser(event.localJid, localJid)) {
				settle({ joined: true });
			}
		});
		const offFailed = events.on('muc.remoteJoinFailed', (event) => {
			if (sameRoom(event.roomJid, roomJid) && sameUser(event.localJid, localJid)) {
				settle({ joined: false, condition: event.condition });
			}
		});
		const timer = setTimeout(() => settle({ joined: false, timedOut: true }), timeoutMs);
		stop = () => {
			clearTimeout(timer);
			offJoined();
			offFailed();
		};
		function settle(result: RemoteJoinOutcome): void {
			stop();
			resolve(result);
		}
	});
	return { outcome, cancel: () => stop() };
}
