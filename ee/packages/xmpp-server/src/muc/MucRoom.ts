import type Element from 'ltx/lib/Element.js';

import type { ChatStateTarget, OutboundChatStates } from '../chatstates/OutboundChatStates.js';
import type { MucJoinDecision } from '../config.js';
import type { MucLeaveReason } from '../events.js';
import { normalizeUserBareJid, normalizeUserFullJid } from '../jid/normalize.js';
import { parseChatState } from '../xml/chatStates.js';
import type { ChatState } from '../xml/chatStates.js';
import { parseReplaceId } from '../xml/correction.js';
import { buildStanzaError } from '../xml/errors.js';
import {
	buildDestroyPresence,
	buildGroupchatChatState,
	buildGroupchatMessage,
	buildMediatedInvite,
	buildOccupantPresence,
	buildSubjectMessage,
	MUC_STATUS,
	parseJoinPresence,
	splitOccupantJid,
} from './stanzas.js';
import type { MucRole, MucStatusCode } from './stanzas.js';

const userOf = (jid: string): string | undefined => {
	try {
		return normalizeUserBareJid(jid);
	} catch {
		return undefined;
	}
};

const fullJidKey = (jid: string): string => {
	try {
		return normalizeUserFullJid(jid);
	} catch {
		return jid;
	}
};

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
	message: (params: {
		fromNick: string;
		fromJid: string;
		body: string;
		id?: string;
		replaceId?: string;
		chatState?: ChatState;
		raw: Element;
	}) => void;
	chatStateReceived: (params: { fromNick: string; fromJid: string; chatState: ChatState; raw: Element }) => void;
};

export type MucRoomDeps = {
	/** Full room JID: `<localpart>@<mucSubdomain>.<domain>`. */
	roomJid: string;
	subject?: string;
	send: (stanza: Element) => void;
	emit: <K extends keyof MucRoomEvents>(event: K, ...args: Parameters<MucRoomEvents[K]>) => void;
	authorizeJoin?: (params: { roomId: string; occupantJid: string; nick: string }) => Promise<MucJoinDecision>;
	/** Decides the chat states that local members' activity and messages carry, across every room and DM. */
	chatStates: Pick<OutboundChatStates, 'reportActivity' | 'sendingMessage' | 'memberLeft'>;
	/** Whether the room relays the chat states its remote occupants send (chat-states R12). */
	chatStatesEnabled: () => boolean;
};

/** A hosted room (XEP-0045 subset): who is in it and what each occupant receives. */
export class MucRoom {
	private readonly occupants = new Map<string, MucOccupant>();

	private subject: string;

	private destroyed = false;

	private bansIssued = 0;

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

	/** The occupants a user is in the room as, whatever nick, resource or letter case their JID arrived with. */
	findOccupantsByJid(bareJid: string): MucOccupant[] {
		const user = userOf(bareJid);
		if (!user) {
			return [];
		}
		return [...this.occupants.values()].filter((occupant) => userOf(occupant.realJid) === user);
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
			this.endChatSession(occupant);
			this.broadcastPresence(occupant, 'unavailable');
		}
	}

	/** Sends every remote occupant the chat state, if any, that a local member's activity calls for, from the member's nick (chat-states R7). */
	reportLocalActivity({ nick, typing }: { nick: string; typing: boolean }): void {
		const member = this.localOccupant(nick);
		const chatState = member && this.deps.chatStates.reportActivity(this.chatStateTarget(member), { typing });
		if (chatState) {
			this.broadcastChatState({ fromNick: nick, chatState });
		}
	}

	/** Sends the `<paused/>` that ends a local member's `<composing/>` once they stop reporting typing (chat-states R18). */
	sendLocalPaused(memberJid: string): void {
		const member = this.listOccupants().find((occupant) => occupant.isLocal && occupant.realJid === memberJid);
		if (member) {
			this.broadcastChatState({ fromNick: member.nick, chatState: 'paused' });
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
			const bansBefore = this.bansIssued;
			const decision = await this.deps.authorizeJoin({ roomId: this.roomId, occupantJid: realJid, nick: parsed.nick });
			if (this.destroyed) {
				this.deps.send(buildStanzaError(presence, 'forbidden', 'auth'));
				return;
			}
			if (!decision.allow) {
				this.deps.send(buildStanzaError(presence, decision.reason === 'members-only' ? 'registration-required' : 'forbidden', 'auth'));
				return;
			}
			// A ban issued while this join was being authorized may be for its user
			if (this.bansIssued !== bansBefore) {
				return this.handleJoin(presence);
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
		const occupant = [...this.occupants.values()].find((o) => o.realJid === from);
		if (!occupant) {
			return;
		}

		const body = message.getChildText('body');
		const chatState = parseChatState(message);
		const relayedChatState = this.deps.chatStatesEnabled() ? chatState : undefined;
		const { id } = message.attrs;
		if (!body) {
			if (relayedChatState) {
				this.broadcastChatState({ fromNick: occupant.nick, chatState: relayedChatState, id });
			}
			if (chatState) {
				this.deps.emit('chatStateReceived', { fromNick: occupant.nick, fromJid: occupant.realJid, chatState, raw: message });
			}
			return;
		}

		const replaceId = parseReplaceId(message);
		this.broadcastMessage({ fromNick: occupant.nick, body, id, replaceId, chatState: relayedChatState });
		this.deps.emit('message', {
			fromNick: occupant.nick,
			fromJid: occupant.realJid,
			body,
			id,
			replaceId,
			chatState,
			raw: message,
		});
	}

	/** Broadcasts a message authored on the Rocket.Chat side into the room, with the chat state its author's messages carry (chat-states R11). */
	broadcastFromLocal(message: BroadcastMessage): void {
		const member = this.localOccupant(message.fromNick);
		const chatState = member && this.deps.chatStates.sendingMessage(this.chatStateTarget(member));
		this.broadcastMessage({ ...message, chatState });
	}

	kick(nick: string, _reason?: string): void {
		this.remove(nick, 'kicked');
	}

	/** Removes a user banned in Rocket.Chat from every nick they occupy, and keeps out a join of theirs still being authorized (XEP-0045 §9.1). */
	ban(bareJid: string): void {
		this.bansIssued++;
		for (const occupant of this.findOccupantsByJid(bareJid)) {
			this.remove(occupant.nick, 'banned');
		}
	}

	/** Tells every remote occupant the room is gone, ends its local members' chat states, and empties it. */
	destroy(): void {
		this.destroyed = true;
		for (const occupant of this.occupants.values()) {
			if (occupant.isLocal) {
				this.endChatSession(occupant);
			} else {
				this.deps.send(buildDestroyPresence({ roomJid: this.roomJid, nick: occupant.nick, to: occupant.realJid }));
			}
		}
		this.occupants.clear();
	}

	private remove(nick: string, reason: 'kicked' | 'banned'): void {
		const occupant = this.occupants.get(nick);
		if (!occupant) {
			return;
		}
		const status = reason === 'banned' ? MUC_STATUS.banned : MUC_STATUS.kicked;
		const notice = (to: string, statusCodes: MucStatusCode[]) =>
			buildOccupantPresence({
				roomJid: this.roomJid,
				nick: occupant.nick,
				to,
				role: occupant.role,
				...(reason === 'banned' && { affiliation: 'outcast' as const }),
				type: 'unavailable',
				statusCodes,
			});

		if (!occupant.isLocal) {
			this.deps.send(notice(occupant.realJid, [status, MUC_STATUS.selfPresence]));
		}
		this.occupants.delete(nick);
		this.endChatSession(occupant);
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(notice(recipient.realJid, [status]));
		}
		this.deps.emit('occupantLeft', occupant, reason);
	}

	/** Takes out, and returns, every nick a remote real JID holds once it can no longer be delivered to (hosted-muc R22). */
	removeUnreachable(realJid: string): MucOccupant[] {
		const target = fullJidKey(realJid);
		const unreachable = this.remoteOccupants().filter((o) => fullJidKey(o.realJid) === target);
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

	/** Hands a remote occupant's nick to a Rocket.Chat member, telling them and the others it was taken (hosted-muc R23). */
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

	private broadcastMessage(message: BroadcastMessage & { chatState?: ChatState }): void {
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(buildGroupchatMessage({ ...message, roomJid: this.roomJid, to: recipient.realJid }));
		}
	}

	private broadcastChatState(chatState: { fromNick: string; chatState: ChatState; id?: string }): void {
		for (const recipient of this.remoteOccupants()) {
			this.deps.send(buildGroupchatChatState({ ...chatState, roomJid: this.roomJid, to: recipient.realJid }));
		}
	}

	/** Their `unavailable` ends a local member's `<composing/>` for the occupants, so no `<paused/>` should follow it (chat-states R18). */
	private endChatSession(occupant: MucOccupant): void {
		if (occupant.isLocal) {
			this.deps.chatStates.memberLeft(this.chatStateTarget(occupant));
		}
	}

	private chatStateTarget(member: MucOccupant): Extract<ChatStateTarget, { kind: 'room' }> {
		return { kind: 'room', memberJid: member.realJid, roomJid: this.roomJid };
	}

	private localOccupant(nick: string): MucOccupant | undefined {
		const occupant = this.occupants.get(nick);
		return occupant?.isLocal ? occupant : undefined;
	}

	private remoteOccupants(): MucOccupant[] {
		return [...this.occupants.values()].filter((occupant) => !occupant.isLocal);
	}
}
