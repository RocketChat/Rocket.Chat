import { api, License, Message, Room, ServiceClass, Settings } from '@rocket.chat/core-services';
import type { IXMPPServerService } from '@rocket.chat/core-services';
import {
	isBannedSubscription,
	isEditedMessage,
	isRoomXMPPFederated,
	isRoomXMPPHostedMuc,
	isRoomXMPPRemoteMuc,
	isUserXMPPFederated,
} from '@rocket.chat/core-typings';
import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { Messages, Rooms, Subscriptions, Users } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';

import { XMPP_SERVER_DEFAULTS, type MucJoinDecision, type XMPPServerConfig } from '../config';
import { InvalidJidError } from '../errors';
import type { IncomingChatMessage, IncomingPresence, XMPPServerEventMap } from '../events';
import { normalizeDomain, normalizeUserBareJid } from '../jid/normalize';
import type { Logger as CoreLogger } from '../logger';
import type { XmppDnsResolver } from '../s2s/dnsResolver';
import type { ChatState } from '../xml/chatStates';
import { XMPPServer, type SendPresenceParams } from '../XMPPServer';
import type { XMPPServerConfiguration } from './configuration';
import { isXMPPSettingKey, readXMPPServerConfiguration } from './configuration';
import { activityDisplayName, remoteOccupantRecord } from './helpers/activityDisplayName';
import type { ActivityNamedUser } from './helpers/activityDisplayName';
import { domainOfJid, localJidOf, localUsernameOf, remoteUsernameOf, toBareJid } from './helpers/jid';
import { LatestStatuses } from './helpers/latestStatuses';
import { deriveInboundEventId, deriveInboundMessageId } from './helpers/messageId';
import type { InboundEventKey, InboundMessageKey } from './helpers/messageId';
import { mapPresenceToStatus, mapStatusToPresence } from './helpers/presence';
import { mirroredRoomDisplayName, mirroredRoomName } from './helpers/remoteRoom';
import { TypingIndicators } from './helpers/typingIndicators';
import type { TypingIndicatorKey, TypingIndicatorPlace } from './helpers/typingIndicators';
import { createOrUpdateRemoteAuthor, createOrUpdateXMPPUser } from './helpers/xmppUser';

function toCoreLogger(logger: Logger): CoreLogger {
	const log = (level: 'debug' | 'info' | 'warn' | 'error') => (obj: unknown, msg?: string) => {
		if (typeof obj === 'string') {
			logger[level](obj);
		} else {
			logger[level]({ ...(obj as object), ...(msg ? { msg } : {}) });
		}
	};
	const adapter: CoreLogger = {
		debug: log('debug'),
		info: log('info'),
		warn: log('warn'),
		error: log('error'),
		child: () => adapter,
	};
	return adapter;
}

/** Everything the hosted-MUC helpers need from a room document. */
const HOSTED_ROOM_PROJECTION = { _id: 1, t: 1, u: 1, topic: 1, xmppFederation: 1 } as const;

const RECHECK_FIRST_MS = 1_000;
const RECHECK_MAX_MS = 60_000;
/** How often a running server confirms its license. */
const LICENSE_CHECK_MS = 30_000;
/** How long the settings may take to show their licensed values after a `license.module` event. */
const LICENSE_SETTLE_MS = 60_000;

const coreRoomIdOf = (mucJid: string): string => mucJid.split('@')[0];

/** A message from the wire, in whichever kind of room it arrived. */
type InboundMessage = InboundEventKey & {
	author: IUser;
	body: string;
	replaceId?: string;
};

/** The settings that decide whether DM partners get presence and which caps it carries. */
type PresenceSettings = Pick<XMPPServerConfiguration, 'presenceEnabled' | 'chatStatesEnabled'>;

const INBOUND_EVENTS = [
	'connection.established',
	'connection.lost',
	'connection.failed',
	'error',
	'message.received',
	'message.chatState',
	'message.error',
	'presence.received',
	'presence.subscriptionRequest',
	'presence.subscribed',
	'presence.unsubscribed',
	'presence.probe',
	'presence.error',
	'muc.occupantJoined',
	'muc.occupantLeft',
	'muc.messageReceived',
	'muc.chatStateReceived',
	'muc.subjectChanged',
	'muc.inviteReceived',
	'muc.remoteJoined',
	'muc.remoteJoinFailed',
	'muc.remoteOccupantJoined',
	'muc.remoteOccupantLeft',
	'muc.remoteMessage',
	'muc.remoteChatState',
	'muc.remoteSessionLost',
] as const satisfies readonly (keyof XMPPServerEventMap)[];

/** A DM partner's typing indicator, which all their resources share (chat-states R3); none when either JID names no user. */
const directIndicatorOf = ({ from, to }: { from: string; to: string }): TypingIndicatorKey | undefined => {
	try {
		return { room: normalizeUserBareJid(to), user: normalizeUserBareJid(from) };
	} catch {
		return undefined;
	}
};

/** An event the service handles detached: one the protocol core decoded, or a local user's activity in a room. */
type HandledEvent = keyof XMPPServerEventMap | 'room.user-activity';

/** Called when an event starts being handled; the returned callback is called once it settles. */
export type InboundHandlerObserver = (event: HandledEvent) => (outcome: 'ok' | 'error') => void;

export type XMPPServerServiceOptions = {
	/** When false, inbound traffic is decoded and counted but never reaches Rocket.Chat. Default true. */
	forwardToRocketChat?: boolean;
	/** Lets the host measure how far Rocket.Chat-side handling lags behind what arrives on the wire. */
	observeHandler?: InboundHandlerObserver;
	/** Replaces DNS resolution of remote domains, e.g. to point load-test peers at local ports. */
	resolver?: XmppDnsResolver;
};

export class XMPPServerService extends ServiceClass implements IXMPPServerService {
	protected name = 'xmpp-server';

	private readonly logger = new Logger('XMPPServer');

	private readonly forwardToRocketChat: boolean;

	private readonly observeHandler: InboundHandlerObserver | undefined;

	private readonly resolver: XmppDnsResolver | undefined;

	private readonly inboundEventCounts = new Map<string, number>(INBOUND_EVENTS.map((type) => [type, 0]));

	private readonly eventIdsBeingSaved = new Set<string>();

	private readonly latestInviteByRoomJid = new Map<string, Promise<void>>();

	private server: XMPPServer | undefined;

	private fingerprint: string | undefined;

	private presenceEnabled = false;

	private chatStatesEnabled = false;

	/** Whether a listener has run under the two settings above, so that a change of them can be told from the first start. */
	private listenerHasRun = false;

	/** The resend a change of those settings calls for (presence R9, chat-states R13), kept until it completes on the listener running then, so that a restart sends it again. */
	private presenceResend: { availableOnly: boolean; runningOn?: XMPPServer } | undefined;

	private readonly statuses = new LatestStatuses();

	private readonly typing = new TypingIndicators((activity) => {
		void api.broadcast('user.activity', activity);
	});

	private messageIdSecret = '';

	/** The latest activity report of each local user in each room, so that one overtaken by a later report is dropped. */
	private readonly latestActivityReport = new Map<string, number>();

	private activityReports = 0;

	private reconfiguring: Promise<void> = Promise.resolve();

	private recheck: NodeJS.Timeout | undefined;

	private recheckMs = RECHECK_FIRST_MS;

	private stopRequested = false;

	private licenseCheck: NodeJS.Timeout | undefined;

	private licenseWasMissing = false;

	private licenseSettlesAt = 0;

	constructor({ forwardToRocketChat = true, observeHandler, resolver }: XMPPServerServiceOptions = {}) {
		super();
		this.forwardToRocketChat = forwardToRocketChat;
		this.observeHandler = observeHandler;
		this.resolver = resolver;

		this.onEvent('presence.status', async ({ user }): Promise<void> => {
			if (!user.username || isUserXMPPFederated(user)) {
				return;
			}
			const heard = this.statuses.note(user._id, user.status);
			if (!this.server || !this.presenceEnabled) {
				return;
			}
			await this.broadcastLocalPresence(user, heard);
		});

		this.onEvent('room.user-activity', async (activity): Promise<void> => {
			if (this.server) {
				this.track('room.user-activity', this.sendLocalActivity(activity), "Failed to send a local user's chat state");
			}
		});

		this.onEvent('watch.settings', async ({ setting }): Promise<void> => {
			if (isXMPPSettingKey(setting._id)) {
				await this.reconfigure();
			}
		});

		this.onEvent('watch.rooms', async ({ clientAction, room }): Promise<void> => {
			if (clientAction === 'updated') {
				await this.onRoomUpdated(room);
			}
		});

		this.onEvent('license.module', async ({ module }): Promise<void> => {
			if (module === 'xmpp-federation') {
				this.licenseSettlesAt = Date.now() + LICENSE_SETTLE_MS;
				this.recheckMs = RECHECK_FIRST_MS;
				await this.reconfigure();
			}
		});
	}

	override async started(): Promise<void> {
		this.stopRequested = false;
		clearInterval(this.licenseCheck);
		this.licenseCheck = setInterval(() => void this.checkLicense(), LICENSE_CHECK_MS).unref();
		await this.reconfigure();
	}

	override async stopped(): Promise<void> {
		this.stopRequested = true;
		clearInterval(this.licenseCheck);
		await this.stopServer();
		await this.reconfiguring;
		this.scheduleRecheck(false);
		await this.stopServer();
	}

	isRunning(): boolean {
		return this.server?.isRunning ?? false;
	}

	/** Totals of events decoded by the protocol core since the service was created. */
	getInboundEventCounts(): Record<string, number> {
		return Object.fromEntries(this.inboundEventCounts);
	}

	/** Brings the listener in line with the current settings and license; runs one at a time so a burst of changes cannot race two listeners onto the port. */
	private reconfigure(): Promise<void> {
		this.reconfiguring = this.reconfiguring.then(async () => {
			if (this.stopRequested) {
				return;
			}

			let config: XMPPServerConfiguration;
			try {
				config = await readXMPPServerConfiguration((key) => Settings.get(key), await License.hasModule('xmpp-federation'));
			} catch (err) {
				this.logger.error({ msg: 'Failed to read native XMPP server configuration', err });
				this.scheduleRecheck(true);
				return;
			}

			this.scheduleRecheck(config.awaitingLicense || Date.now() < this.licenseSettlesAt);
			try {
				await this.applyConfiguration(config);
			} catch (err) {
				this.logger.error({ msg: 'Failed to configure native XMPP server', err });
			}
		});
		return this.reconfiguring;
	}

	/** Reads the configuration again later while it could not be read or the feature is switched on without the license, since a `license.module` event can miss a service that is still starting, and for a while after that event, since Rocket.Chat sends it before its settings show their licensed values. */
	private scheduleRecheck(due: boolean): void {
		clearTimeout(this.recheck);
		this.recheck = undefined;
		if (!due) {
			this.recheckMs = RECHECK_FIRST_MS;
			return;
		}
		const delayMs = this.recheckMs;
		this.recheckMs = Math.min(delayMs * 2, RECHECK_MAX_MS);
		this.recheck = setTimeout(() => void this.reconfigure(), delayMs);
	}

	/** Stops a running server whose license lost the module with no `license.module` event to say so (configuration-and-lifecycle R15). */
	private async checkLicense(): Promise<void> {
		// Only an explicit `false` counts: anything else is a license that could not be read
		const granted: unknown = this.isRunning() ? await License.hasModule('xmpp-federation').catch(() => undefined) : undefined;
		if (granted !== false) {
			this.licenseWasMissing = false;
			return;
		}
		if (!this.licenseWasMissing) {
			this.licenseWasMissing = true;
			return;
		}
		this.licenseWasMissing = false;
		// Ahead of the queue: a configuration still rejoining remote rooms can hold it for minutes
		await this.stopServer();
		await this.reconfigure();
	}

	private async applyConfiguration(config: XMPPServerConfiguration): Promise<void> {
		if (!config.enabled || !config.domain) {
			await this.stopServer();
			return;
		}

		this.messageIdSecret = config.messageIdSecret;

		const fingerprint = this.fingerprintOf(config);
		const previous: PresenceSettings | undefined = this.listenerHasRun
			? { presenceEnabled: this.presenceEnabled, chatStatesEnabled: this.chatStatesEnabled }
			: undefined;

		if (this.server?.isRunning && this.fingerprint === fingerprint) {
			this.presenceEnabled = config.presenceEnabled;
			this.chatStatesEnabled = config.chatStatesEnabled;
			this.server.setChatStatesEnabled(config.chatStatesEnabled);
			if (!config.chatStatesEnabled) {
				// chat-states R12; a restart clears them in stopServer
				this.typing.clearAll();
			}
			this.resendPresenceAfterChange(previous, config);
			this.logger.debug('XMPP server configuration updated (no restart required)');
			return;
		}

		await this.stopServer();

		try {
			const server = new XMPPServer(this.toCoreConfig(config), { resolver: this.resolver });
			this.observeInboundEvents(server);
			if (this.forwardToRocketChat) {
				this.attachHandlers(server, config);
			} else {
				this.logger.warn('XMPP server running in decode-only mode: inbound traffic will not reach Rocket.Chat');
			}
			await server.start();
			this.server = server;
			this.fingerprint = fingerprint;
			this.presenceEnabled = config.presenceEnabled;
			this.chatStatesEnabled = config.chatStatesEnabled;
			this.listenerHasRun = true;
			this.logger.info(`XMPP server started for domain ${config.domain} on port ${config.port}`);
		} catch (error) {
			this.logger.error({ msg: 'Failed to start XMPP server', err: error });
			throw error;
		}

		this.resendPresenceAfterChange(previous, config);

		// A failure here degrades group chat but must not take the listener down with it.
		await this.restoreMucState().catch((error) => this.logger.error({ msg: 'Failed to restore MUC state', err: error }));
	}

	private async restoreMucState(): Promise<void> {
		await this.registerHostedRooms();
		await this.rejoinRemoteMucRooms();
	}

	private async stopServer(): Promise<void> {
		if (!this.server) {
			return;
		}
		const { server } = this;
		this.server = undefined;
		this.fingerprint = undefined;
		// A stopped server cannot receive the chat state that would clear them (chat-states R19)
		this.typing.clearAll();
		try {
			await server.stop();
			this.logger.info('XMPP server stopped');
		} catch (error) {
			this.logger.error({ msg: 'Error stopping XMPP server', err: error });
		}
	}

	async sendMessage(message: IMessage, room: IRoom, user: IUser): Promise<void> {
		if (!this.server || !isRoomXMPPFederated(room) || !user.username) {
			return;
		}
		const localJid = this.addressOf(user);
		if (!localJid) {
			return;
		}

		const federation = room.xmppFederation;
		// XEP-0308 corrections carry an id of their own and always point back at the original message
		const stanza = isEditedMessage(message) ? { id: Random.id(), replaceId: message._id } : { id: message._id };

		switch (federation.role) {
			case 'dm':
				if (federation.with) {
					await this.server.sendChatMessage({
						from: localJid,
						to: federation.with,
						body: message.msg,
						...stanza,
					});
				}
				break;
			case 'host-muc':
				if (federation.muc) {
					this.server.mucBroadcastMessage({ roomId: coreRoomIdOf(federation.muc), fromNick: user.username, body: message.msg, ...stanza });
				}
				break;
			case 'remote-muc':
				if (federation.muc) {
					// The author may have no session in the room yet
					await this.joinRemoteMUC(user._id, room._id);
					await this.server.mucSendToRemoteRoom({
						localJid,
						roomJid: federation.muc,
						body: message.msg,
						...stanza,
					});
				}
				break;
		}
	}

	/** Sends the chat state a local user's typing, or its end, calls for in an XMPP room (chat-states R1, R7, R16). */
	private async sendLocalActivity({ rid, uid, activities }: { rid: string; uid: string; activities: string[] }): Promise<void> {
		const key = `${rid}\0${uid}`;
		const report = ++this.activityReports;
		this.latestActivityReport.set(key, report);
		try {
			await this.sendActivityReport({ rid, uid, activities }, () => this.latestActivityReport.get(key) === report);
		} finally {
			if (this.latestActivityReport.get(key) === report) {
				this.latestActivityReport.delete(key);
			}
		}
	}

	/** Each report carries the user's whole activity in the room, so one a later report overtook while it was read is dropped (R1, R16). */
	private async sendActivityReport(
		{ rid, uid, activities }: { rid: string; uid: string; activities: string[] },
		isLatest: () => boolean,
	): Promise<void> {
		// Every room of the workspace reports typing: one that is not an XMPP room must cost no more than this read
		const room = await Rooms.findOneById(rid, { projection: { xmppFederation: 1, uids: 1 } });
		if (!room || !isRoomXMPPFederated(room)) {
			return;
		}
		// Any user may report typing in any room they name: a DM partner sees only the other member's (R1)
		if (room.xmppFederation.role === 'dm' && !room.uids?.includes(uid)) {
			return;
		}
		const user = await Users.findOneById(uid, { projection: { username: 1, federated: 1, xmppFederation: 1 } });
		if (!user?.username || isUserXMPPFederated(user) || !isLatest()) {
			return;
		}
		const { server } = this;
		const localJid = this.addressOf(user);
		if (!server || !localJid) {
			return;
		}

		const typing = activities.includes('user-typing');
		const federation = room.xmppFederation;
		switch (federation.role) {
			case 'dm':
				if (federation.with) {
					await server.reportActivity({ kind: 'dm', userJid: localJid, partnerJid: federation.with, typing });
				}
				break;
			case 'host-muc':
				if (federation.muc) {
					await server.reportActivity({ kind: 'host-muc', roomId: coreRoomIdOf(federation.muc), nick: user.username, typing });
				}
				break;
			case 'remote-muc':
				if (federation.muc) {
					await server.reportActivity({ kind: 'remote-muc', localJid, roomJid: federation.muc, typing });
				}
				break;
		}
	}

	async registerHostedRoom(room: IRoom): Promise<void> {
		this.syncHostedRoomWithCore(room);
	}

	async inviteToHostedRoom(rid: string, inviterId: string, jid: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const [room, inviter] = await Promise.all([
			Rooms.findOneById(rid, { projection: HOSTED_ROOM_PROJECTION }),
			Users.findOneById(inviterId, { projection: { username: 1 } }),
		]);
		const inviterJid = inviter && this.addressOf(inviter);
		if (!room || !isRoomXMPPHostedMuc(room) || !inviterJid) {
			return;
		}

		this.syncHostedRoomWithCore(room);
		this.server.mucInvite({
			roomId: coreRoomIdOf(room.xmppFederation.muc),
			inviteeJid: toBareJid(jid),
			inviterJid,
		});
		this.logger.debug({ msg: 'Sent MUC invite', room: room.xmppFederation.muc, to: jid });
	}

	async addHostedRoomMember(rid: string, userId: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const [room, user] = await Promise.all([
			Rooms.findOneById(rid, { projection: HOSTED_ROOM_PROJECTION }),
			Users.findOneById(userId, { projection: { username: 1, federated: 1, xmppFederation: 1 } }),
		]);
		if (!room || !isRoomXMPPHostedMuc(room) || !user?.username || isUserXMPPFederated(user)) {
			return;
		}
		const localJid = this.addressOf(user);
		if (!localJid) {
			return;
		}

		this.syncHostedRoomWithCore(room);
		this.server.mucAddLocalOccupant({
			roomId: coreRoomIdOf(room.xmppFederation.muc),
			localJid,
			nick: user.username,
			role: room.u?._id === user._id ? 'moderator' : 'participant',
		});
	}

	async removeHostedRoomMember(rid: string, userId: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const [room, user] = await Promise.all([
			Rooms.findOneById(rid, { projection: HOSTED_ROOM_PROJECTION }),
			Users.findOneById(userId, { projection: { username: 1, federated: 1, xmppFederation: 1 } }),
		]);
		if (!room || !isRoomXMPPHostedMuc(room) || !user?.username) {
			return;
		}

		const roomId = coreRoomIdOf(room.xmppFederation.muc);
		if (isUserXMPPFederated(user)) {
			this.server.mucKickOccupantByJid({ roomId, bareJid: user.username });
			return;
		}
		this.server.mucRemoveLocalOccupant({ roomId, nick: user.username });
	}

	/** Keeps what the MUC service advertises for a hosted room in step with its Rocket.Chat settings. */
	private async onRoomUpdated(room: Pick<IRoom, '_id'> & Partial<IRoom>): Promise<void> {
		if (!this.server || !isRoomXMPPHostedMuc(room)) {
			return;
		}
		// The payload may be partial; a missing `t` must not read as a private group
		const current = await Rooms.findOneById(room._id, { projection: HOSTED_ROOM_PROJECTION });
		if (current) {
			this.syncHostedRoomWithCore(current);
		}
	}

	private syncHostedRoomWithCore(room: Pick<IRoom, 't' | 'topic' | 'xmppFederation'>): void {
		if (!this.server || !isRoomXMPPHostedMuc(room)) {
			return;
		}
		this.server.mucCreateRoom({
			roomId: coreRoomIdOf(room.xmppFederation.muc),
			public: room.t === 'c',
			subject: room.topic ?? '',
		});
	}

	async banFromHostedRoom(rid: string, userId: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const [room, user] = await Promise.all([
			Rooms.findOneById(rid, { projection: HOSTED_ROOM_PROJECTION }),
			Users.findOneById(userId, { projection: { username: 1, federated: 1, xmppFederation: 1 } }),
		]);
		if (!room || !isRoomXMPPHostedMuc(room) || !user?.username) {
			return;
		}
		const bareJid = isUserXMPPFederated(user) ? user.username : this.addressOf(user);
		if (bareJid) {
			this.server.mucBanOccupantByJid({ roomId: coreRoomIdOf(room.xmppFederation.muc), bareJid });
		}
	}

	async destroyHostedRoom(rid: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const room = await Rooms.findOneById(rid, { projection: HOSTED_ROOM_PROJECTION });
		if (room && isRoomXMPPHostedMuc(room)) {
			const roomId = coreRoomIdOf(room.xmppFederation.muc);
			this.server.mucDestroyRoom(roomId);
			// Its occupants leave with it, and so does their typing (chat-states R9)
			this.typing.clearRoom(`${roomId}@${this.server.mucDomain}`);
		}
	}

	private async isBannedFrom(rid: string, userId: string): Promise<boolean> {
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(rid, userId, { projection: { status: 1 } });
		return subscription !== null && isBannedSubscription(subscription);
	}

	/** Re-registers every hosted room and its local occupants with the core. */
	private async registerHostedRooms(): Promise<void> {
		const rooms = await Rooms.findByXMPPRole('host-muc', { projection: HOSTED_ROOM_PROJECTION }).toArray();
		for (const room of rooms) {
			this.syncHostedRoomWithCore(room);
			await this.registerLocalOccupants(room);
		}
		if (rooms.length) {
			this.logger.debug(`Registered ${rooms.length} hosted MUC room(s)`);
		}
	}

	/** Re-publishes the room's local members as virtual occupants after a restart. */
	private async registerLocalOccupants(room: Pick<IRoom, '_id' | 't' | 'u' | 'xmppFederation'>): Promise<void> {
		if (!this.server || !isRoomXMPPHostedMuc(room)) {
			return;
		}
		const roomId = coreRoomIdOf(room.xmppFederation.muc);
		const subscriptions = await Subscriptions.findByRoomIdExceptBanned(room._id, { projection: { 'u._id': 1 } }).toArray();
		const members = await Users.findByIds(
			subscriptions.map(({ u }) => u._id),
			{ projection: { username: 1, xmppFederation: 1 } },
		).toArray();

		for (const member of members) {
			// Remote occupants join by themselves
			if (!member.username || isUserXMPPFederated(member)) {
				continue;
			}
			const localJid = this.addressOf(member);
			if (!localJid) {
				continue;
			}
			this.server.mucAddLocalOccupant({
				roomId,
				localJid,
				nick: member.username,
				role: room.u?._id === member._id ? 'moderator' : 'participant',
			});
		}
	}

	async joinRemoteMUC(userId: string, rid: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const [user, room] = await Promise.all([
			Users.findOneById(userId, { projection: { username: 1, federated: 1, xmppFederation: 1 } }),
			Rooms.findOneById(rid, { projection: { xmppFederation: 1 } }),
		]);
		if (!user?.username || isUserXMPPFederated(user) || !room || !isRoomXMPPRemoteMuc(room)) {
			return;
		}
		const localJid = this.addressOf(user);
		if (!localJid) {
			return;
		}
		await this.server.mucJoinRemoteRoom({
			localJid,
			roomJid: room.xmppFederation.muc,
			nick: user.username,
			// History catches up on messages missed while offline; decode-only mode has nowhere to store them
			...(!this.forwardToRocketChat && { maxHistoryStanzas: 0 }),
		});
	}

	async leaveRemoteMUC(userId: string, rid: string): Promise<void> {
		if (!this.server) {
			return;
		}
		const [user, room] = await Promise.all([
			Users.findOneById(userId, { projection: { username: 1 } }),
			Rooms.findOneById(rid, { projection: { xmppFederation: 1 } }),
		]);
		if (!user?.username || !room || !isRoomXMPPRemoteMuc(room)) {
			return;
		}
		const localJid = this.addressOf(user);
		if (!localJid) {
			return;
		}
		await this.server.mucLeaveRemoteRoom({
			localJid,
			roomJid: room.xmppFederation.muc,
		});
	}

	/** Rejoins every local member of every mirrored remote room ([ADR 0009](../../docs/adr/0009-one-remote-muc-session-per-local-member.md)). */
	private async rejoinRemoteMucRooms(): Promise<void> {
		const rooms = await Rooms.findByXMPPRole('remote-muc', { projection: { _id: 1, xmppFederation: 1 } }).toArray();

		for (const room of rooms) {
			if (!isRoomXMPPRemoteMuc(room)) {
				continue;
			}
			const subscriptions = await Subscriptions.findByRoomId(room._id, { projection: { 'u._id': 1 } }).toArray();
			for (const { u } of subscriptions) {
				if (this.stopRequested) {
					return;
				}
				await this.joinRemoteMUC(u._id, room._id).catch((err) =>
					this.logger.warn({ msg: 'Failed to rejoin remote MUC', room: room.xmppFederation.muc, user: u._id, err }),
				);
			}
		}
		if (rooms.length) {
			this.logger.debug(`Rejoined ${rooms.length} remote MUC room(s)`);
		}
	}

	async ensureXMPPUsersExistLocally(jids: string[]): Promise<void> {
		for (const jid of jids) {
			await createOrUpdateXMPPUser({ jid });
		}
	}

	/** Stores a remote user's direct message in their DM with the addressee. */
	private async onIncomingDirectMessage(event: IncomingChatMessage): Promise<void> {
		// Decided before this message can create the DM, so that a new contact's chat state shows nothing (chat-states R5)
		await this.applyChatStateOf(this.receiveDirectChatState(event));

		const localUser = await this.findLocalUser(event.to);
		if (!localUser) {
			this.logger.debug({ msg: 'XMPP message for unknown local user', to: event.to });
			return;
		}

		const remoteJid = normalizeUserBareJid(event.from);
		const remoteUser = await createOrUpdateXMPPUser({ jid: remoteJid });

		const { rid } = await Room.createDirectMessage({ to: remoteUser._id, from: localUser._id });

		const room = await Rooms.findOneById(rid, { projection: { xmppFederation: 1 } });
		if (room && !isRoomXMPPFederated(room)) {
			await Rooms.setXMPPFederationById(rid, { version: 1, role: 'dm', with: remoteJid, origin: domainOfJid(remoteJid) });
		}

		await this.receiveMessage({
			rid,
			author: remoteUser,
			authorKey: remoteJid,
			originDomain: domainOfJid(remoteJid),
			body: event.body,
			senderId: event.id,
			replaceId: event.replaceId,
		});
	}

	/** Shows or clears a DM partner's typing; a chat state from anyone else, or to a username that does not exist, shows nothing (chat-states R3, R5). */
	private async receiveDirectChatState(event: { from: string; to: string; chatState?: ChatState }): Promise<void> {
		const key = directIndicatorOf(event);
		if (!this.server || !this.chatStatesEnabled || !key) {
			return;
		}
		return this.typing.receive(key, event.chatState, {
			conversation: 'dm',
			resolve: async () => {
				const localUser = await this.findLocalUser(event.to);
				const dm =
					localUser && (await Rooms.findOneXMPPDirectMessageByUserIdAndRemoteJid(localUser._id, key.user, { projection: { _id: 1 } }));
				if (!dm) {
					return undefined;
				}
				const partner = await Users.findOneByUsername(key.user, { projection: { username: 1, name: 1 } });
				return this.typingPlace(dm._id, partner ?? { username: key.user });
			},
		});
	}

	/** Shows or clears a hosted room occupant's typing, as for a DM partner except that `gone` leaves it as it is (chat-states R9). */
	private async receiveHostedChatState(
		mucJid: string,
		{ fromJid, fromNick, chatState }: { fromJid: string; fromNick: string; chatState?: ChatState },
	): Promise<void> {
		const occupantJid = remoteUsernameOf(fromJid);
		if (!this.server || !this.chatStatesEnabled || !occupantJid) {
			return;
		}
		return this.typing.receive({ room: mucJid, user: occupantJid }, chatState, {
			conversation: 'host-muc',
			resolve: async () => {
				const room = await Rooms.findOneByXMPPMucJid(mucJid, { projection: { _id: 1 } });
				if (!room) {
					return undefined;
				}
				// A chat state can arrive before the join has created the occupant's record
				const occupant = await Users.findOneByUsername(occupantJid, { projection: { username: 1, name: 1 } });
				return this.typingPlace(room._id, occupant ?? { username: occupantJid, name: fromNick });
			},
		});
	}

	/** Shows or clears a remote room occupant's typing as the user remote-muc R6 resolves for their nick, without creating that user (chat-states R10). */
	private async receiveRemoteChatState({
		roomJid,
		fromNick,
		fromJid,
		chatState,
	}: {
		roomJid: string;
		fromNick: string;
		fromJid?: string;
		chatState?: ChatState;
	}): Promise<void> {
		if (!this.server || !this.chatStatesEnabled) {
			return;
		}
		return this.typing.receive({ room: roomJid, user: fromNick }, chatState, {
			conversation: 'remote-muc',
			resolve: async () => {
				const room = await Rooms.findOneByXMPPMucJid(roomJid, { projection: { _id: 1 } });
				if (!room) {
					return undefined;
				}
				const record = remoteOccupantRecord({ roomJid, nick: fromNick, fromJid });
				const occupant = await Users.findOneByUsername(record.username, { projection: { username: 1, name: 1 } });
				return this.typingPlace(room._id, occupant ?? record);
			},
		});
	}

	/** An `unavailable` or error presence from a DM partner's bare JID ends their typing while presence is enabled; one from a resource leaves it (chat-states R3). */
	private clearPartnerTyping(presence: { from: string; to: string }): void {
		const key = directIndicatorOf(presence);
		if (this.presenceEnabled && key && toBareJid(presence.from) === presence.from) {
			this.typing.clear(key);
		}
	}

	/** The room a remote user's typing shows in, under the name the activity stream gives them. */
	private async typingPlace(roomId: string, user: ActivityNamedUser): Promise<TypingIndicatorPlace | undefined> {
		const name = activityDisplayName(user, (await Settings.get<boolean>('UI_Use_Real_Name')) ?? false);
		return name ? { roomId, name } : undefined;
	}

	/** Applies what a message says of its sender's typing without letting a failure there keep the message from being handled. */
	private applyChatStateOf(applying: Promise<void>): Promise<void> {
		return applying.catch((err) => this.logger.error({ msg: "Failed to show an XMPP user's chat state", err }));
	}

	private toCoreConfig(config: XMPPServerConfiguration): XMPPServerConfig {
		const tlsProvided = config.tlsCert.trim() !== '' && config.tlsKey.trim() !== '';
		return {
			domain: config.domain,
			port: config.port,
			mucSubdomain: config.mucSubdomain,
			...(tlsProvided ? { requireTls: true, tls: { cert: config.tlsCert, key: config.tlsKey } } : { requireTls: false }),
			allowedDomains: config.domainAllowList,
			chatStatesEnabled: config.chatStatesEnabled,
			// Decode-only mode must not read the database
			...(this.forwardToRocketChat && {
				delegates: {
					authorizeMucJoin: (params) =>
						this.authorizeMucJoin(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					authorizeUserDisco: (params) => this.authorizeUserDisco(params),
				},
			}),
			logger: toCoreLogger(this.logger),
		};
	}

	/** Counts every inbound event and, at debug level, logs its type. */
	private observeInboundEvents(server: XMPPServer): void {
		for (const type of INBOUND_EVENTS) {
			server.on(type, () => {
				this.inboundEventCounts.set(type, (this.inboundEventCounts.get(type) ?? 0) + 1);
				this.logger.debug({ msg: 'XMPP event', event: type });
			});
		}
	}

	/**
	 * Hosted-room join policy: public channels are open to any federated domain,
	 * private groups only to remote users who already hold a subscription (i.e. were invited),
	 * and neither to a user banned from the room nor to a JID a user of this server holds as username.
	 */
	private async authorizeMucJoin(mucDomain: string, params: { roomId: string; occupantJid: string }): Promise<MucJoinDecision> {
		const mucJid = `${params.roomId}@${mucDomain}`;
		const room = await Rooms.findOneByXMPPMucJid(mucJid, { projection: { _id: 1, t: 1 } });
		if (!room) {
			this.logger.warn({ msg: 'MUC join refused: no room hosts this JID', muc: mucJid, from: params.occupantJid });
			return { allow: false, reason: 'forbidden' };
		}

		const occupant = remoteUsernameOf(params.occupantJid);
		const holder = occupant ? await Users.findOneByUsername(occupant, { projection: { _id: 1, xmppFederation: 1 } }) : null;
		if (holder && !isUserXMPPFederated(holder)) {
			this.logger.warn({ msg: 'MUC join refused: a user of this server holds this JID', muc: mucJid, from: params.occupantJid });
			return { allow: false, reason: 'forbidden' };
		}
		const subscription = holder && (await Subscriptions.findOneByRoomIdAndUserId(room._id, holder._id, { projection: { status: 1 } }));
		if (subscription && isBannedSubscription(subscription)) {
			this.logger.warn({ msg: 'MUC join refused: banned from this room', muc: mucJid, from: params.occupantJid });
			return { allow: false, reason: 'banned' };
		}
		if (room.t === 'c') {
			return { allow: true };
		}
		if (!subscription) {
			this.logger.warn({ msg: 'MUC join refused: not a member of this private room', muc: mucJid, from: params.occupantJid });
			return { allow: false, reason: 'members-only' };
		}
		return { allow: true };
	}

	/** A local user's disco#info is answered only to the partners of their XMPP DMs (chat-states R6). */
	private async authorizeUserDisco({ userJid, requesterJid }: { userJid: string; requesterJid: string }): Promise<boolean> {
		const user = await this.findLocalUser(userJid);
		const dm = user && (await Rooms.findOneXMPPDirectMessageByUserIdAndRemoteJid(user._id, requesterJid, { projection: { _id: 1 } }));
		return !!dm;
	}

	private attachHandlers(server: XMPPServer, _config: XMPPServerConfiguration): void {
		server.on('message.received', (event) => {
			this.track('message.received', this.onIncomingDirectMessage(event), 'Failed to handle inbound XMPP message');
		});

		server.on('message.chatState', (event) => {
			this.track('message.chatState', this.receiveDirectChatState(event), "Failed to show an XMPP user's chat state");
		});

		server.on('presence.received', (event) => {
			if (event.availability === 'unavailable') {
				this.clearPartnerTyping(event);
			}
			this.track('presence.received', this.onIncomingPresence(event), 'Failed to handle inbound XMPP presence');
		});

		server.on('presence.error', (event) => this.clearPartnerTyping(event));

		server.on('presence.subscriptionRequest', (event) => {
			this.track('presence.subscriptionRequest', this.onSubscriptionRequest(event), 'Failed to handle XMPP subscription request');
		});

		server.on('presence.probe', (event) => {
			this.track('presence.probe', this.onPresenceProbe(event), 'Failed to answer XMPP presence probe');
		});

		server.on('muc.occupantJoined', (event) => {
			this.track(
				'muc.occupantJoined',
				this.onHostedOccupantJoined(`${event.roomId}@${server.mucDomain}`, event.jid, event.nick),
				'Failed to handle hosted MUC join',
			);
		});

		server.on('muc.occupantLeft', (event) => {
			// Leaving ends the occupant's typing, however they left (chat-states R9)
			const occupantJid = remoteUsernameOf(event.jid);
			if (occupantJid) {
				this.typing.clear({ room: `${event.roomId}@${server.mucDomain}`, user: occupantJid });
			}
			// Only a voluntary leave is mirrored back: a kick or a ban echoes a Rocket.Chat removal, and an unreachable or displaced occupant stays a member (hosted-muc R22, R23)
			if (event.reason === 'kicked' || event.reason === 'banned' || event.reason === 'unreachable' || event.reason === 'displaced') {
				return;
			}
			this.track(
				'muc.occupantLeft',
				this.onHostedOccupantLeft(`${event.roomId}@${server.mucDomain}`, event.jid),
				'Failed to handle hosted MUC leave',
			);
		});

		server.on('muc.messageReceived', (event) => {
			this.track(
				'muc.messageReceived',
				this.persistMucMessage(`${event.roomId}@${server.mucDomain}`, event),
				'Failed to persist hosted MUC message',
			);
		});

		server.on('muc.chatStateReceived', (event) => {
			this.track(
				'muc.chatStateReceived',
				this.receiveHostedChatState(`${event.roomId}@${server.mucDomain}`, event),
				"Failed to show an XMPP user's chat state",
			);
		});

		server.on('muc.remoteMessage', (event) => {
			this.track('muc.remoteMessage', this.onRemoteMucMessage(event), 'Failed to persist remote MUC message');
		});

		server.on('muc.remoteChatState', (event) => {
			this.track('muc.remoteChatState', this.receiveRemoteChatState(event), "Failed to show an XMPP user's chat state");
		});

		// As in a hosted room, leaving ends the occupant's typing (chat-states R9, R10)
		server.on('muc.remoteOccupantLeft', ({ roomJid, nick }) => this.typing.clear({ room: roomJid, user: nick }));

		server.on('muc.inviteReceived', (event) => {
			this.track('muc.inviteReceived', this.handleInviteInTurn(event), 'Failed to handle MUC invite');
		});
	}

	/** Handlers run detached from the stanza or broker event that triggered them; failures are logged, never thrown back into the stream. */
	private track(event: HandledEvent, handling: Promise<void>, failureMessage: string): void {
		const settle = this.observeHandler?.(event);
		handling.then(
			() => settle?.('ok'),
			(err) => {
				settle?.('error');
				this.logger.error({ msg: failureMessage, err });
			},
		);
	}

	/** Makes a remote occupant who joined a hosted room a member of it. */
	private async onHostedOccupantJoined(mucJid: string, occupantJid: string, nick: string): Promise<void> {
		const room = await Rooms.findOneByXMPPMucJid(mucJid);
		if (!room) {
			return;
		}

		const user = await createOrUpdateXMPPUser({ jid: toBareJid(occupantJid), name: nick });
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, { projection: { _id: 1 } });
		if (subscription) {
			return;
		}

		// Bypasses addUserToRoom on purpose: this is the echo of a join that already happened
		await Room.createUserSubscription({ room, ts: new Date(), userToBeAdded: user });
	}

	private async onHostedOccupantLeft(mucJid: string, occupantJid: string): Promise<void> {
		const room = await Rooms.findOneByXMPPMucJid(mucJid);
		const user = room && (await this.findXMPPUser(occupantJid));
		if (!room || !user || (await this.isBannedFrom(room._id, user._id))) {
			return;
		}
		// performUserRemoval runs no callbacks, so the removal does not bounce back as a kick
		await Room.performUserRemoval(room, user);
	}

	/** The record of the remote XMPP user a JID names, never that of a local user holding the same username. */
	private async findXMPPUser(jid: string): Promise<IUser | null> {
		const username = remoteUsernameOf(jid);
		const user = username ? await Users.findOneByUsername(username) : null;
		return user && isUserXMPPFederated(user) ? user : null;
	}

	/** The user of this server a JID on our domain names in any case, never a remote user whose username its localpart unescapes to. */
	private async findLocalUser(jid: string): Promise<Pick<IUser, '_id' | 'username' | 'status'> | null> {
		return Users.findOneLocalByUsernameIgnoringCase(localUsernameOf(jid), { projection: { _id: 1, username: 1, status: 1 } });
	}

	/** The JID a local user acts under on the XMPP network, or none when their username cannot be one (addressing R13). */
	private addressOf(user: Pick<IUser, '_id' | 'username'>): string | undefined {
		if (!this.server || !user.username) {
			return undefined;
		}
		try {
			return localJidOf(user.username, this.server.domain);
		} catch (err) {
			if (!(err instanceof InvalidJidError)) {
				throw err;
			}
			this.logger.warn({ msg: 'Local user has no XMPP address', user: user._id });
			return undefined;
		}
	}

	/** Persists a message received in a hosted MUC room (author addressed by real JID). */
	private async persistMucMessage(mucJid: string, message: XMPPServerEventMap['muc.messageReceived']): Promise<void> {
		await this.applyChatStateOf(this.receiveHostedChatState(mucJid, message));

		const { fromJid, fromNick, body, id, replaceId } = message;
		const room = await Rooms.findOneByXMPPMucJid(mucJid, { projection: { _id: 1 } });
		if (!room) {
			return;
		}
		const authorJid = normalizeUserBareJid(fromJid);
		const author = await createOrUpdateXMPPUser({ jid: authorJid, name: fromNick });
		await this.receiveMessage({
			rid: room._id,
			author,
			authorKey: authorJid,
			originDomain: domainOfJid(fromJid),
			body,
			senderId: id,
			replaceId,
		});
	}

	/** Persists a message received in a remote MUC we joined, authored by the occupant's own user record when the room says who they are. */
	private async onRemoteMucMessage({
		roomJid,
		fromNick,
		fromJid,
		body,
		id: roomStanzaId,
		originId,
		senderId,
		occupantId,
		replaceId,
		chatState,
	}: XMPPServerEventMap['muc.remoteMessage']): Promise<void> {
		await this.applyChatStateOf(this.receiveRemoteChatState({ roomJid, fromNick, fromJid, chatState }));

		const room = await Rooms.findOneByXMPPMucJid(roomJid);
		if (!room) {
			return;
		}

		// Our own relays come back to the other members' sessions, under a nick only the author's session recognizes
		const relayedId = replaceId ?? originId;
		if (relayedId && (await Messages.findOneById(relayedId, { projection: { _id: 1 } }))) {
			return;
		}
		// Without a real JID nothing ties the nick to the same person in another room
		const author = await createOrUpdateRemoteAuthor({ roomJid, nick: fromNick, fromJid });
		await this.ensureRemoteRoomMember(room, author);
		await this.receiveMessage({
			rid: room._id,
			author,
			// XEP-0308 requires the same nick; the occupant id keeps a later holder of the nick from correcting
			authorKey: occupantId ? `${fromNick}\0${occupantId}` : fromNick,
			originDomain: domainOfJid(roomJid),
			body,
			roomStanzaId,
			senderId,
			replaceId,
		});
	}

	/** Makes the author of a remote room's message a member of its mirror, however many copies of their messages arrive at once. */
	private async ensureRemoteRoomMember(room: IRoom, author: IUser): Promise<void> {
		const isMember = async () => !!(await Subscriptions.findOneByRoomIdAndUserId(room._id, author._id, { projection: { _id: 1 } }));
		if (await isMember()) {
			return;
		}
		try {
			await Room.createUserSubscription({ room, ts: new Date(), userToBeAdded: author, skipSystemMessage: true });
		} catch (err) {
			// A concurrent copy created it first
			if (!(await isMember())) {
				throw err;
			}
		}
	}

	/** Stores an inbound message, or applies it to the one it corrects, once however many copies arrive and however close together. */
	private async receiveMessage(message: InboundMessage): Promise<void> {
		const eventId = deriveInboundEventId(message) ?? `xmpp:${message.originDomain}:${message.rid}:${Random.id()}`;
		if (this.eventIdsBeingSaved.has(eventId)) {
			return;
		}
		this.eventIdsBeingSaved.add(eventId);
		try {
			if (await Messages.findOneByFederationId(eventId)) {
				return;
			}
			if (message.replaceId && (await this.applyCorrection(message, message.replaceId))) {
				return;
			}
			await this.storeMessage(message, eventId);
		} finally {
			this.eventIdsBeingSaved.delete(eventId);
		}
	}

	/** Replaces the text of the message `replaceId` names unless its author is banned from the room; false when the author has no such message in the room. */
	private async applyCorrection({ rid, author, authorKey, body }: InboundMessage, replaceId: string): Promise<boolean> {
		const id = this.deriveMessageId({ rid, authorKey, senderId: replaceId });
		const original = id && (await Messages.findOneById(id));
		if (!original || original.rid !== rid || original.u._id !== author._id) {
			return false;
		}
		if (await this.isBannedFrom(rid, author._id)) {
			return true;
		}
		// Every member session of a remote room delivers its own copy of the correction
		if (original.msg !== body) {
			await Message.updateMessage({ ...original, msg: body }, author, original);
		}
		return true;
	}

	private async storeMessage({ rid, author, authorKey, body, senderId }: InboundMessage, eventId: string): Promise<void> {
		const id = senderId && this.deriveMessageId({ rid, authorKey, senderId });
		// A sender that reuses one of its ids keeps the first message reachable and stores the new one under a random id
		const isIdFree = id && !(await Messages.findOneById(id, { projection: { _id: 1 } }));
		await Message.saveMessageFromFederation({
			...(isIdFree && { _id: id }),
			fromId: author._id,
			rid,
			federation_event_id: eventId,
			msg: body,
			ts: new Date(),
		});
	}

	/** Nothing until the secret is loaded: an id derived without it could be predicted, and would stay that way. */
	private deriveMessageId(key: InboundMessageKey): string | undefined {
		return this.messageIdSecret ? deriveInboundMessageId(this.messageIdSecret, key) : undefined;
	}

	/** Handles invitations to one room in turn, so a later one finds the room and membership an earlier one created. */
	private handleInviteInTurn(event: XMPPServerEventMap['muc.inviteReceived']): Promise<void> {
		const previous = this.latestInviteByRoomJid.get(event.roomJid) ?? Promise.resolve();
		const current = previous.catch(() => undefined).then(() => this.onMucInvite(event));
		this.latestInviteByRoomJid.set(event.roomJid, current);
		const forget = () => {
			if (this.latestInviteByRoomJid.get(event.roomJid) === current) {
				this.latestInviteByRoomJid.delete(event.roomJid);
			}
		};
		current.then(forget, forget);
		return current;
	}

	/** Makes the invited local user a member of the remote MUC's shadow room, creating it on first invite, and joins them into the MUC; never touches another kind of room. */
	private async onMucInvite(event: { roomJid: string; toLocalJid: string; fromJid: string }): Promise<void> {
		if (!this.server) {
			return;
		}
		const localUser = await this.findLocalUser(event.toLocalJid);
		if (!localUser) {
			return;
		}

		let room = await Rooms.findOneByXMPPMucJid(event.roomJid, { projection: { _id: 1, xmppFederation: 1 } });
		if (room && !isRoomXMPPRemoteMuc(room)) {
			this.logger.warn({ msg: 'MUC invite refused: the room is not a remote room', muc: event.roomJid, from: event.fromJid });
			return;
		}

		const inviter = await createOrUpdateXMPPUser({ jid: toBareJid(event.fromJid) });
		if (room) {
			await Room.addUserToRoom(room._id, localUser, inviter);
		} else {
			const created = await Room.create(localUser._id, {
				type: 'p',
				name: mirroredRoomName(event.roomJid),
				members: [localUser.username as string],
				extraData: {
					fname: mirroredRoomDisplayName(event.roomJid),
					xmppFederation: { version: 1, role: 'remote-muc', muc: event.roomJid, origin: domainOfJid(event.roomJid) },
				},
			});
			room = await Rooms.findOneById(created._id, { projection: { _id: 1, xmppFederation: 1 } });
		}

		if (room) {
			await this.joinRemoteMUC(localUser._id, room._id);
		}
	}

	/** Sends a local user's status change to each of their DM partners, or a later change if one was heard by then (presence R1). */
	private async broadcastLocalPresence(user: Pick<IUser, '_id' | 'username' | 'status'>, heard: number): Promise<void> {
		if (!this.server) {
			return;
		}
		const from = this.addressOf(user);
		if (!from) {
			return;
		}

		const rooms = await Rooms.findXMPPDirectMessagesByUserId(user._id, { projection: { xmppFederation: 1 } }).toArray();

		for (const room of rooms) {
			const to = room.xmppFederation?.role === 'dm' ? room.xmppFederation.with : undefined;
			if (to) {
				const { availability, show } = mapStatusToPresence(this.statuses.since(user._id, heard, user.status));
				await this.server.sendPresence({ from, to, availability, show }).catch(() => undefined);
			}
		}
	}

	private async onIncomingPresence(event: IncomingPresence): Promise<void> {
		if (!this.presenceEnabled) {
			return;
		}
		const remoteJid = remoteUsernameOf(event.from);
		const user =
			remoteJid &&
			(await Users.findOneByUsername(remoteJid, {
				projection: { _id: 1, username: 1, statusText: 1, roles: 1, name: 1, xmppFederation: 1 },
			}));
		if (!user || !isUserXMPPFederated(user)) {
			return;
		}

		const status = mapPresenceToStatus(event);
		await Users.updateStatusAndStatusDefaultById(user._id, status);

		void api.broadcast('presence.status', {
			user: { ...user, status },
			previousStatus: undefined,
		});
	}

	/** Sends every local user's current presence to each partner of their XMPP DMs; with `availableOnly`, only that of users shown as available (presence R1). */
	private async resendLocalPresence(server: XMPPServer, { availableOnly }: { availableOnly: boolean }): Promise<void> {
		const mark = this.statuses.mark();
		const rooms = await Rooms.findByXMPPRole('dm', { projection: { uids: 1, xmppFederation: 1 } }).toArray();
		const members = await Users.findByIds([...new Set(rooms.flatMap(({ uids }) => uids ?? []))], {
			projection: { _id: 1, username: 1, status: 1, xmppFederation: 1 },
		}).toArray();

		const senders = new Map<string, Omit<SendPresenceParams, 'to'>>();
		for (const member of members) {
			const presence = mapStatusToPresence(this.statuses.since(member._id, mark, member.status));
			if (isUserXMPPFederated(member) || (availableOnly && presence.availability !== 'available')) {
				continue;
			}
			const from = this.addressOf(member);
			if (from) {
				senders.set(member._id, { from, ...presence });
			}
		}
		// presence R5: turning presence off or restarting the listener during the reads ends this resend
		if (this.server !== server || !this.presenceEnabled) {
			return;
		}

		const sending: Promise<void>[] = [];
		for (const { uids, xmppFederation } of rooms) {
			const to = xmppFederation?.role === 'dm' ? xmppFederation.with : undefined;
			for (const sender of (uids ?? []).map((uid) => senders.get(uid))) {
				if (to && sender) {
					sending.push(server.sendPresence({ ...sender, to }).catch(() => undefined));
				}
			}
		}
		await Promise.all(sending);
	}

	/** Lets every DM partner see a change of the presence or chat-states setting in the presence they hold (presence R9, chat-states R13). */
	private resendPresenceAfterChange(previous: PresenceSettings | undefined, config: PresenceSettings): void {
		if (!config.presenceEnabled) {
			// Turning presence back on sends everything again
			this.presenceResend = undefined;
			return;
		}
		const presenceTurnedOn = previous !== undefined && !previous.presenceEnabled;
		if (presenceTurnedOn || (previous !== undefined && previous.chatStatesEnabled !== config.chatStatesEnabled)) {
			// A resend of every user still owed stays one
			this.presenceResend = { availableOnly: !presenceTurnedOn && (this.presenceResend?.availableOnly ?? true) };
		}

		const { server } = this;
		const resend = this.presenceResend;
		if (!server || !resend || resend.runningOn === server) {
			return;
		}
		resend.runningOn = server;
		// Detached: each send waits for its peer's connection, which must not hold up the next reconfiguration
		this.resendLocalPresence(server, resend).then(
			() => {
				if (this.presenceResend === resend && this.server === server) {
					this.presenceResend = undefined;
				}
			},
			(err) => {
				// The resend stays owed, and the next reconfiguration tries it again
				if (this.presenceResend === resend && resend.runningOn === server) {
					resend.runningOn = undefined;
				}
				this.logger.error({ msg: "Failed to send local users' presence after a change of the settings", err });
			},
		);
	}

	/** Accepts a presence subscription only from a remote user who shares a DM with the addressee, and shows them the addressee's presence at once (presence R3, R7). */
	private async onSubscriptionRequest(event: { from: string; to: string }): Promise<void> {
		const { server } = this;
		if (!server || !this.presenceEnabled) {
			return;
		}
		const remoteJid = remoteUsernameOf(event.from);

		const mark = this.statuses.mark();
		const localUser = await this.findLocalUser(event.to);
		const remoteUser = localUser && remoteJid && (await Users.findOneByUsername(remoteJid, { projection: { _id: 1 } }));
		const sharesDm =
			localUser &&
			remoteUser &&
			(await Rooms.findOneXMPPDirectMessageByUserIdAndRemoteJid(localUser._id, remoteJid, { projection: { _id: 1 } }));

		// presence R5: turning presence off or restarting the listener during the reads leaves the request unanswered
		// presence R3: a request to a username that does not exist is ignored (RFC 6121 §8.5.1)
		if (this.server !== server || !this.presenceEnabled || !localUser) {
			return;
		}
		if (sharesDm) {
			await server.sendSubscription({ from: event.to, to: event.from, type: 'subscribed' });
			// presence R5: turning presence off or restarting the listener while `subscribed` waits for its route ends the answer there
			if (this.server !== server || !this.presenceEnabled) {
				return;
			}
			await server.sendPresence({
				from: toBareJid(event.to),
				to: event.from,
				...mapStatusToPresence(this.statuses.since(localUser._id, mark, localUser.status)),
			});
			await server.sendSubscription({ from: event.to, to: event.from, type: 'subscribe' });
		} else {
			await server.sendSubscription({ from: event.to, to: event.from, type: 'unsubscribed' });
		}
	}

	/** Shows the addressee's DM partner their current presence, and tells anyone else they are not subscribed (presence R8). */
	private async onPresenceProbe({ from, to, id }: XMPPServerEventMap['presence.probe']): Promise<void> {
		const { server } = this;
		const userJid = toBareJid(to);
		// A probe to the server's own domain names no user
		if (!server || !this.presenceEnabled || !userJid.includes('@')) {
			return;
		}
		const prober = remoteUsernameOf(from);

		const mark = this.statuses.mark();
		const user = await this.findLocalUser(to);
		const dm = user && prober && (await Rooms.findOneXMPPDirectMessageByUserIdAndRemoteJid(user._id, prober, { projection: { _id: 1 } }));
		// presence R5: turning presence off or restarting the listener during the reads leaves the probe unanswered
		if (this.server !== server || !this.presenceEnabled) {
			return;
		}
		if (!user || !dm) {
			await server.sendSubscription({ from: userJid, to: from, type: 'unsubscribed', id });
			return;
		}

		// presence R8: no full JID of a local user is available to their partners
		const presence =
			to === userJid ? mapStatusToPresence(this.statuses.since(user._id, mark, user.status)) : { availability: 'unavailable' as const };
		// RFC 6121 §4.3.2.1: an available answer keeps the id of the presence it repeats, which has none; unavailable mirrors the probe's
		await server.sendPresence({ from: userJid, to: from, ...presence, id: presence.availability === 'unavailable' ? id : undefined });
	}

	/** Changes exactly when a setting that only a new listener applies changes. */
	private fingerprintOf(config: XMPPServerConfiguration): string {
		return [config.domain, config.port, config.mucSubdomain, config.tlsCert, config.tlsKey, config.domainAllowList.join(',')].join('\0');
	}
}
