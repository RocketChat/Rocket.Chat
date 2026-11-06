import type Element from 'ltx/lib/Element.js';

import type { ChatStateTarget, OutboundChatStates } from '../chatstates/OutboundChatStates.js';
import type { MucRemoteOccupant } from '../events.js';
import { normalizeRoomJid } from '../jid/normalize.js';
import { xml } from '../xml/build.js';
import { buildChatState, parseChatState } from '../xml/chatStates.js';
import type { ChatState } from '../xml/chatStates.js';
import { buildReplace, parseReplaceId } from '../xml/correction.js';
import { NS_MUC, NS_MUC_USER, NS_OCCUPANT_ID, NS_SID } from '../xml/namespaces.js';
import { MUC_STATUS, splitOccupantJid } from './stanzas.js';

const REMOTE_RESOURCE = 'rocketchat';

export type RemoteMucSessionState = 'joining' | 'joined' | 'leaving' | 'closed' | 'removed';

export type RemoteMucSessionDeps = {
	/** Remote room JID: `room@conference.remote.tld`. */
	roomJid: string;
	localBareJid: string;
	nick: string;
	/** Caps the discussion history the room replays on join; omitted leaves it to the room's default. */
	maxHistoryStanzas?: number;
	send: (stanza: Element) => Promise<void>;
	/** Decides the chat states that the member's activity and messages carry, across every room and DM. */
	chatStates: Pick<OutboundChatStates, 'reportActivity' | 'sendingMessage' | 'memberLeft'>;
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
		chatState?: ChatState;
		raw: Element;
	}) => void;
	onChatState: (params: { fromNick: string; chatState: ChatState; raw: Element }) => void;
};

/** The client side of joining a MUC hosted on a remote server, on behalf of a local Rocket.Chat user. */
export class RemoteMucSession {
	state: RemoteMucSessionState = 'closed';

	private readonly occupants = new Map<string, MucRemoteOccupant>();

	constructor(private readonly deps: RemoteMucSessionDeps) {}

	get roomJid(): string {
		return this.deps.roomJid;
	}

	get nick(): string {
		return this.deps.nick;
	}

	/** The real JID the room disclosed for the occupant now holding `nick`, if it disclosed one to this session. */
	realJidOf(nick: string): string | undefined {
		return this.occupants.get(nick)?.jid;
	}

	private get occupantJid(): string {
		return `${this.deps.localBareJid}/${REMOTE_RESOURCE}`;
	}

	async join(): Promise<void> {
		this.state = 'joining';
		const { maxHistoryStanzas } = this.deps;
		const history = maxHistoryStanzas === undefined ? undefined : xml('history', { maxstanzas: String(maxHistoryStanzas) });
		await this.deps.send(
			xml('presence', { from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}` }, xml('x', { xmlns: NS_MUC }, history)),
		);
	}

	async leave(): Promise<void> {
		this.state = 'leaving';
		this.endChatSession();
		await this.deps.send(xml('presence', { from: this.occupantJid, to: `${this.deps.roomJid}/${this.deps.nick}`, type: 'unavailable' }));
		this.state = 'closed';
	}

	/** Sends a message with a body to the room, with the chat state the member's messages carry (chat-states R11). */
	async sendMessage(params: { body: string; id?: string; replaceId?: string }): Promise<void> {
		const chatState = this.deps.chatStates.sendingMessage(this.chatStateTarget);
		await this.deps.send(
			xml(
				'message',
				{ from: this.occupantJid, to: this.deps.roomJid, type: 'groupchat', id: params.id },
				xml('body', {}, params.body),
				buildReplace(params.replaceId),
				chatState && buildChatState(chatState),
			),
		);
	}

	/** Sends the room the chat state, if any, that the member's activity calls for (chat-states R7). */
	async reportActivity({ typing }: { typing: boolean }): Promise<void> {
		// Only a member the room has admitted, and not since removed, types in it (chat-states R7, remote-muc R16)
		if (this.state !== 'joined') {
			return;
		}
		const chatState = this.deps.chatStates.reportActivity(this.chatStateTarget, { typing });
		if (chatState) {
			await this.sendChatState(chatState);
		}
	}

	/** Sends the `<paused/>` that ends the member's `<composing/>` once they stop reporting typing (chat-states R18). */
	async sendPaused(): Promise<void> {
		if (this.state === 'joined') {
			await this.sendChatState('paused');
		}
	}

	handlePresence(presence: Element): void {
		const [roomJid, nick] = splitOccupantJid(presence.attrs.from ?? '');
		if (roomJid !== this.deps.roomJid || !nick) {
			return;
		}

		if (presence.attrs.type === 'error') {
			if (this.state === 'joining') {
				this.state = 'closed';
				this.endChatSession();
				this.deps.onJoinFailed(presence.getChild('error')?.getChildElements()[0]?.name ?? 'unknown');
			}
			return;
		}

		const userX = presence.getChild('x', NS_MUC_USER);
		const hasStatus = (code: number) => userX?.getChildren('status').some((status) => status.attrs.code === String(code)) ?? false;
		const item = userX?.getChild('item');
		const occupant: MucRemoteOccupant = {
			nick,
			jid: item?.attrs.jid,
			role: item?.attrs.role ?? 'participant',
			affiliation: item?.attrs.affiliation ?? 'none',
		};

		if (presence.attrs.type === 'unavailable') {
			this.occupants.delete(nick);
			// remote-muc R16: the room ended the member's occupancy, so nothing more of theirs goes to it
			if (nick === this.deps.nick && !hasStatus(MUC_STATUS.nickChanged) && (this.state === 'joining' || this.state === 'joined')) {
				this.state = 'removed';
				this.occupants.clear();
				this.endChatSession();
			}
			this.deps.onOccupantLeft(nick);
			return;
		}

		this.occupants.set(nick, occupant);

		if (hasStatus(MUC_STATUS.selfPresence) && this.state === 'joining') {
			this.state = 'joined';
			this.deps.onJoined([...this.occupants.values()]);
		} else if (this.state === 'joined') {
			this.deps.onOccupantJoined(occupant);
		}
	}

	handleMessage(message: Element): void {
		const [roomJid, nick] = splitOccupantJid(message.attrs.from ?? '');
		const isOwnReflection = nick === this.deps.nick;
		if (roomJid !== this.deps.roomJid || !nick || isOwnReflection) {
			return;
		}
		const body = message.getChildText('body');
		const chatState = parseChatState(message);
		if (!body) {
			if (chatState) {
				this.deps.onChatState({ fromNick: nick, chatState, raw: message });
			}
			return;
		}
		const originId = message.getChild('origin-id', NS_SID)?.attrs.id ?? message.attrs.id;
		this.deps.onMessage({
			fromNick: nick,
			body,
			id: this.roomStanzaId(message),
			originId,
			senderId: message.attrs.id,
			occupantId: message.getChild('occupant-id', NS_OCCUPANT_ID)?.attrs.id,
			replaceId: parseReplaceId(message),
			chatState,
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

	markStale(): void {
		this.state = 'closed';
		this.occupants.clear();
		this.endChatSession();
	}

	private get chatStateTarget(): Extract<ChatStateTarget, { kind: 'room' }> {
		return { kind: 'room', memberJid: this.deps.localBareJid, roomJid: this.deps.roomJid };
	}

	private async sendChatState(chatState: ChatState): Promise<void> {
		await this.deps.send(xml('message', { from: this.occupantJid, to: this.deps.roomJid, type: 'groupchat' }, buildChatState(chatState)));
	}

	/** Once the session ends, the member's next typing in the room starts a new chat session there (chat-states R17). */
	private endChatSession(): void {
		this.deps.chatStates.memberLeft(this.chatStateTarget);
	}
}
