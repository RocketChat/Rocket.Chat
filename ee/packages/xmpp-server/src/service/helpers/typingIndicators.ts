import type { ChatState } from '../../xml/chatStates.js';

/** A Rocket.Chat client stops showing a user as typing when their typing is not reported again within this long. */
const CLIENT_EXPIRY_MS = 15_000;

/** As often as a Rocket.Chat client reports its own user's typing again. */
const RENEW_MS = CLIENT_EXPIRY_MS / 3;

/** chat-states R3. */
const CLEAR_AFTER_MS = 30_000;

/** The kind of conversation a chat state came in, as the room's `xmppFederation.role` names it. */
export type ChatStateConversation = 'dm' | 'host-muc' | 'remote-muc';

/** One remote user's typing in one conversation: `room` is the room's JID, or the local user's for a DM; `user` is the remote user's bare JID, or the occupant's nick in a remote room. */
export type TypingIndicatorKey = { room: string; user: string };

/** The Rocket.Chat room an indicator shows in, and the name it shows. */
export type TypingIndicatorPlace = { roomId: string; name: string };

/** What Rocket.Chat clients are told of a user's typing in a room. */
export type UserActivity = { roomId: string; user: string; isTyping: boolean };

type Indicator = TypingIndicatorPlace & {
	renew: ReturnType<typeof setInterval>;
	clear: ReturnType<typeof setTimeout>;
};

const idOf = ({ room, user }: TypingIndicatorKey): string => `${room}\0${user}`;

/** The typing indicators the service shows for XMPP users, kept up for as long as their chat states say they type (chat-states R3, R9, R10). */
export class TypingIndicators {
	private readonly shown = new Map<string, Indicator>();

	/** The latest chat state for each key whose place is still being resolved. */
	private readonly resolving = new Map<string, symbol>();

	constructor(private readonly broadcast: (activity: UserActivity) => void) {}

	/**
	 * Shows or clears the sender's typing for a chat state they sent, or for a message with a body and none (`undefined`).
	 * `resolve` runs only when an indicator is to appear and names where and under what name, or nothing to show none;
	 * what it names is dropped when a later chat state for the same key arrives in the meantime.
	 */
	async receive(
		key: TypingIndicatorKey,
		chatState: ChatState | undefined,
		{ conversation, resolve }: { conversation: ChatStateConversation; resolve: () => Promise<TypingIndicatorPlace | undefined> },
	): Promise<void> {
		if (chatState === 'gone' && conversation !== 'dm') {
			return;
		}
		if (chatState !== 'composing') {
			this.clear(key);
			return;
		}

		const id = idOf(key);
		// Several of our sessions in a remote room receive a copy of each chat state, so a repeat there is taken for a copy
		const repeatsAreCopies = conversation === 'remote-muc';
		const indicator = this.shown.get(id);
		if (indicator) {
			if (!repeatsAreCopies) {
				this.restartClear(id, indicator);
			}
			return;
		}
		if (repeatsAreCopies && this.resolving.has(id)) {
			return;
		}

		const turn = Symbol(id);
		const arrivedAt = Date.now();
		this.resolving.set(id, turn);
		let place: TypingIndicatorPlace | undefined;
		try {
			place = await resolve();
		} catch (err) {
			this.endTurn(id, turn);
			throw err;
		}
		const clearAfter = arrivedAt + CLEAR_AFTER_MS - Date.now();
		if (this.endTurn(id, turn) && place && clearAfter > 0) {
			this.show(id, place, clearAfter);
		}
	}

	/** Clears the user's typing at once, under the name it was shown with. */
	clear(key: TypingIndicatorKey): void {
		const id = idOf(key);
		this.resolving.delete(id);
		this.hide(id);
	}

	/** Clears at once every indicator in the room `room` names, as when the room is destroyed (chat-states R9). */
	clearRoom(room: string): void {
		const prefix = idOf({ room, user: '' });
		for (const id of [...this.resolving.keys()]) {
			if (id.startsWith(prefix)) {
				this.resolving.delete(id);
			}
		}
		for (const id of [...this.shown.keys()]) {
			if (id.startsWith(prefix)) {
				this.hide(id);
			}
		}
	}

	/** Clears every indicator at once and cancels its timers (chat-states R12, R19). */
	clearAll(): void {
		this.resolving.clear();
		for (const id of [...this.shown.keys()]) {
			this.hide(id);
		}
	}

	/** Whether `turn` was still the latest chat state for the key; it is forgotten either way. */
	private endTurn(id: string, turn: symbol): boolean {
		if (this.resolving.get(id) !== turn) {
			return false;
		}
		this.resolving.delete(id);
		return true;
	}

	private show(id: string, place: TypingIndicatorPlace, clearAfter: number): void {
		const report = () => this.broadcast({ roomId: place.roomId, user: place.name, isTyping: true });
		report();
		this.shown.set(id, {
			...place,
			renew: setInterval(report, RENEW_MS),
			clear: setTimeout(() => this.hide(id), clearAfter),
		});
	}

	private restartClear(id: string, indicator: Indicator): void {
		clearTimeout(indicator.clear);
		indicator.clear = setTimeout(() => this.hide(id), CLEAR_AFTER_MS);
	}

	private hide(id: string): void {
		const indicator = this.shown.get(id);
		if (!indicator) {
			return;
		}
		this.shown.delete(id);
		clearInterval(indicator.renew);
		clearTimeout(indicator.clear);
		this.broadcast({ roomId: indicator.roomId, user: indicator.name, isTyping: false });
	}
}
