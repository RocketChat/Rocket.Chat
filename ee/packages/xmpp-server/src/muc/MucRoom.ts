import type Element from 'ltx/lib/Element';

import type { MucJoinDecision } from '../config';
import type { MucLeaveReason } from '../events';
import {
	buildGroupchatMessage,
	buildMediatedInvite,
	buildOccupantPresence,
	buildSubjectMessage,
	MUC_STATUS,
	parseJoinPresence,
	splitOccupantJid,
} from './stanzas';
import type { MucRole, MucStatusCode } from './stanzas';
import { parseReplaceId } from '../xml/correction';
import { buildStanzaError } from '../xml/errors';

export type MucOccupant = {
	nick: string;
	realJid: string;
	role: MucRole;
	/** Local (Rocket.Chat) occupants receive copies as events, not stanzas. */
	isLocal: boolean;
};

type BroadcastMessage = { fromNick: string; body: string; id?: string; replaceId?: string };

export type MucRoomEvents = {
	occupantJoined: (occupant: MucOccupant) => void;
	occupantLeft: (occupant: MucOccupant, reason: MucLeaveReason) => void;
	message: (params: { fromNick: string; fromJid: string; body: string; id?: string; replaceId?: string; raw: Element }) => void;
};

export type MucRoomDeps = {
	/** Full room JID: `<localpart>@<mucSubdomain>.<domain>`. */
	roomJid: string;
	subject?: string;
	send: (stanza: Element) => void;
	emit: <K extends keyof MucRoomEvents>(event: K, ...args: Parameters<MucRoomEvents[K]>) => void;
	authorizeJoin?: (params: { roomId: string; occupantJid: string; nick: string }) => Promise<MucJoinDecision>;
};

/** A hosted room (XEP-0045 subset): who is in it and what each occupant receives. */
export class MucRoom {
	private readonly occupants = new Map<string, MucOccupant>();

	private subject: string;

	constructor(private readonly deps: MucRoomDeps) {
		this.subject = deps.subject ?? '';
	}

	get roomJid(): string {
		return this.deps.roomJid;
	}

	get currentSubject(): string {
		return this.subject;
	}

	/** Takes a new subject and tells the occupants already in the room when it differs. */
	setSubject(subject: string): void {
		if (subject === this.subject) {
			return;
		}
		this.subject = subject;
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(buildSubjectMessage({ roomJid: this.roomJid, to: recipient.realJid, subject }));
		}
	}

	get roomId(): string {
		return this.deps.roomJid.split('@')[0];
	}

	listOccupants(): MucOccupant[] {
		return [...this.occupants.values()];
	}

	findOccupantByJid(bareJid: string): MucOccupant | undefined {
		return [...this.occupants.values()].find((occupant) => occupant.realJid.split('/')[0] === bareJid);
	}

	addLocalOccupant(params: { nick: string; realJid: string; role?: MucRole }): void {
		const holder = this.occupants.get(params.nick);
		if (holder && !holder.isLocal) {
			this.displace(holder);
		}
		const occupant: MucOccupant = { nick: params.nick, realJid: params.realJid, role: params.role ?? 'participant', isLocal: true };
		this.occupants.set(params.nick, occupant);
		this.broadcastPresence(occupant);
	}

	invite(params: { inviteeJid: string; inviterJid: string; reason?: string }): void {
		this.deps.send(
			buildMediatedInvite({
				roomJid: this.roomJid,
				inviterJid: params.inviterJid,
				to: params.inviteeJid,
				reason: params.reason,
			}),
		);
	}

	removeLocalOccupant(nick: string): void {
		const occupant = this.occupants.get(nick);
		if (occupant) {
			this.occupants.delete(nick);
			this.broadcastPresence(occupant, 'unavailable');
		}
	}

	async handleJoin(presence: Element): Promise<void> {
		const parsed = parseJoinPresence(presence);
		const realJid = presence.attrs.from;
		if (!parsed || !realJid) {
			return;
		}

		const nickHeldByAnother = () => {
			const holder = this.occupants.get(parsed.nick);
			return holder !== undefined && holder.realJid !== realJid;
		};
		if (nickHeldByAnother()) {
			this.deps.send(buildStanzaError(presence, 'conflict', 'cancel'));
			return;
		}

		let role: MucRole = 'participant';
		if (this.deps.authorizeJoin) {
			const decision = await this.deps.authorizeJoin({ roomId: this.roomId, occupantJid: realJid, nick: parsed.nick });
			if (!decision.allow) {
				this.deps.send(buildStanzaError(presence, decision.reason === 'members-only' ? 'registration-required' : 'forbidden', 'auth'));
				return;
			}
			// Another join may have taken the nick while this one was being authorized
			if (nickHeldByAnother()) {
				this.deps.send(buildStanzaError(presence, 'conflict', 'cancel'));
				return;
			}
			role = decision.role ?? role;
		}

		const occupant: MucOccupant = { nick: parsed.nick, realJid, role, isLocal: false };

		// XEP-0045 §7.2.2: the newcomer gets every occupant's presence before its own self-presence
		for (const other of this.occupants.values()) {
			if (other.nick === occupant.nick) {
				continue;
			}
			this.deps.send(
				buildOccupantPresence({ roomJid: this.roomJid, nick: other.nick, to: realJid, realJid: other.realJid, role: other.role }),
			);
		}

		this.occupants.set(parsed.nick, occupant);
		this.broadcastPresence(occupant);

		// Never 201: the room is always created on the Rocket.Chat side before anyone can join,
		// and 201 would send clients into the room-configuration flow.
		this.deps.send(
			buildOccupantPresence({
				roomJid: this.roomJid,
				nick: occupant.nick,
				to: realJid,
				realJid,
				role: occupant.role,
				statusCodes: [MUC_STATUS.selfPresence],
			}),
		);

		this.deps.send(buildSubjectMessage({ roomJid: this.roomJid, to: realJid, subject: this.subject }));

		this.deps.emit('occupantJoined', occupant);
	}

	handleLeave(presence: Element): void {
		const [, nick] = splitOccupantJid(presence.attrs.to ?? '');
		const occupant = nick && this.occupants.get(nick);
		if (!occupant || occupant.realJid !== presence.attrs.from) {
			return;
		}
		this.occupants.delete(occupant.nick);
		this.broadcastPresence(occupant, 'unavailable');
		this.deps.emit('occupantLeft', occupant, 'left');
	}

	handleGroupchatMessage(message: Element): void {
		// A participant addresses the room with their real JID as `from`; identify the occupant by it.
		const from = message.attrs.from ?? '';
		const body = message.getChildText('body');
		const occupant = [...this.occupants.values()].find((o) => o.realJid === from);
		if (!occupant || !body) {
			return;
		}

		const replaceId = parseReplaceId(message);
		this.broadcastMessage({ fromNick: occupant.nick, body, id: message.attrs.id, replaceId });
		this.deps.emit('message', {
			fromNick: occupant.nick,
			fromJid: occupant.realJid,
			body,
			id: message.attrs.id,
			replaceId,
			raw: message,
		});
	}

	/** Broadcasts a message authored on the Rocket.Chat side into the room. */
	broadcastFromLocal(message: BroadcastMessage): void {
		this.broadcastMessage(message);
	}

	kick(nick: string, _reason?: string): void {
		const occupant = this.occupants.get(nick);
		if (!occupant) {
			return;
		}
		const notice = (to: string, statusCodes: MucStatusCode[]) =>
			buildOccupantPresence({ roomJid: this.roomJid, nick: occupant.nick, to, role: occupant.role, type: 'unavailable', statusCodes });

		if (!occupant.isLocal) {
			this.deps.send(notice(occupant.realJid, [MUC_STATUS.kicked, MUC_STATUS.selfPresence]));
		}
		this.occupants.delete(nick);
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(notice(recipient.realJid, [MUC_STATUS.kicked]));
		}
		this.deps.emit('occupantLeft', occupant, 'kicked');
	}

	/** Takes out, and returns, every nick a remote real JID holds once it can no longer be delivered to (hosted-muc R19). */
	removeUnreachable(realJid: string): MucOccupant[] {
		const unreachable = this.remoteOccupants().filter((o) => o.realJid === realJid);
		// All of them leave before any removal is announced, so none is announced to another of them
		for (const occupant of unreachable) {
			this.occupants.delete(occupant.nick);
		}
		for (const occupant of unreachable) {
			this.broadcastPresence(occupant, 'unavailable', [MUC_STATUS.removedForError]);
			this.deps.emit('occupantLeft', occupant, 'unreachable');
		}
		return unreachable;
	}

	/** Hands a remote occupant's nick to a Rocket.Chat member, telling them and the others it was taken (hosted-muc R20). */
	private displace(occupant: MucOccupant): void {
		this.occupants.delete(occupant.nick);
		this.broadcastPresence(occupant, 'unavailable', [MUC_STATUS.kicked]);
		this.deps.send(
			buildOccupantPresence({
				roomJid: this.roomJid,
				nick: occupant.nick,
				to: occupant.realJid,
				realJid: occupant.realJid,
				role: occupant.role,
				type: 'unavailable',
				statusCodes: [MUC_STATUS.selfPresence, MUC_STATUS.kicked],
			}),
		);
		this.deps.emit('occupantLeft', occupant, 'displaced');
	}

	private broadcastPresence(occupant: MucOccupant, type?: 'unavailable', statusCodes?: MucStatusCode[]): void {
		for (const recipient of this.remoteOccupants()) {
			if (recipient.nick === occupant.nick) {
				continue;
			}
			this.deps.send(
				buildOccupantPresence({
					roomJid: this.roomJid,
					nick: occupant.nick,
					to: recipient.realJid,
					realJid: occupant.realJid,
					role: occupant.role,
					type,
					statusCodes,
				}),
			);
		}
	}

	private broadcastMessage(message: BroadcastMessage): void {
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(buildGroupchatMessage({ ...message, roomJid: this.roomJid, to: recipient.realJid }));
		}
	}

	private remoteOccupants(): MucOccupant[] {
		return [...this.occupants.values()].filter((occupant) => !occupant.isLocal);
	}
}
