import crypto from 'node:crypto';

import { Emitter } from '@rocket.chat/emitter';
import type { EventHandlerOf, OffCallbackHandler } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element';

import type { XMPPServerConfig, ResolvedXMPPServerConfig } from './config';
import { resolveConfig } from './config';
import { NotJoinedToRemoteRoomError, ServerNotRunningError } from './errors';
import type { ConnectionStatus, XMPPServerEventMap } from './events';
import { IqRegistry } from './iq/IqRegistry';
import type { IqRequestHandler, IqRequestType } from './iq/IqRegistry';
import { IqTracker } from './iq/IqTracker';
import { registerInfoHandlers } from './iq/info';
import { registerUserSearch } from './iq/search';
import { normalizeRoomJid, normalizeUserBareJid } from './jid/normalize';
import { asLocalFullJid } from './jid/resource';
import type { Logger } from './logger';
import type { MucOccupant } from './muc/MucRoom';
import { MucService } from './muc/MucService';
import { RemoteMucSession } from './muc/RemoteMucSession';
import { NS_REGISTER } from './muc/register';
import type { MucRoomSettings, MucStanding } from './muc/standing';
import { splitOccupantJid } from './muc/stanzas';
import { SUBMITTED_NODE_PREFIX, buildItemNotification, buildNodeDeletedNotification, registerFormsService } from './pubsub/forms';
import type { PubSubFormItem } from './pubsub/forms';
import { StanzaRouter } from './router/StanzaRouter';
import { S2SManager } from './s2s/S2SManager';
import type { XmppDnsResolver } from './s2s/dnsResolver';
import { resolveXmppServer } from './s2s/dnsResolver';
import { xml } from './xml/build';
import { buildReplace } from './xml/correction';
import { buildStanzaError } from './xml/errors';
import { NS_MAM, NS_MUC_ADMIN, NS_MUC_OWNER, NS_PING } from './xml/namespaces';
import { buildRetraction } from './xml/retraction';
import { securityLabelChildren } from './xml/securityLabel';

export type XMPPServerOptions = {
	/** Replaces the DNS lookup of remote domains. */
	resolver?: XmppDnsResolver;
};

export type SendChatMessageParams = {
	from: string;
	to: string;
	body: string;
	id?: string;
	thread?: string;
	replaceId?: string;
	retractId?: string;
	/** An XEP-0258 `<securitylabel>`, sent as given */
	securityLabel?: Element;
};
export type SendPresenceParams = {
	from: string;
	to: string;
	availability: 'available' | 'unavailable';
	show?: 'away' | 'chat' | 'dnd' | 'xa';
	status?: string;
};
export type SubscriptionType = 'subscribe' | 'subscribed' | 'unsubscribe' | 'unsubscribed';

/** Public entrypoint of the protocol core: runs S2S, hosted and remote MUC, and reports everything as typed events. */
export class XMPPServer {
	private readonly emitter = new Emitter<XMPPServerEventMap>();

	private readonly config: ResolvedXMPPServerConfig;

	private readonly logger: Logger;

	private readonly resolver: XmppDnsResolver;

	private readonly router: StanzaRouter;

	private readonly iqHandlers = new IqRegistry();

	private readonly iqRequests: IqTracker;

	private readonly muc: MucService;

	private readonly remoteMucSessions = new Map<string, RemoteMucSession>();

	private s2s: S2SManager | undefined;

	private startedAt: number | undefined;

	constructor(config: XMPPServerConfig, options: XMPPServerOptions = {}) {
		this.config = resolveConfig(config);
		this.logger = this.config.logger;
		this.resolver = options.resolver ?? resolveXmppServer;
		this.muc = new MucService({
			config: this.config,
			events: this.emitter,
			logger: this.logger,
			send: (stanza) => this.reply(stanza),
		});
		// Registered before the router's own ping, which answers every other address
		this.iqHandlers.register('get', 'ping', NS_PING, (iq) => this.muc.answerOccupantPing(iq));
		this.iqRequests = new IqTracker({ send: (stanza) => this.send(stanza), timeoutMs: this.config.iqTimeoutMs });
		this.emitter.on('connection.established', ({ domain, direction }) => {
			if (direction === 'inbound') {
				this.checkRemoteRoomsOf(domain);
			}
		});
		this.router = new StanzaRouter({
			config: this.config,
			events: this.emitter,
			logger: this.logger,
			reply: (stanza) => this.reply(stanza),
			listPublicRooms: () => this.muc.listPublicRooms(),
			describeRoom: (roomId) => this.muc.describeRoom(roomId),
			handleMucStanza: (stanza) => this.muc.handleStanza(stanza),
			iq: this.iqHandlers,
			settleIq: (response) => this.iqRequests.settle(response),
		});
		for (const type of ['get', 'set'] as const) {
			this.iqHandlers.register(type, 'query', NS_MAM, (iq) => this.muc.answerArchiveQuery(iq));
			this.iqHandlers.register(type, 'query', NS_MUC_ADMIN, (iq) => this.muc.answerAdminQuery(iq));
			this.iqHandlers.register(type, 'query', NS_MUC_OWNER, (iq) => this.muc.answerOwnerQuery(iq));
			this.iqHandlers.register(type, 'query', NS_REGISTER, (iq) => this.muc.answerRegisterQuery(iq));
		}
		registerInfoHandlers(this.iqHandlers, {
			config: this.config,
			uptimeSeconds: () => (this.startedAt === undefined ? 0 : (Date.now() - this.startedAt) / 1000),
		});
		registerUserSearch(this.iqHandlers, this.config);
		registerFormsService(this.iqHandlers, this.config);
	}

	/** Answers `type` requests whose payload is `<name xmlns=xmlns>` with `handler`; the returned function stops it. */
	handleIq(type: IqRequestType, name: string, xmlns: string, handler: IqRequestHandler): () => void {
		return this.iqHandlers.register(type, name, xmlns, handler);
	}

	/** Sends a request IQ to a remote entity and settles with its result; rejects with its error, a time-out or a failed send. */
	requestIq(iq: Element, options?: { timeoutMs?: number }): Promise<Element> {
		return this.iqRequests.request(iq, options);
	}

	get domain(): string {
		return this.config.domain;
	}

	get mucDomain(): string {
		return this.config.mucDomain;
	}

	get pubsubDomain(): string {
		return this.config.pubsubDomain;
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
		this.startedAt = Date.now();
		this.emitter.emit('server.started', { port: s2s.listeningPort ?? this.config.port });
	}

	async stop(): Promise<void> {
		if (!this.s2s) {
			return;
		}
		const { s2s } = this;
		this.s2s = undefined;
		this.startedAt = undefined;
		await s2s.stopAll();
		this.iqRequests.cancelAll(new ServerNotRunningError());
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

	async sendChatMessage(params: SendChatMessageParams): Promise<void> {
		const message = xml(
			'message',
			{ from: asLocalFullJid(params.from, this.domain), to: params.to, type: 'chat', id: params.id },
			xml('body', {}, params.body),
			buildReplace(params.replaceId),
			buildRetraction(params.retractId),
			securityLabelChildren(params.securityLabel),
		);
		if (params.thread) {
			message.cnode(xml('thread', {}, params.thread));
		}
		await this.send(message);
	}

	/** Tells the sender of `message` it was refused and nothing was done with it (security-labels R7). */
	async refuseMessage(message: Element, condition: 'policy-violation' | 'not-acceptable'): Promise<void> {
		await this.send(buildStanzaError(message, condition, 'modify'));
	}

	/** Tells the sender of `message` it could not be handled now, so it is not lost without a word and may be sent again. */
	async failMessage(message: Element): Promise<void> {
		await this.send(buildStanzaError(message, 'internal-server-error', 'wait'));
	}

	async sendPresence(params: SendPresenceParams): Promise<void> {
		const presence = xml('presence', {
			from: asLocalFullJid(params.from, this.domain),
			to: params.to,
			type: params.availability === 'unavailable' ? 'unavailable' : undefined,
		});
		if (params.show) {
			presence.cnode(xml('show', {}, params.show));
		}
		if (params.status) {
			presence.cnode(xml('status', {}, params.status));
		}
		await this.send(presence);
	}

	async probePresence(params: { from: string; to: string }): Promise<void> {
		await this.send(xml('presence', { from: params.from, to: params.to, type: 'probe' }));
	}

	async sendSubscription(params: { from: string; to: string; type: SubscriptionType }): Promise<void> {
		await this.send(xml('presence', { from: params.from, to: params.to, type: params.type }));
	}

	// --- Hosted MUC ---

	mucCreateRoom(params: { roomId: string; public?: boolean; subject?: string; subjectLabel?: Element; settings?: MucRoomSettings }): void {
		this.muc.createRoom(params);
	}

	mucDestroyRoom(roomId: string, reason?: string): void {
		this.muc.destroyRoom(roomId, reason);
	}

	mucAddLocalOccupant({
		roomId,
		localJid,
		nick,
		...standing
	}: { roomId: string; localJid: string; nick: string } & Partial<MucStanding>): void {
		this.muc.createRoom({ roomId }).addLocalOccupant({ nick, realJid: asLocalFullJid(localJid, this.domain), ...standing });
	}

	/** Gives an occupant of a hosted room, local or remote, their standing as Rocket.Chat now holds it (fmn-spiral-6 managed-rooms R7) */
	mucUpdateStanding(params: { roomId: string; bareJid: string } & MucStanding): void {
		const { roomId, bareJid, ...standing } = params;
		this.muc.getRoom(roomId)?.updateStanding(bareJid, standing);
	}

	mucRemoveLocalOccupant(params: { roomId: string; nick: string }): void {
		this.muc.getRoom(params.roomId)?.removeLocalOccupant(params.nick);
	}

	/** Current roster of a hosted room; undefined when the room is not registered. */
	listMucOccupants(roomId: string): MucOccupant[] | undefined {
		return this.muc.getRoom(roomId)?.listOccupants();
	}

	mucBroadcastMessage({
		roomId,
		...message
	}: {
		roomId: string;
		fromNick: string;
		body: string;
		id?: string;
		replaceId?: string;
		retractId?: string;
		securityLabel?: Element;
	}): Promise<void> {
		return this.muc.getRoom(roomId)?.broadcastFromLocal(message) ?? Promise.resolve();
	}

	mucInvite(params: { roomId: string; inviteeJid: string; inviterJid: string; reason?: string; password?: string }): void {
		this.muc.getRoom(params.roomId)?.invite({
			inviteeJid: params.inviteeJid,
			inviterJid: asLocalFullJid(params.inviterJid, this.domain),
			reason: params.reason,
			password: params.password,
		});
	}

	mucKickOccupant(params: { roomId: string; nick: string; reason?: string }): void {
		this.muc.getRoom(params.roomId)?.kick(params.nick, params.reason);
	}

	mucKickOccupantByJid(params: { roomId: string; bareJid: string; reason?: string }): void {
		const room = this.muc.getRoom(params.roomId);
		const occupant = room?.findOccupantByJid(params.bareJid);
		if (room && occupant) {
			room.kick(occupant.nick, params.reason);
		}
	}

	// --- Forms over pub-sub ---

	/**
	 * Notifies each subscriber of a form's new completed form (fmn-spiral-6 pubsub-forms R8); the caller has left out those
	 * not cleared for its label. A failed delivery is logged, not thrown.
	 */
	async notifyFormItem(params: { name: string; item: PubSubFormItem; subscribers: string[] }): Promise<void> {
		const node = `${SUBMITTED_NODE_PREFIX}${params.name}`;
		await Promise.all(
			params.subscribers.map((to) =>
				this.send(buildItemNotification({ from: this.pubsubDomain, to, node, item: params.item, id: crypto.randomUUID() })).catch(
					(error: Error) => this.logger.debug({ err: error, to }, 'Failed to notify a pub-sub subscriber'),
				),
			),
		);
	}

	/** Tells a retracted form's subscribers its nodes are gone (R11); a failed delivery is logged, not thrown */
	async notifyFormDeleted(params: { name: string; subscribers: string[] }): Promise<void> {
		const node = `${SUBMITTED_NODE_PREFIX}${params.name}`;
		await Promise.all(
			params.subscribers.map((to) =>
				this.send(buildNodeDeletedNotification({ from: this.pubsubDomain, to, node, id: crypto.randomUUID() })).catch((error: Error) =>
					this.logger.debug({ err: error, to }, 'Failed to tell a pub-sub subscriber a node is gone'),
				),
			),
		);
	}

	// --- Remote MUC (we join as a client on behalf of a local user) ---

	async mucJoinRemoteRoom(params: {
		localJid: string;
		roomJid: string;
		nick: string;
		maxHistoryStanzas?: number;
		password?: string;
		/** Keeps the session and retries the join until the room accepts or refuses it for good (fmn-spiral-6 room-rejoin R7) */
		untilAccepted?: boolean;
	}): Promise<void> {
		const key = this.remoteKey(params.localJid, params.roomJid);
		if (this.remoteMucSessions.has(key)) {
			return;
		}
		const where = { roomJid: params.roomJid, localJid: params.localJid };
		let lostAt: number | undefined;
		const session = new RemoteMucSession({
			roomJid: params.roomJid,
			localBareJid: params.localJid,
			nick: params.nick,
			maxHistoryStanzas: params.maxHistoryStanzas,
			password: params.password,
			send: (stanza) => this.send(stanza),
			requestIq: (iq) => this.requestIq(iq),
			onLost: (loss) => {
				lostAt = Date.now();
				this.logger.warn({ ...where, ...loss }, 'A remote room no longer counts our member as an occupant; joining again');
				this.emitter.emit('muc.remoteSessionLost', where);
			},
			onMessageRefused: (messageId) =>
				this.logger.warn({ ...where, messageId }, "A remote room refused our member's message; it was not delivered"),
			onRejoinAttempt: ({ attempt, error }) =>
				this.logger.info(
					{ ...where, attempt, ...(error && { err: error }) },
					error ? 'Could not send a rejoin to a remote room' : 'Sent a rejoin to a remote room',
				),
			onJoined: (occupants) => {
				if (lostAt !== undefined) {
					this.logger.info({ ...where, downtimeMs: Date.now() - lostAt }, 'Rejoined a remote room');
					lostAt = undefined;
				}
				this.emitter.emit('muc.remoteJoined', { roomJid: params.roomJid, localJid: params.localJid, nick: params.nick, occupants });
			},
			onJoinFailed: (condition) => {
				this.remoteMucSessions.delete(key);
				this.emitter.emit('muc.remoteJoinFailed', { roomJid: params.roomJid, localJid: params.localJid, condition });
			},
			onOccupantJoined: (occupant) => this.emitter.emit('muc.remoteOccupantJoined', { roomJid: params.roomJid, occupant }),
			onOccupantLeft: (nick) => this.emitter.emit('muc.remoteOccupantLeft', { roomJid: params.roomJid, nick }),
			onOwnMessageArchived: ({ id, stanzaId }) =>
				this.emitter.emit('muc.remoteOwnMessageArchived', { roomJid: params.roomJid, localJid: params.localJid, id, stanzaId }),
			onMessage: (msg) =>
				this.emitter.emit('muc.remoteMessage', {
					roomJid: params.roomJid,
					...msg,
					fromJid: this.disclosedRemoteOccupantJid(params.roomJid, msg.fromNick),
				}),
		});
		this.remoteMucSessions.set(key, session);
		if (params.untilAccepted) {
			await session.joinUntilAccepted();
			return;
		}
		try {
			await session.join();
		} catch (error) {
			// A join that never reached the room holds no place in it, so the next attempt starts over
			if (this.remoteMucSessions.get(key) === session) {
				this.remoteMucSessions.delete(key);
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

	/**
	 * Who holds `nick` in a remote room as our sessions see it: one of our own users, or someone else, with the real JID the
	 * room disclosed to any of our sessions (fmn-spiral-6 remote-rooms R9)
	 */
	remoteOccupantOf(roomJid: string, nick: string): { ours: true } | { ours: false; jid?: string } {
		if ([...this.remoteMucSessions.values()].some((session) => session.roomJid === roomJid && session.nick === nick)) {
			return { ours: true };
		}
		return { ours: false, jid: this.disclosedRemoteOccupantJid(roomJid, nick) };
	}

	/** A server connected to us, which may have restarted and forgotten our members in its rooms (fmn-spiral-6 room-rejoin R4) */
	private checkRemoteRoomsOf(domain: string): void {
		const peer = domain.toLowerCase();
		for (const session of this.remoteMucSessions.values()) {
			const roomDomain = session.roomJid.split('@').pop()?.toLowerCase() ?? '';
			if (roomDomain === peer || roomDomain.endsWith(`.${peer}`)) {
				void session.roomDomainConnected();
			}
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
		retractId?: string;
		securityLabel?: Element;
	}): Promise<void> {
		const session = this.remoteMucSessions.get(this.remoteKey(localJid, roomJid));
		if (!session) {
			throw new NotJoinedToRemoteRoomError(roomJid, localJid);
		}
		await session.sendMessage(message);
	}

	/**
	 * Who the occupant holding `nick` really is, as far as the room told any of our sessions.
	 * Never a JID on our own domains: their users only ever speak in the room through us.
	 */
	private disclosedRemoteOccupantJid(roomJid: string, nick: string): string | undefined {
		const realJid = [...this.remoteMucSessions.values()]
			.filter((session) => session.roomJid === roomJid)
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
		} else if (stanza.attrs.type === 'error') {
			session.handleMessageError(stanza);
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
