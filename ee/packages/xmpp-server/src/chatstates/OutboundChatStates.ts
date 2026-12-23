import { InvalidJidError } from '../errors.js';
import { normalizeRoomJid, normalizeUserBareJid } from '../jid/normalize.js';
import type { ChatState } from '../xml/chatStates.js';

/** Who a local user's chat states go to: a DM partner, or a room they are a member of (chat-states R17). */
export type ChatStateTarget = { kind: 'dm'; userJid: string; partnerJid: string } | { kind: 'room'; memberJid: string; roomJid: string };

type Timer = ReturnType<typeof setTimeout>;

export type ChatStateClock = {
	setTimeout: (callback: () => void, delayMs: number) => Timer;
	clearTimeout: (timer: Timer) => void;
};

export type OutboundChatStatesDeps = {
	enabled: boolean;
	/** Sends the `<paused/>` that ends a `<composing/>` once its sender stops reporting typing (chat-states R18). */
	sendPaused: (target: ChatStateTarget) => void;
	clock?: ChatStateClock;
};

/** Rocket.Chat's own typing indicator expires after this long without a new report. */
const TYPING_EXPIRY_MS = 15_000;

const systemClock: ChatStateClock = {
	setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
	clearTimeout: (timer) => clearTimeout(timer),
};

const dmKey = (userJid: string, partnerJid: string): string => `dm ${normalizeUserBareJid(userJid)} ${normalizeUserBareJid(partnerJid)}`;

const keyOf = (target: ChatStateTarget): string =>
	target.kind === 'dm'
		? dmKey(target.userJid, target.partnerJid)
		: `room ${normalizeUserBareJid(target.memberJid)} ${normalizeRoomJid(target.roomJid)}`;

/**
 * Decides which chat states go out on a local user's behalf, so that each goes out once per change, a
 * `<composing/>` never outlives the typing it reports, and none goes to a partner who replies without them
 * (chat-states R1, R8, R12, R16, R17, R18). It sends nothing itself but the `<paused/>` of R18.
 */
export class OutboundChatStates {
	private readonly lastSent = new Map<string, ChatState>();

	private readonly waits = new Map<string, Timer>();

	private readonly stopped = new Set<string>();

	private enabled: boolean;

	private readonly clock: ChatStateClock;

	constructor(private readonly deps: OutboundChatStatesDeps) {
		this.enabled = deps.enabled;
		this.clock = deps.clock ?? systemClock;
	}

	/** The standalone chat state to send now for a report of the user's activity, with or without typing. */
	reportActivity(target: ChatStateTarget, { typing }: { typing: boolean }): Extract<ChatState, 'composing' | 'paused'> | undefined {
		const key = keyOf(target);
		if (!this.enabled || this.stopped.has(key)) {
			return undefined;
		}

		const last = this.lastSent.get(key);
		if (typing) {
			if (last !== 'composing') {
				this.recordSent(key, 'composing');
			}
			this.startWait(key, target);
			return last === 'composing' ? undefined : 'composing';
		}

		if (last !== 'composing') {
			return undefined;
		}
		this.recordSent(key, 'paused');
		return 'paused';
	}

	/** The chat state a message with a body that the user is sending carries, recorded as sent. */
	sendingMessage(target: ChatStateTarget): Extract<ChatState, 'active'> | undefined {
		const key = keyOf(target);
		if (!this.enabled || this.stopped.has(key)) {
			return undefined;
		}
		this.recordSent(key, 'active');
		return 'active';
	}

	/** Takes note of a `chat` or `normal` message a local user received, which may stop or resume their chat states to its sender. */
	receivedMessage({ from, to, hasBody, chatState }: { from: string; to: string; hasBody: boolean; chatState?: ChatState }): void {
		let key: string;
		try {
			key = dmKey(to, from);
		} catch (error) {
			if (error instanceof InvalidJidError) {
				return;
			}
			throw error;
		}

		if (chatState) {
			this.stopped.delete(key);
			return;
		}
		// A last state is recorded exactly when a chat state went out since the chat session began or since the
		// last stop, which is what makes a message without one a reply (chat-states R8).
		if (!hasBody || !this.enabled || !this.lastSent.has(key)) {
			return;
		}
		this.stopped.add(key);
		this.lastSent.delete(key);
		this.cancelWait(key);
	}

	/**
	 * Ends a member's chat session in a room they left, whose `unavailable` already ends their `<composing/>` for the
	 * occupants: no `<paused/>` follows, and their next typing in that room sends `<composing/>` again (chat-states R18).
	 */
	memberLeft(target: Extract<ChatStateTarget, { kind: 'room' }>): void {
		let key: string;
		try {
			key = keyOf(target);
		} catch (error) {
			// Reporting for a target whose JIDs name no one throws, so nothing was ever recorded for it
			if (error instanceof InvalidJidError) {
				return;
			}
			throw error;
		}
		this.lastSent.delete(key);
		this.cancelWait(key);
	}

	/** Turns chat states on or off; a change begins a new chat session with every partner and room (chat-states R12). */
	setEnabled(enabled: boolean): void {
		if (enabled === this.enabled) {
			return;
		}
		this.enabled = enabled;
		this.lastSent.clear();
		this.stopped.clear();
	}

	/** Forgets everything, as a restart does, and cancels every wait so that no `<paused/>` goes out afterwards. */
	dispose(): void {
		for (const timer of this.waits.values()) {
			this.clock.clearTimeout(timer);
		}
		this.waits.clear();
		this.lastSent.clear();
		this.stopped.clear();
	}

	private recordSent(key: string, state: ChatState): void {
		this.lastSent.set(key, state);
		this.cancelWait(key);
	}

	private startWait(key: string, target: ChatStateTarget): void {
		this.cancelWait(key);
		const timer = this.clock.setTimeout(() => {
			this.waits.delete(key);
			if (this.enabled) {
				this.lastSent.set(key, 'paused');
			}
			this.deps.sendPaused(target);
		}, TYPING_EXPIRY_MS);
		this.waits.set(key, timer);
	}

	private cancelWait(key: string): void {
		const timer = this.waits.get(key);
		if (timer !== undefined) {
			this.clock.clearTimeout(timer);
			this.waits.delete(key);
		}
	}
}
