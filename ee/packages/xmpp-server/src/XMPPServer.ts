import { Emitter } from '@rocket.chat/emitter';
import type { EventHandlerOf, OffCallbackHandler } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element.js';

import { OutboundChatStates } from './chatstates/OutboundChatStates.js';
import type { ChatStateTarget } from './chatstates/OutboundChatStates.js';
import type { XMPPServerConfig, ResolvedXMPPServerConfig } from './config.js';
import { resolveConfig } from './config.js';
import { ConnectionFailedError, NotJoinedToRemoteRoomError, ServerNotRunningError } from './errors.js';
import type { ConnectionStatus, XMPPServerEventMap } from './events.js';
import { normalizeRoomJid, normalizeUserBareJid } from './jid/normalize.js';
import type { Logger } from './logger.js';
import type { MucOccupant } from './muc/MucRoom.js';
import { MucService } from './muc/MucService.js';
import { RemoteMucSession } from './muc/RemoteMucSession.js';
import { splitOccupantJid } from './muc/stanzas.js';
import { StanzaRouter } from './router/StanzaRouter.js';
import type { XmppDnsResolver } from './s2s/dnsResolver.js';
import { resolveXmppServer } from './s2s/dnsResolver.js';
import { S2SManager } from './s2s/S2SManager.js';
import { xml } from './xml/build.js';
import { buildCaps, localUserCapsVer } from './xml/caps.js';
import { buildChatState } from './xml/chatStates.js';
import type { ChatState } from './xml/chatStates.js';
import { buildReplace } from './xml/correction.js';

export type XMPPServerOptions = {
	/** Replaces the DNS lookup of remote domains. */
	resolver?: XmppDnsResolver;
};

export type SendChatMessageParams = { from: string; to: string; body: string; id?: string; thread?: string; replaceId?: string };
export type SendPresenceParams = {
	from: string;
	to: string;
	availability: 'available' | 'unavailable';
	show?: 'away' | 'chat' | 'dnd' | 'xa';
	status?: string;
	/** The id of the probe this presence answers (presence R8). */
	id?: string;
};
export type SubscriptionType = 'subscribe' | 'subscribed' | 'unsubscribe' | 'unsubscribed';
/** A report of a local user's activity in a DM, a hosted room or a remote room, with or without typing. */
export type ActivityReport =
	| { kind: 'dm'; userJid: string; partnerJid: string; typing: boolean }
	| { kind: 'host-muc'; roomId: string; nick: string; typing: boolean }
	| { kind: 'remote-muc'; localJid: string; roomJid: string; typing: boolean };

/** Public entrypoint of the protocol core: runs S2S, hosted and remote MUC, and reports everything as typed events. */
export class XMPPServer {
	private readonly emitter = new Emitter<XMPPServerEventMap>();

	private readonly config: ResolvedXMPPServerConfig;

	private readonly logger: Logger;

	private readonly resolver: XmppDnsResolver;

	private readonly router: StanzaRouter;

	private readonly muc: MucService;

	private readonly remoteMucSessions = new Map<string, RemoteMucSession>();

	private s2s: S2SManager | undefined;

	private chatStatesEnabled: boolean;

	private readonly chatStates: OutboundChatStates;

	constructor(config: XMPPServerConfig, options: XMPPServerOptions = {}) {
		this.config = resolveConfig(config);
		this.logger = this.config.logger;
		this.resolver = options.resolver ?? resolveXmppServer;
		this.chatStatesEnabled = this.config.chatStatesEnabled;
		this.chatStates = new OutboundChatStates({
			enabled: this.chatStatesEnabled,
			sendPaused: (target) => this.sendPaused(target),
		});
		this.muc = new MucService({
			config: this.config,
			events: this.emitter,
			logger: this.logger,
			send: (stanza) => this.sendFromRoom(stanza),
			chatStates: this.chatStates,
			chatStatesEnabled: () => this.chatStatesEnabled,
		});
		this.router = new StanzaRouter({
			config: this.config,
			events: this.emitter,
			logger: this.logger,
			reply: (stanza) => this.reply(stanza),
			listPublicRooms: () => this.muc.listPublicRooms(),
			describeRoom: (roomId) => this.muc.describeRoom(roomId),
			chatStatesEnabled: () => this.chatStatesEnabled,
			receivedMessage: (message) => this.chatStates.receivedMessage(message),
			handleMucStanza: (stanza) => this.muc.handleStanza(stanza),
		});
	}

	get domain(): string {
		return this.config.domain;
	}

	get mucDomain(): string {
		return this.config.mucDomain;
	}

	get isRunning(): boolean {
		return this.s2s !== undefined;
	}

	async start(): Promise<void> {
		if (this.s2s) {
			return;
		}

		const s2s = new S2SManager({
			config: this.config,
			logger: this.logger,
			resolver: this.resolver,
			events: this.emitter,
			onStanza: (stanza) => this.handleInboundStanza(stanza),
		});

		await s2s.startListener();
		this.s2s = s2s;
		this.emitter.emit('server.started', { port: s2s.listeningPort ?? this.config.port });
	}

	async stop(): Promise<void> {
		if (!this.s2s) {
			return;
		}
		const { s2s } = this;
		this.s2s = undefined;
		this.chatStates.dispose();
		await s2s.stopAll();
		for (const session of this.remoteMucSessions.values()) {
			session.markStale();
		}
		this.remoteMucSessions.clear();
		this.emitter.emit('server.stopped', undefined);
	}

	on<K extends keyof XMPPServerEventMap>(type: K, handler: EventHandlerOf<XMPPServerEventMap, K>): OffCallbackHandler {
		return this.emitter.on(type, handler);
	}

	once<K extends keyof XMPPServerEventMap>(type: K, handler: EventHandlerOf<XMPPServerEventMap, K>): OffCallbackHandler {
		return this.emitter.once(type, handler);
	}

	off<K extends keyof XMPPServerEventMap>(type: K, handler: EventHandlerOf<XMPPServerEventMap, K>): void {
		this.emitter.off(type, handler);
	}

	getConnectionStatus(domain: string): ConnectionStatus {
		return this.s2s?.getConnectionStatus(domain) ?? 'disconnected';
	}

	/** The actual bound port (useful when configured with port 0). */
	getListeningPort(): number | undefined {
		return this.s2s?.listeningPort;
	}

	/** Turns chat states on or off for every local user, at once (chat-states R12). */
	setChatStatesEnabled(enabled: boolean): void {
		this.chatStatesEnabled = enabled;
		this.chatStates.setEnabled(enabled);
	}

	/**
	 * Sends the chat state, if any, that a local user's activity calls for (chat-states R1, R7, R16, R18).
	 * A remote-room member without a session sends none and is not joined for it (chat-states R7).
	 */
	async reportActivity(report: ActivityReport): Promise<void> {
		this.assertRunning();
		if (report.kind === 'host-muc') {
			this.muc.getRoom(report.roomId)?.reportLocalActivity(report);
			return;
		}
		if (report.kind === 'remote-muc') {
			await this.remoteMucSessions.get(this.remoteKey(report.localJid, report.roomJid))?.reportActivity(report);
			return;
		}
		const { typing, ...target } = report;
		const state = this.chatStates.reportActivity(target, { typing });
		if (state) {
			await this.send(this.buildDirectChatState(target.userJid, target.partnerJid, state));
		}
	}

	async sendChatMessage(params: SendChatMessageParams): Promise<void> {
		this.assertRunning();
		const chatState = this.chatStates.sendingMessage({ kind: 'dm', userJid: params.from, partnerJid: params.to });
		const message = xml(
			'message',
			{ from: params.from, to: params.to, type: 'chat', id: params.id },
			xml('body', {}, params.body),
			buildReplace(params.replaceId),
			chatState && buildChatState(chatState),
		);
		if (params.thread) {
			message.cnode(xml('thread', {}, params.thread));
		}
		await this.send(message);
	}

	/**
	 * Sends a local user's availability. It carries their caps, with the current ver, only once
	 * `authorizeUserDisco` is set, since without it no peer could read the node they name (chat-states R13).
	 */
	async sendPresence(params: SendPresenceParams): Promise<void> {
		const presence = xml('presence', {
			from: params.from,
			to: params.to,
			type: params.availability === 'unavailable' ? 'unavailable' : undefined,
			id: params.id,
		});
		if (params.show) {
			presence.cnode(xml('show', {}, params.show));
		}
		if (params.status) {
			presence.cnode(xml('status', {}, params.status));
		}
		if (this.config.delegates.authorizeUserDisco) {
			presence.cnode(buildCaps(localUserCapsVer(this.chatStatesEnabled)));
		}
		await this.send(presence);
	}

	async probePresence(params: { from: string; to: string }): Promise<void> {
		await this.send(xml('presence', { from: params.from, to: params.to, type: 'probe' }));
	}

	/** Sends subscription presence, which never carries caps (chat-states R13); `id` is that of the probe it answers (presence R8). */
	async sendSubscription(params: { from: string; to: string; type: SubscriptionType; id?: string }): Promise<void> {
		await this.send(xml('presence', { from: params.from, to: params.to, type: params.type, id: params.id }));
	}

	// --- Hosted MUC ---

	mucCreateRoom(params: { roomId: string; public?: boolean; subject?: string }): void {
		this.muc.createRoom(params);
	}

	mucDestroyRoom(roomId: string): void {
		this.muc.destroyRoom(roomId);
	}

	mucAddLocalOccupant(params: { roomId: string; localJid: string; nick: string; role?: 'moderator' | 'participant' }): void {
		this.muc.createRoom({ roomId: params.roomId }).addLocalOccupant({ nick: params.nick, realJid: params.localJid, role: params.role });
	}

	mucRemoveLocalOccupant(params: { roomId: string; nick: string }): void {
		this.muc.getRoom(params.roomId)?.removeLocalOccupant(params.nick);
	}

	/** Current roster of a hosted room; undefined when the room is not registered. */
	listMucOccupants(roomId: string): MucOccupant[] | undefined {
		return this.muc.getRoom(roomId)?.listOccupants();
	}

	mucBroadcastMessage({ roomId, ...message }: { roomId: string; fromNick: string; body: string; id?: string; replaceId?: string }): void {
		this.muc.getRoom(roomId)?.broadcastFromLocal(message);
	}

	mucInvite(params: { roomId: string; inviteeJid: string; inviterJid: string; reason?: string }): void {
		this.muc.getRoom(params.roomId)?.invite({
			inviteeJid: params.inviteeJid,
			inviterJid: params.inviterJid,
			reason: params.reason,
		});
	}

	mucKickOccupant(params: { roomId: string; nick: string; reason?: string }): void {
		this.muc.getRoom(params.roomId)?.kick(params.nick, params.reason);
	}

	mucKickOccupantByJid(params: { roomId: string; bareJid: string; reason?: string }): void {
		const room = this.muc.getRoom(params.roomId);
		if (!room) {
			return;
		}
		for (const occupant of room.findOccupantsByJid(params.bareJid)) {
			room.kick(occupant.nick, params.reason);
		}
	}

	mucBanOccupantByJid(params: { roomId: string; bareJid: string }): void {
		const room = this.muc.getRoom(params.roomId);
		if (!room) {
			return;
		}
		room.ban(params.bareJid);
	}

	// --- Remote MUC (we join as a client on behalf of a local user) ---

	async mucJoinRemoteRoom(params: { localJid: string; roomJid: string; nick: string; maxHistoryStanzas?: number }): Promise<void> {
		const key = this.remoteKey(params.localJid, params.roomJid);
		if (this.remoteMucSessions.has(key)) {
			return;
		}
		const session = new RemoteMucSession({
			roomJid: params.roomJid,
			localBareJid: params.localJid,
			nick: params.nick,
			maxHistoryStanzas: params.maxHistoryStanzas,
			send: (stanza) => this.send(stanza),
			chatStates: this.chatStates,
			onJoined: (occupants) =>
				this.emitter.emit('muc.remoteJoined', { roomJid: params.roomJid, localJid: params.localJid, nick: params.nick, occupants }),
			onJoinFailed: (condition) => {
				this.remoteMucSessions.delete(key);
				this.emitter.emit('muc.remoteJoinFailed', { roomJid: params.roomJid, localJid: params.localJid, condition });
			},
			onOccupantJoined: (occupant) => this.emitter.emit('muc.remoteOccupantJoined', { roomJid: params.roomJid, occupant }),
			onOccupantLeft: (nick) => this.emitter.emit('muc.remoteOccupantLeft', { roomJid: params.roomJid, nick }),
			onMessage: ({ chatState, ...msg }) =>
				this.emitter.emit('muc.remoteMessage', {
					roomJid: params.roomJid,
					...msg,
					fromJid: this.disclosedRemoteOccupantJid(params.roomJid, msg.fromNick),
					chatState: this.isOwnMembersNick(params.roomJid, msg.fromNick) ? undefined : chatState,
				}),
			onChatState: (chatState) => {
				if (this.isOwnMembersNick(params.roomJid, chatState.fromNick)) {
					return;
				}
				this.emitter.emit('muc.remoteChatState', {
					roomJid: params.roomJid,
					...chatState,
					fromJid: this.disclosedRemoteOccupantJid(params.roomJid, chatState.fromNick),
				});
			},
		});
		this.remoteMucSessions.set(key, session);
		try {
			await session.join();
		} catch (error) {
			// A join that never reached the room holds no place in it, so the next attempt starts over
			if (this.remoteMucSessions.get(key) === session) {
				this.remoteMucSessions.delete(key);
				session.markStale();
			}
			throw error;
		}
	}

	async mucLeaveRemoteRoom(params: { localJid: string; roomJid: string }): Promise<void> {
		const key = this.remoteKey(params.localJid, params.roomJid);
		const session = this.remoteMucSessions.get(key);
		if (session) {
			this.remoteMucSessions.delete(key);
			await session.leave();
		}
	}

	/** Whether we hold a session for this user in this remote room (sessions do not survive a restart). */
	hasRemoteMucSession(params: { localJid: string; roomJid: string }): boolean {
		return this.remoteMucSessions.has(this.remoteKey(params.localJid, params.roomJid));
	}

	async mucSendToRemoteRoom({
		localJid,
		roomJid,
		...message
	}: {
		localJid: string;
		roomJid: string;
		body: string;
		id?: string;
		replaceId?: string;
	}): Promise<void> {
		const session = this.remoteMucSessions.get(this.remoteKey(localJid, roomJid));
		// remote-muc R16: a session the room ended is kept, so the member's next message does not join again
		if (!session || session.state === 'removed') {
			throw new NotJoinedToRemoteRoomError(roomJid, localJid);
		}
		await session.sendMessage(message);
	}

	/**
	 * Who the occupant holding `nick` really is, as far as the room told any of our sessions.
	 * Never a JID on our own domains: their users only ever speak in the room through us.
	 */
	private disclosedRemoteOccupantJid(roomJid: string, nick: string): string | undefined {
		const realJid = this.remoteMucSessionsIn(roomJid)
			.map((session) => session.realJidOf(nick))
			.find(Boolean);
		if (!realJid) {
			return undefined;
		}
		try {
			const bareJid = normalizeUserBareJid(realJid);
			const domain = bareJid.slice(bareJid.lastIndexOf('@') + 1);
			return domain === this.domain || domain === this.mucDomain ? undefined : bareJid;
		} catch {
			return undefined;
		}
	}

	/** Whether one of our members' sessions in the remote room holds `nick`, so that member's typing is shown locally already (chat-states R10). */
	private isOwnMembersNick(roomJid: string, nick: string): boolean {
		return this.remoteMucSessionsIn(roomJid).some((session) => session.state !== 'removed' && session.nick === nick);
	}

	private remoteMucSessionsIn(roomJid: string): RemoteMucSession[] {
		return [...this.remoteMucSessions.values()].filter((session) => session.roomJid === roomJid);
	}

	/** Keys a remote room session so that every spelling of the room's JID finds it. */
	private remoteKey(localJid: string, roomJid: string): string {
		let room = roomJid;
		try {
			room = normalizeRoomJid(roomJid);
		} catch {
			// A malformed address is kept verbatim, so only the identical spelling finds its session
		}
		return `${localJid.split('/')[0]}|${room}`;
	}

	/** Keeps a stopped server from recording chat states that never go out. */
	private assertRunning(): void {
		if (!this.s2s) {
			throw new ServerNotRunningError();
		}
	}

	private sendPaused(target: ChatStateTarget): void {
		if (target.kind === 'dm') {
			this.reply(this.buildDirectChatState(target.userJid, target.partnerJid, 'paused'));
			return;
		}
		const remoteSession = this.remoteMucSessions.get(this.remoteKey(target.memberJid, target.roomJid));
		if (remoteSession) {
			remoteSession.sendPaused().catch((error: Error) => {
				this.logger.debug({ err: error, roomJid: target.roomJid }, 'Failed to send paused to a remote room');
			});
			return;
		}
		this.muc.sendLocalPaused(target);
	}

	private buildDirectChatState(userJid: string, partnerJid: string, state: ChatState): Element {
		return xml('message', { from: userJid, to: partnerJid, type: 'chat' }, buildChatState(state));
	}

	/** Rejects when the server is not running. */
	protected send(stanza: Element): Promise<void> {
		if (!this.s2s) {
			return Promise.reject(new ServerNotRunningError());
		}
		return this.s2s.sendStanza(stanza);
	}

	/** Sends without waiting; a failed delivery is logged, not thrown. */
	private reply(stanza: Element): void {
		this.send(stanza).catch((error: Error) => {
			this.logger.debug({ err: error, name: stanza.name }, 'Failed to send reply stanza');
		});
	}

	/** Like `reply`, but a recipient whose server cannot be reached is taken out of the rooms (hosted-muc R22). */
	private sendFromRoom(stanza: Element): void {
		const { s2s } = this;
		this.send(stanza).catch((error: Error) => {
			this.logger.debug({ err: error, name: stanza.name }, 'Failed to send room stanza');
			// Stanzas abandoned because our own server is stopping say nothing about the recipient
			if (error instanceof ConnectionFailedError && s2s && this.s2s === s2s && stanza.attrs.to) {
				this.muc.removeUnreachable(stanza.attrs.to, { kind: 'connection-failed', err: error });
			}
		});
	}

	private handleInboundStanza(stanza: Element): void {
		try {
			if (this.tryHandleRemoteMuc(stanza) || this.tryHandleInvite(stanza)) {
				return;
			}
			this.router.dispatch(stanza);
		} catch (error) {
			this.logger.error({ err: error, name: stanza.name }, 'Error dispatching inbound stanza');
			this.emitter.emit('error', {
				scope: 'stanza',
				error: error instanceof Error ? error : new Error(String(error)),
				raw: stanza,
			});
		}
	}

	/** Routes stanzas coming FROM a remote room we joined to the matching session. */
	private tryHandleRemoteMuc(stanza: Element): boolean {
		if (stanza.name !== 'message' && stanza.name !== 'presence') {
			return false;
		}
		const [roomJid] = splitOccupantJid(stanza.attrs.from ?? '');
		const to = stanza.attrs.to?.split('/')[0];
		if (!roomJid || !to) {
			return false;
		}
		const session = this.remoteMucSessions.get(this.remoteKey(to, roomJid));
		if (!session) {
			return false;
		}
		if (stanza.name === 'presence') {
			session.handlePresence(stanza);
		} else if (stanza.attrs.type === 'groupchat') {
			session.handleMessage(stanza);
		}
		return true;
	}

	private tryHandleInvite(stanza: Element): boolean {
		if (stanza.name !== 'message') {
			return false;
		}
		const to = stanza.attrs.to?.split('/')[0];
		if (!to) {
			return false;
		}
		return this.muc.handlePossibleInvite(stanza, to);
	}
}
