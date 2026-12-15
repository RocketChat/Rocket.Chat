import type Element from 'ltx/lib/Element';

import type { MucRemoteOccupant } from '../events';
import { MUC_STATUS, splitOccupantJid } from './stanzas';
import { IqErrorResponse } from '../iq/IqTracker';
import { normalizeRoomJid } from '../jid/normalize';
import { LOCAL_USER_RESOURCE } from '../jid/resource';
import { Backoff } from '../s2s/backoff';
import { xml } from '../xml/build';
import { buildReplace, parseReplaceId } from '../xml/correction';
import { NS_MUC, NS_MUC_USER, NS_OCCUPANT_ID, NS_PING, NS_SID } from '../xml/namespaces';
import { buildRetraction, parseRetractId } from '../xml/retraction';
import { parseSecurityLabel, securityLabelChildren } from '../xml/securityLabel';

export type RemoteMucSessionState = 'joining' | 'joined' | 'leaving' | 'closed';

/** Why a session found out the room no longer counts it as an occupant (fmn-spiral-6 room-rejoin R3) */
export type RemoteMucSessionLoss =
	| { cause: 'message-refused'; messageId?: string }
	| { cause: 'removed'; statusCodes: string[] }
	| { cause: 'self-ping'; condition: string };

/** A self-ping silence window (fmn-spiral-6 room-rejoin R4) */
export const SELF_PING_AFTER_SILENCE_MS = 15 * 60 * 1000;

/** How long a rejoin waits for the room's answer before it counts as failed (fmn-spiral-6 room-rejoin R5) */
export const REJOIN_ANSWER_WAIT_MS = 30 * 1000;

/** Self-ping errors that still mean the session is in the room, or that say nothing about it (XEP-0410) */
const PING_KEEPS_SESSION = new Set(['service-unavailable', 'feature-not-implemented', 'remote-server-not-found', 'remote-server-timeout']);

/** Rejoin refusals that are never retried (fmn-spiral-6 room-rejoin R5) */
const TERMINAL_JOIN_ERRORS = new Set(['forbidden', 'registration-required', 'not-authorized', 'item-not-found', 'not-allowed']);

const STATUS_SERVICE_SHUTDOWN = '332';
const STATUS_TECHNICAL_REMOVAL = '333';
const STATUS_NICK_CHANGE = '303';

export type RemoteMucSessionDeps = {
	/** Remote room JID: `room@conference.remote.tld`. */
	roomJid: string;
	localBareJid: string;
	nick: string;
	/** Caps the discussion history the room replays on join; omitted leaves it to the room's default. */
	maxHistoryStanzas?: number;
	/** The room's password, given with every join of this session (fmn-spiral-6 remote-rooms R10) */
	password?: string;
	send: (stanza: Element) => Promise<void>;
	onJoined: (occupants: MucRemoteOccupant[]) => void;
	onJoinFailed: (condition: string) => void;
	onOccupantJoined: (occupant: MucRemoteOccupant) => void;
	onOccupantLeft: (nick: string) => void;
	onMessage: (params: {
		fromNick: string;
		body: string;
		id?: string;
		originId?: string;
		senderId?: string;
		occupantId?: string;
		replaceId?: string;
		retractId?: string;
		securityLabel?: Element;
		raw: Element;
	}) => void;
	/** The room stamped its archive id on a message this session sent, which is the id a retraction of it must name */
	onOwnMessageArchived?: (params: { id: string; stanzaId: string }) => void;
	/** Sends a request IQ and settles with its result, or rejects with its error; without it the session never self-pings */
	requestIq?: (iq: Element) => Promise<Element>;
	/** The room no longer counts this session as an occupant, and the session is joining again */
	onLost?: (loss: RemoteMucSessionLoss) => void;
	/** The room refused a message this session sent, so it was not delivered */
	onMessageRefused?: (messageId: string | undefined) => void;
	/** A rejoin was sent, or could not be */
	onRejoinAttempt?: (params: { attempt: number; error?: Error }) => void;
};

/** The client side of joining a MUC hosted on a remote server, on behalf of a local Rocket.Chat user. */
export class RemoteMucSession {
	state: RemoteMucSessionState = 'closed';

	private readonly occupants = new Map<string, MucRemoteOccupant>();

	/** Set while joining again after a loss, which is retried, unlike a first join (remote-muc R5) */
	private rejoining = false;

	private readonly rejoinBackoff = new Backoff();

	/** A rejoin reached the wire and its answer is still awaited */
	private rejoinAwaitingAnswer = false;

	private silenceTimer: ReturnType<typeof setTimeout> | undefined;

	private rejoinTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(private readonly deps: RemoteMucSessionDeps) {}

	get roomJid(): string {
		return this.deps.roomJid;
	}

	/** The nick this session's local user holds in the room */
	get nick(): string {
		return this.deps.nick;
	}

	/** The real JID the room disclosed for the occupant now holding `nick`, if it disclosed one to this session. */
	realJidOf(nick: string): string | undefined {
		return this.occupants.get(nick)?.jid;
	}

	private get occupantJid(): string {
		return `${this.deps.localBareJid}/${LOCAL_USER_RESOURCE}`;
	}

	async join(): Promise<void> {
		this.state = 'joining';
		await this.sendJoin();
	}

	/** Joins, and keeps trying until the room accepts or refuses for good, as after a loss (fmn-spiral-6 room-rejoin R7) */
	async joinUntilAccepted(): Promise<void> {
		this.rejoining = true;
		await this.rejoin();
	}

	private async sendJoin(): Promise<void> {
		const { maxHistoryStanzas, password } = this.deps;
		const history = maxHistoryStanzas === undefined ? undefined : xml('history', { maxstanzas: String(maxHistoryStanzas) });
		const secret = password === undefined ? undefined : xml('password', {}, password);
		await this.deps.send(
			xml(
				'presence',
				{ from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}` },
				xml('x', { xmlns: NS_MUC }, history, secret),
			),
		);
	}

	async leave(): Promise<void> {
		this.stopTimers();
		this.state = 'leaving';
		await this.deps.send(xml('presence', { from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}`, type: 'unavailable' }));
		this.state = 'closed';
	}

	async sendMessage(params: { body: string; id?: string; replaceId?: string; retractId?: string; securityLabel?: Element }): Promise<void> {
		await this.deps.send(
			xml(
				'message',
				{ from: this.occupantJid, to: this.deps.roomJid, type: 'groupchat', id: params.id },
				xml('body', {}, params.body),
				buildReplace(params.replaceId),
				buildRetraction(params.retractId),
				securityLabelChildren(params.securityLabel),
			),
		);
	}

	handlePresence(presence: Element): void {
		const [roomJid, nick] = splitOccupantJid(presence.attrs.from ?? '');
		if (roomJid !== this.deps.roomJid || !nick) {
			return;
		}
		this.noteRoomActivity();

		if (presence.attrs.type === 'error') {
			if (this.state === 'joining') {
				this.joinRefused(presence.getChild('error')?.getChildElements()[0]?.name ?? 'unknown');
			}
			return;
		}

		const userX = presence.getChild('x', NS_MUC_USER);
		const item = userX?.getChild('item');
		const statusCodes = userX?.getChildren('status').map((status) => status.attrs.code) ?? [];
		const isSelf = statusCodes.includes(String(MUC_STATUS.selfPresence));
		const occupant: MucRemoteOccupant = {
			nick,
			jid: item?.attrs.jid,
			role: item?.attrs.role ?? 'participant',
			affiliation: item?.attrs.affiliation ?? 'none',
		};

		if (presence.attrs.type === 'unavailable') {
			if (isSelf && this.state === 'joined' && isRecoverableRemoval(statusCodes)) {
				this.lost({ cause: 'removed', statusCodes });
				return;
			}
			this.occupants.delete(nick);
			this.deps.onOccupantLeft(nick);
			return;
		}

		this.occupants.set(nick, occupant);

		if (isSelf && this.state === 'joining') {
			this.state = 'joined';
			this.rejoining = false;
			this.rejoinAwaitingAnswer = false;
			this.rejoinBackoff.reset();
			this.clearRejoinTimer();
			this.noteRoomActivity();
			this.deps.onJoined([...this.occupants.values()]);
		} else if (this.state === 'joined') {
			this.deps.onOccupantJoined(occupant);
		}
	}

	handleMessage(message: Element): void {
		const [roomJid, nick] = splitOccupantJid(message.attrs.from ?? '');
		const body = message.getChildText('body');
		const retractId = parseRetractId(message);
		if (roomJid !== this.deps.roomJid) {
			return;
		}
		this.noteRoomActivity();
		if (!nick || (!body && !retractId)) {
			return;
		}
		const originId = message.getChild('origin-id', NS_SID)?.attrs.id ?? message.attrs.id;
		const stanzaId = this.roomStanzaId(message);
		const isOwnReflection = nick === this.deps.nick;
		if (isOwnReflection) {
			if (originId && stanzaId && !retractId && !parseReplaceId(message)) {
				this.deps.onOwnMessageArchived?.({ id: originId, stanzaId });
			}
			return;
		}
		this.deps.onMessage({
			fromNick: nick,
			body: body ?? '',
			id: stanzaId,
			originId,
			senderId: message.attrs.id,
			occupantId: message.getChild('occupant-id', NS_OCCUPANT_ID)?.attrs.id,
			replaceId: parseReplaceId(message),
			retractId,
			securityLabel: parseSecurityLabel(message)?.label,
			raw: message,
		});
	}

	/** The XEP-0359 id the room itself stamped, by its bare JID; one naming anyone else may come from an occupant (XEP-0359 §3, §6). */
	private roomStanzaId(message: Element): string | undefined {
		const isRoom = (by: string | undefined): boolean => {
			try {
				return !!by && !by.includes('/') && normalizeRoomJid(by) === normalizeRoomJid(this.deps.roomJid);
			} catch {
				return false;
			}
		};
		return message.getChildren('stanza-id', NS_SID).find((stanzaId) => !!stanzaId.attrs.id && isRoom(stanzaId.attrs.by))?.attrs.id;
	}

	/** The room's error answer to a message this session sent */
	handleMessageError(message: Element): void {
		const [roomJid, nick] = splitOccupantJid(message.attrs.from ?? '');
		if (roomJid !== this.deps.roomJid || (nick !== undefined && nick !== this.deps.nick)) {
			return;
		}
		if (message.getChild('error')?.getChildElements()[0]?.name !== 'not-acceptable') {
			return;
		}
		const messageId = message.attrs.id as string | undefined;
		this.deps.onMessageRefused?.(messageId);
		if (this.state === 'joined') {
			this.lost({ cause: 'message-refused', messageId });
		}
	}

	/** Asks the room whether this session is still one of its occupants, and joins again when it is not (XEP-0410) */
	async selfPing(): Promise<void> {
		const { requestIq } = this.deps;
		if (this.state !== 'joined' || !requestIq) {
			return;
		}
		try {
			await requestIq(
				xml('iq', { type: 'get', from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}` }, xml('ping', { xmlns: NS_PING })),
			);
		} catch (error) {
			if (error instanceof IqErrorResponse && !PING_KEEPS_SESSION.has(error.condition) && this.state === 'joined') {
				this.lost({ cause: 'self-ping', condition: error.condition });
				return;
			}
		}
		this.noteRoomActivity();
	}

	/** The room's domain connected to us: whatever the session believes, find out now (fmn-spiral-6 room-rejoin R4) */
	async roomDomainConnected(): Promise<void> {
		if (this.rejoining && this.state === 'joining') {
			if (!this.rejoinAwaitingAnswer) {
				await this.rejoin();
			}
			return;
		}
		await this.selfPing();
	}

	markStale(): void {
		this.stopTimers();
		this.state = 'closed';
		this.occupants.clear();
	}

	private lost(loss: RemoteMucSessionLoss): void {
		this.occupants.clear();
		this.deps.onLost?.(loss);
		void this.rejoin();
	}

	private async rejoin(): Promise<void> {
		if (this.state !== 'joined' && !this.rejoining) {
			return;
		}
		this.clearSilenceTimer();
		this.clearRejoinTimer();
		this.state = 'joining';
		this.rejoining = true;
		const attempt = this.rejoinBackoff.attemptCount + 1;
		this.rejoinAwaitingAnswer = false;
		try {
			await this.sendJoin();
		} catch (error) {
			this.deps.onRejoinAttempt?.({ attempt, error: error instanceof Error ? error : new Error(String(error)) });
			this.scheduleRejoin(this.rejoinBackoff.nextDelayMs());
			return;
		}
		this.deps.onRejoinAttempt?.({ attempt });
		if (this.rejoining && this.state === 'joining') {
			this.rejoinAwaitingAnswer = true;
			this.scheduleRejoin(REJOIN_ANSWER_WAIT_MS);
		}
	}

	private joinRefused(condition: string): void {
		this.rejoinAwaitingAnswer = false;
		if (this.rejoining && !TERMINAL_JOIN_ERRORS.has(condition)) {
			this.scheduleRejoin(this.rejoinBackoff.nextDelayMs());
			return;
		}
		this.stopTimers();
		this.rejoining = false;
		this.state = 'closed';
		this.deps.onJoinFailed(condition);
	}

	private scheduleRejoin(delayMs: number): void {
		this.clearRejoinTimer();
		this.rejoinTimer = setTimeout(() => {
			this.rejoinTimer = undefined;
			if (this.rejoining && this.state === 'joining') {
				void this.rejoin();
			}
		}, delayMs);
		this.rejoinTimer.unref?.();
	}

	private noteRoomActivity(): void {
		if (this.state !== 'joined' || !this.deps.requestIq) {
			return;
		}
		this.clearSilenceTimer();
		this.silenceTimer = setTimeout(() => {
			this.silenceTimer = undefined;
			void this.selfPing();
		}, SELF_PING_AFTER_SILENCE_MS);
		this.silenceTimer.unref?.();
	}

	private clearSilenceTimer(): void {
		if (this.silenceTimer) {
			clearTimeout(this.silenceTimer);
			this.silenceTimer = undefined;
		}
	}

	private clearRejoinTimer(): void {
		if (this.rejoinTimer) {
			clearTimeout(this.rejoinTimer);
			this.rejoinTimer = undefined;
		}
	}

	private stopTimers(): void {
		this.clearSilenceTimer();
		this.clearRejoinTimer();
		this.rejoining = false;
		this.rejoinAwaitingAnswer = false;
	}
}

/** Whether the room removed the session for a reason that ends once the room is back (fmn-spiral-6 room-rejoin R3) */
function isRecoverableRemoval(statusCodes: string[]): boolean {
	if (statusCodes.includes(STATUS_NICK_CHANGE)) {
		return false;
	}
	return (
		statusCodes.includes(STATUS_SERVICE_SHUTDOWN) ||
		(statusCodes.includes(String(MUC_STATUS.kicked)) && statusCodes.includes(STATUS_TECHNICAL_REMOVAL))
	);
}
