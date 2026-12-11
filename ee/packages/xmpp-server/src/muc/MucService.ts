import type { Emitter } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element';

import type { ResolvedXMPPServerConfig } from '../config';
import type { XMPPServerEventMap } from '../events';
import type { MucRoomDescription } from '../iq/disco';
import { normalizeRoomJid, normalizeUserBareJid } from '../jid/normalize';
import type { Logger } from '../logger';
import { MucRoom } from './MucRoom';
import type { MucRoomEvents } from './MucRoom';
import type { MucRoomSettings } from './standing';
import { parseMucInvite, splitOccupantJid } from './stanzas';
import { buildStanzaError } from '../xml/errors';
import { NS_MUC } from '../xml/namespaces';

export type MucServiceDeps = {
	config: ResolvedXMPPServerConfig;
	events: Emitter<XMPPServerEventMap>;
	logger: Logger;
	send: (stanza: Element) => void;
};

/** Registry of hosted rooms: routes MUC-domain stanzas to them and lists the public ones. */
export class MucService {
	private readonly rooms = new Map<string, MucRoom>();

	/** Rooms that disco#items advertises; private ones stay hidden but remain routable. */
	private readonly publicRooms = new Set<string>();

	private readonly logger: Logger;

	constructor(private readonly deps: MucServiceDeps) {
		this.logger = deps.logger.child({ component: 'muc' });
	}

	createRoom(params: { roomId: string; public?: boolean; subject?: string; subjectLabel?: Element; settings?: MucRoomSettings }): MucRoom {
		if (params.public !== undefined) {
			if (params.public) {
				this.publicRooms.add(params.roomId);
			} else {
				this.publicRooms.delete(params.roomId);
			}
		}

		const existing = this.rooms.get(params.roomId);
		if (existing) {
			if (params.settings) {
				existing.configure(params.settings);
			}
			if (params.subject !== undefined) {
				void existing.setSubject(params.subject, params.subjectLabel).catch((err) => this.logger.error({ err }, 'MUC subject failed'));
			}
			return existing;
		}

		const roomJid = `${params.roomId}@${this.deps.config.mucDomain}`;
		const room = new MucRoom({
			roomJid,
			occupantIdSecret: this.deps.config.occupantIdSecret,
			subject: params.subject,
			subjectLabel: params.subjectLabel,
			settings: params.settings,
			send: this.deps.send,
			authorizeJoin: this.deps.config.delegates.authorizeMucJoin,
			authorizeMessage: this.deps.config.delegates.authorizeMucMessage,
			authorizeDelivery: this.deps.config.delegates.authorizeLabelDelivery,
			history: this.deps.config.delegates.roomHistory,
			archiveIdOf: this.deps.config.delegates.archiveIdOf,
			archive: this.deps.config.delegates.queryRoomArchive,
			...(this.deps.config.roomAdministration && {
				administer: this.deps.config.delegates.administerRoom,
				listAffiliation: this.deps.config.delegates.listRoomAffiliation,
				changeSubject: this.deps.config.delegates.changeRoomSubject,
				roomConfiguration: this.deps.config.delegates.roomConfiguration,
				configure: this.deps.config.delegates.configureRoom,
				destroy: this.deps.config.delegates.destroyRoom,
				requestMembership: this.deps.config.delegates.requestMembership,
			}),
			// Giving up a membership is the only way a remote member leaves a room for good (fmn-spiral-6 managed-rooms R16)
			cancelMembership: this.deps.config.delegates.cancelMembership,
			securityLabelsOn: this.deps.config.securityLabelsOn,
			decisionTimeoutMs: this.deps.config.mucDecisionTimeoutMs,
			emit: (event, ...args) => this.forwardRoomEvent(params.roomId, event, args),
		});
		this.rooms.set(params.roomId, room);
		return room;
	}

	/** Describes a hosted room for disco#info; undefined when the room is unknown. */
	describeRoom(roomId: string): MucRoomDescription | undefined {
		const room = this.rooms.get(roomId);
		if (!room) {
			return undefined;
		}
		return {
			roomId,
			public: this.publicRooms.has(roomId),
			subject: room.currentSubject,
			subjectLabelled: room.hasSubjectLabel,
			occupants: room.listOccupants().map((occupant) => occupant.realJid.split('/')[0]),
			...room.currentSettings,
			archive: !!this.deps.config.delegates.queryRoomArchive,
		};
	}

	/** Answers an archive query to a hosted room; one to anything else is not the room service's to answer (fmn-spiral-6 history R5). */
	answerArchiveQuery(iq: Element): Promise<Element> | undefined {
		return this.answerRoomQuery(iq, (room) => room.answerArchiveQuery(iq));
	}

	/** Answers an admin request to a hosted room (fmn-spiral-6 managed-rooms R9) */
	answerAdminQuery(iq: Element): Promise<Element> | undefined {
		return this.answerRoomQuery(iq, (room) => room.answerAdminQuery(iq));
	}

	/** Answers an owner request to a hosted room (fmn-spiral-6 managed-rooms R11) */
	answerOwnerQuery(iq: Element): Promise<Element> | undefined {
		return this.answerRoomQuery(iq, (room) => room.answerOwnerQuery(iq));
	}

	/** Answers a membership request to a hosted room (fmn-spiral-6 managed-rooms R12) */
	answerRegisterQuery(iq: Element): Promise<Element> | undefined {
		return this.answerRoomQuery(iq, (room) => room.answerRegisterQuery(iq));
	}

	/** Answers a ping to an occupant JID of a hosted room (XEP-0410); one to anything else is not the room service's to answer */
	answerOccupantPing(iq: Element): Element | undefined {
		const [roomJid, nick] = splitOccupantJid(iq.attrs.to ?? '');
		const at = roomJid.indexOf('@');
		if (at <= 0 || !nick || roomJid.slice(at + 1) !== this.deps.config.mucDomain) {
			return undefined;
		}
		const room = this.rooms.get(roomJid.slice(0, at));
		return room ? room.answerSelfPing(iq) : buildStanzaError(iq, 'item-not-found', 'cancel');
	}

	/** Hands a query to a hosted room's bare JID to the room; one to anything else is not the room service's to answer */
	private answerRoomQuery(iq: Element, answer: (room: MucRoom) => Promise<Element>): Promise<Element> | undefined {
		const to = iq.attrs.to ?? '';
		const at = to.indexOf('@');
		if (at <= 0 || to.includes('/') || to.slice(at + 1) !== this.deps.config.mucDomain) {
			return undefined;
		}
		const room = this.rooms.get(to.slice(0, at));
		return room ? answer(room) : Promise.resolve(buildStanzaError(iq, 'item-not-found', 'cancel'));
	}

	/** Closes a hosted room and forgets it */
	destroyRoom(roomId: string, reason?: string): void {
		this.rooms.get(roomId)?.close(reason);
		this.rooms.delete(roomId);
		this.publicRooms.delete(roomId);
	}

	getRoom(roomId: string): MucRoom | undefined {
		return this.rooms.get(roomId);
	}

	listPublicRooms(): { jid: string; name?: string }[] {
		return [...this.rooms.entries()].filter(([roomId]) => this.publicRooms.has(roomId)).map(([, room]) => ({ jid: room.roomJid }));
	}

	/**
	 * Handles a message or presence addressed to the MUC service domain; IQs are left to the
	 * router. Every message and presence is consumed, so none is taken for a DM or a contact's presence.
	 */
	handleStanza(stanza: Element): boolean {
		if (stanza.name !== 'message' && stanza.name !== 'presence') {
			return false;
		}
		// RFC 6120 §8.3.1: an error is never answered
		if (stanza.attrs.type === 'error') {
			return true;
		}

		const [roomJid] = splitOccupantJid(stanza.attrs.to ?? '');
		const at = roomJid.indexOf('@');
		const room = at > 0 ? this.rooms.get(roomJid.slice(0, at)) : undefined;

		if (stanza.name === 'presence') {
			this.handlePresence(stanza, room, at > 0);
		} else if (stanza.attrs.type === 'groupchat' && room) {
			void room.handleGroupchatMessage(stanza).catch((err) => this.logger.error({ err }, 'MUC message failed'));
		} else {
			this.deps.send(buildStanzaError(stanza, room ? 'feature-not-implemented' : 'item-not-found', 'cancel'));
		}
		return true;
	}

	/** Joins and leaves only: rooms take part in no presence subscription and answer no probe. */
	private handlePresence(stanza: Element, room: MucRoom | undefined, namesRoom: boolean): void {
		const { type } = stanza.attrs;
		if (type === 'unavailable') {
			room?.handleLeave(stanza);
		} else if (type === undefined && room) {
			void room.handleJoin(stanza).catch((err) => this.logger.error({ err }, 'MUC join failed'));
		} else if (type === undefined && namesRoom && stanza.getChild('x', NS_MUC)) {
			this.deps.send(buildStanzaError(stanza, 'forbidden', 'auth'));
		}
	}

	/** Detects and emits a MUC invitation addressed to a local user. */
	handlePossibleInvite(stanza: Element, localRecipientJid: string): boolean {
		if (stanza.name !== 'message') {
			return false;
		}
		const invite = parseMucInvite(stanza, localRecipientJid);
		if (!invite) {
			return false;
		}
		let roomJid: string;
		try {
			roomJid = normalizeRoomJid(invite.roomJid);
		} catch (err) {
			this.logger.warn({ err, roomJid: invite.roomJid }, 'Dropping MUC invite with an invalid room JID');
			return true;
		}
		if (this.isOnOurDomains(roomJid)) {
			this.logger.warn({ roomJid, from: stanza.attrs.from }, 'Dropping MUC invite naming a room on our own domain');
			return true;
		}
		this.deps.events.emit('muc.inviteReceived', { ...invite, roomJid, fromJid: this.inviterOf(invite.fromJid, roomJid) });
		return true;
	}

	/** The remote account that sent an invitation; the room stands in when the invitation names none, or names one of ours. */
	private inviterOf(fromJid: string, roomJid: string): string {
		let inviter: string;
		try {
			inviter = normalizeUserBareJid(fromJid);
		} catch {
			return roomJid;
		}
		return this.isOnOurDomains(inviter) || normalizeRoomJid(inviter) === roomJid ? roomJid : inviter;
	}

	/** Whether a normalized bare JID belongs to this server rather than a remote one. */
	private isOnOurDomains(bareJid: string): boolean {
		const domain = bareJid.slice(bareJid.lastIndexOf('@') + 1);
		return domain === this.deps.config.domain || domain === this.deps.config.mucDomain;
	}

	private forwardRoomEvent(roomId: string, event: string, args: unknown[]): void {
		switch (event) {
			case 'occupantJoined': {
				const [occupant] = args as [{ nick: string; realJid: string; role: string }];
				this.deps.events.emit('muc.occupantJoined', { roomId, nick: occupant.nick, jid: occupant.realJid, role: occupant.role });
				break;
			}
			case 'occupantLeft': {
				const [occupant, reason] = args as [{ nick: string; realJid: string }, 'left' | 'kicked'];
				this.deps.events.emit('muc.occupantLeft', { roomId, nick: occupant.nick, jid: occupant.realJid, reason });
				break;
			}
			case 'message': {
				const [msg] = args as Parameters<MucRoomEvents['message']>;
				this.deps.events.emit('muc.messageReceived', { roomId, ...msg });
				break;
			}
			default:
				break;
		}
	}
}
