import type Element from 'ltx/lib/Element';

import type { MucJoinDecision } from '../config';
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
import { parseSecurityLabel } from '../xml/securityLabel';

export type MucOccupant = {
	nick: string;
	realJid: string;
	role: MucRole;
	/** Local (Rocket.Chat) occupants receive copies as events, not stanzas. */
	isLocal: boolean;
};

type BroadcastMessage = { fromNick: string; body: string; id?: string; replaceId?: string; securityLabel?: Element };

export type MucRoomEvents = {
	occupantJoined: (occupant: MucOccupant) => void;
	occupantLeft: (occupant: MucOccupant, reason: 'left' | 'kicked') => void;
	message: (params: {
		fromNick: string;
		fromJid: string;
		body: string;
		id?: string;
		replaceId?: string;
		securityLabel?: Element;
		raw: Element;
	}) => void;
};

export type MucRoomDeps = {
	/** Full room JID: `<localpart>@<mucSubdomain>.<domain>`. */
	roomJid: string;
	subject?: string;
	/** The XEP-0258 label sent with the subject */
	subjectLabel?: Element;
	send: (stanza: Element) => void;
	emit: <K extends keyof MucRoomEvents>(event: K, ...args: Parameters<MucRoomEvents[K]>) => void;
	authorizeJoin?: (params: { roomId: string; occupantJid: string; nick: string }) => Promise<MucJoinDecision>;
};

/** A hosted room (XEP-0045 subset): who is in it and what each occupant receives. */
export class MucRoom {
	private readonly occupants = new Map<string, MucOccupant>();

	private subject: string;

	private subjectLabel: Element | undefined;

	constructor(private readonly deps: MucRoomDeps) {
		this.subject = deps.subject ?? '';
		this.subjectLabel = deps.subjectLabel;
	}

	get roomJid(): string {
		return this.deps.roomJid;
	}

	get currentSubject(): string {
		return this.subject;
	}

	/** Takes a new subject, and the label it is sent with, and tells the occupants already in the room when either differs. */
	setSubject(subject: string, securityLabel?: Element): void {
		if (subject === this.subject && securityLabel?.toString() === this.subjectLabel?.toString()) {
			return;
		}
		this.subject = subject;
		this.subjectLabel = securityLabel;
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(buildSubjectMessage({ roomJid: this.roomJid, to: recipient.realJid, subject, securityLabel }));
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

		this.deps.send(buildSubjectMessage({ roomJid: this.roomJid, to: realJid, subject: this.subject, securityLabel: this.subjectLabel }));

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
		const securityLabel = parseSecurityLabel(message)?.label;
		this.broadcastMessage({ fromNick: occupant.nick, body, id: message.attrs.id, replaceId, securityLabel });
		this.deps.emit('message', {
			fromNick: occupant.nick,
			fromJid: occupant.realJid,
			body,
			id: message.attrs.id,
			replaceId,
			securityLabel,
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

	private broadcastPresence(occupant: MucOccupant, type?: 'unavailable'): void {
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
