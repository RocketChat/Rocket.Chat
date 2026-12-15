import { Abac, api, Authorization, License, Message, Room, ServiceClass, Settings } from '@rocket.chat/core-services';
import type {
	IXMPPServerService,
	XmppFormInput,
	XmppFormOutcome,
	XmppFormSubmission,
	XmppRemoteRoomJoin,
	XmppRemoteRoomList,
	XmppUserSearchForm,
	XmppUserSearchResults,
} from '@rocket.chat/core-services';
import {
	isABACManagedRoom,
	isBannedSubscription,
	isEditedMessage,
	isRoomWithJoinCode,
	isRoomXMPPFederated,
	isRoomXMPPHostedMuc,
	isRoomXMPPRemoteMuc,
	isUserXMPPFederated,
	UserStatus,
} from '@rocket.chat/core-typings';
import type {
	IAbacAttributeDefinition,
	IMessage,
	IRoom,
	IRoomXMPPHostedMuc,
	ISecurityLabel,
	ISubscription,
	IUser,
	IXmppForm,
	MessageReader,
	XmppMessageDecision,
	XmppRoomJoinRefusal,
} from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { AbacSecurityPolicies, isReadableBy, Messages, Rooms, Subscriptions, Users, XmppPeerClearances } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import { parse as parseXml } from 'ltx';
import type Element from 'ltx/lib/Element';

import { XMPPServer } from '../XMPPServer';
import {
	XMPP_SERVER_DEFAULTS,
	type LabelCatalog,
	type ArchivePage,
	type MucArchivedMessage,
	type MucDelegates,
	type MucJoinDecision,
	type MucMessageDecision,
	type ServerContactInfo,
	type UserCard,
	type XMPPServerConfig,
} from '../config';
import { InvalidJidError } from '../errors';
import type { IncomingChatMessage, IncomingPresence, XMPPServerEventMap } from '../events';
import type { XMPPServerConfiguration } from './configuration';
import { unescapeLocalpart } from '../jid/escaping';
import { normalizeDomain, normalizeUserBareJid } from '../jid/normalize';
import type { Logger as CoreLogger } from '../logger';
import { isXMPPSettingKey, readXMPPServerConfiguration } from './configuration';
import { fmnProfileDeviations } from './helpers/fmnProfile';
import type { FmnProfileDeviation } from './helpers/fmnProfile';
import { domainOfJid, localJidOf, localUsernameOf, remoteUsernameOf, toBareJid } from './helpers/jid';
import { deriveInboundEventId, deriveInboundMessageId } from './helpers/messageId';
import type { InboundEventKey, InboundMessageKey } from './helpers/messageId';
import { mapPresenceToStatus, mapStatusToPresence } from './helpers/presence';
import { mirroredRoomDisplayName, mirroredRoomName } from './helpers/remoteRoom';
import type { MucAdminOutcome, MucAffiliationList, MucListAffiliation } from '../muc/admin';
import type { MucOwnerOutcome, MucRoomConfigAnswer } from '../muc/owner';
import type { MucRegistration, MucRegistrationOutcome } from '../muc/register';
import type { XmppDnsResolver } from '../s2s/dnsResolver';
import { parseReplaceId } from '../xml/correction';
import { RETRACTION_FALLBACK_BODY, parseRetractId } from '../xml/retraction';
import { parseSecurityLabel } from '../xml/securityLabel';
import { membershipRequestMessage } from './helpers/membershipRequest';
import { affiliationOf, hostedRoomSettings, memberStanding, roomSettingsChange } from './helpers/roomStanding';
import type { HostedRoomVoice } from './helpers/roomStanding';
import { createOrUpdateRoomOccupant, createOrUpdateXMPPUser } from './helpers/xmppUser';
import { PubSubForms } from './pubsubForms';
import { REMOTE_JOIN_TIMEOUT_MS, RemoteDirectory } from './remoteDirectory';
import type { RemoteRoomMirror } from './remoteDirectory';
import { PeerRejectionNotifier, recordSecurityEvent } from './securityEvents';
import { mayChangeAffiliation, mayListAffiliation } from '../muc/admin';
import { awaitRemoteJoin } from '../muc/remoteJoin';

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
/** What an owner's configuration form shows of a hosted room (fmn-spiral-6 managed-rooms R11) */
const ROOM_CONFIG_PROJECTION = {
	_id: 1,
	t: 1,
	name: 1,
	fname: 1,
	description: 1,
	ro: 1,
	joinCodeRequired: 1,
	xmppFederation: 1,
} as const;

const HOSTED_ROOM_PROJECTION = {
	_id: 1,
	t: 1,
	u: 1,
	topic: 1,
	xmppFederation: 1,
	ro: 1,
	muted: 1,
	unmuted: 1,
	joinCodeRequired: 1,
	description: 1,
} as const;

const coreRoomIdOf = (mucJid: string): string => mucJid.split('@')[0];

/** A message from the wire, in whichever kind of room it arrived. */
type InboundMessage = InboundEventKey & {
	author: IUser;
	body: string;
	replaceId?: string;
	/** The id the sender or the room gave the message this one retracts (XEP-0424) */
	retractId?: string;
	/** The label the message was accepted with (security-labels R7) */
	securityLabel?: ISecurityLabel;
};

/** The one remote server a local message in the room goes to: the other end of a direct message, or the server hosting the room */
const destinationOf = (federation: NonNullable<IRoom['xmppFederation']>): string | undefined => {
	if (federation.role === 'dm') {
		return federation.with && domainOfJid(federation.with);
	}
	return federation.role === 'remote-muc' && federation.muc ? domainOfJid(federation.muc) : undefined;
};

/** Whether an error is Rocket.Chat refusing an action, as opposed to failing at it, including one that crossed the service broker */
const isRocketChatRefusal = (err: unknown): boolean => {
	const { error, errorType, isClientSafe, message } = (err ?? {}) as Record<string, unknown>;
	return (
		isClientSafe === true ||
		errorType === 'Meteor.Error' ||
		(typeof error === 'string' && error.startsWith('error-')) ||
		(typeof message === 'string' && /\[error-[\w-]+\]$/.test(message))
	);
};

/** Every XEP-0258 label a stanza carries, unread */
const parseSecurityLabels = (stanza: Element): Element[] => parseSecurityLabel(stanza)?.all ?? [];

/** The settings that, with an active policy, turn security labels on (security-labels R4) */
const SECURITY_LABEL_SETTING_KEYS = ['ABAC_Enabled', 'ABAC_Security_Labels_Enabled', 'ABAC_Security_Labels_Required'];

const INBOUND_EVENTS = [
	'connection.established',
	'connection.lost',
	'connection.failed',
	'error',
	'message.received',
	'message.error',
	'presence.received',
	'presence.subscriptionRequest',
	'presence.subscribed',
	'presence.unsubscribed',
	'presence.probe',
	'muc.occupantJoined',
	'muc.occupantLeft',
	'muc.messageReceived',
	'muc.subjectChanged',
	'muc.inviteReceived',
	'muc.remoteJoined',
	'muc.remoteJoinFailed',
	'muc.remoteOccupantJoined',
	'muc.remoteOccupantLeft',
	'muc.remoteMessage',
	'muc.remoteOwnMessageArchived',
	'muc.remoteSessionLost',
] as const satisfies readonly (keyof XMPPServerEventMap)[];

/** Called when an inbound event starts being handled; the returned callback is called once it settles. */
export type InboundHandlerObserver = (event: keyof XMPPServerEventMap) => (outcome: 'ok' | 'error') => void;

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

	private readonly peerRejectionNotifier = new PeerRejectionNotifier(this.logger);

	private readonly forwardToRocketChat: boolean;

	private readonly observeHandler: InboundHandlerObserver | undefined;

	private readonly resolver: XmppDnsResolver | undefined;

	private readonly inboundEventCounts = new Map<string, number>(INBOUND_EVENTS.map((type) => [type, 0]));

	private readonly eventIdsBeingSaved = new Set<string>();

	private readonly retractionsBeingApplied = new Set<string>();

	/** Each remote user's available resources and what each last said, most recent last (fmn-spiral-6 presence R3) */
	private readonly remoteResources = new Map<string, Map<string, UserStatus>>();

	private readonly latestInviteByRoomJid = new Map<string, Promise<void>>();

	/** The hosted rooms registered with the core, by Rocket.Chat room id, with what decides who may speak in each (fmn-spiral-6 managed-rooms R6) */
	private readonly hostedRooms = new Map<string, { roomId: string; voice: HostedRoomVoice }>();

	private server: XMPPServer | undefined;

	private fingerprint: string | undefined;

	private presenceEnabled = false;

	private messageIdSecret = '';

	/** Published without a restart, since no link depends on it (fmn-spiral-6 server-info R4) */
	private serverInfo: ServerContactInfo = {};

	private reconfiguring: Promise<void> = Promise.resolve();

	/** Whether labels are on; while they are off no label is carried either way (security-labels R4) */
	private securityLabelsOn = false;

	/** Whether a message must carry a label; read only to report on the FMN profile (fmn-spiral-6 profile R3) */
	private securityLabelsRequired = false;

	/** The configuration last read, which the FMN profile report reads too */
	private configuration: XMPPServerConfiguration | undefined;

	/** The FMN profile report last logged, so an unchanged one is not logged again (R4) */
	private lastFmnProfileReport: string | undefined;

	/** Finding and joining rooms and people on other servers, and answering their search of ours (fmn-spiral-6 remote-rooms) */
	private readonly remoteDirectory = new RemoteDirectory({
		server: () => this.server,
		allowList: () => this.configuration?.domainAllowList ?? [],
		securityLabelsOn: () => this.securityLabelsOn,
		clearanceOf: (domain) => this.getPeerClearance(domain),
		addressOf: (user) => this.addressOf(user),
		mirrorRemoteRoom: (roomJid, user) => this.mirrorRemoteRoom(roomJid, user),
		undoMirror: (mirror, user) => this.undoMirror(mirror, user),
		announceJoin: (mirror, user) => this.announceRemoteJoin(mirror, user),
		joinRemoteMUC: (userId, rid, password) => this.joinRemoteMUC(userId, rid, password),
		keepRoomPassword: (rid, password) => this.keepRemoteRoomPassword(rid, password),
		leaveRemoteMUC: (userId, rid) => this.leaveRemoteMUC(userId, rid),
		logger: this.logger,
	});

	/** The forms this server publishes over pub-sub, and the completed forms they collect (fmn-spiral-6 pubsub-forms) */
	private readonly pubsubForms = new PubSubForms({
		server: () => this.server,
		domain: () => (this.configuration?.domain ? normalizeDomain(this.configuration.domain) : undefined),
		allowList: () => this.configuration?.domainAllowList ?? [],
		securityLabelsOn: () => this.securityLabelsOn,
		hasClearance: async (domain) => (await this.clearedDomains()).has(domain),
		clearanceOf: (domain) => this.getPeerClearance(domain),
		admittedByClearance: (room, jid) => this.admittedByClearance(room, jid),
		decideLabel: (rid, peerDomain, securityLabels) => this.authorizeLabelledMessage(rid, peerDomain, securityLabels),
		remoteUser: (jid) => createOrUpdateXMPPUser({ jid, clearanceOf: this.clearanceOf }),
		logger: this.logger,
	});

	constructor({ forwardToRocketChat = true, observeHandler, resolver }: XMPPServerServiceOptions = {}) {
		super();
		this.forwardToRocketChat = forwardToRocketChat;
		this.observeHandler = observeHandler;
		this.resolver = resolver;

		this.onEvent('presence.status', async ({ user }): Promise<void> => {
			if (!this.server || !this.presenceEnabled || !user.username || isUserXMPPFederated(user)) {
				return;
			}
			await this.broadcastLocalPresence(user);
		});

		this.onEvent('watch.settings', async ({ setting }): Promise<void> => {
			if (isXMPPSettingKey(setting._id)) {
				await this.reconfigure();
			}
			if (SECURITY_LABEL_SETTING_KEYS.includes(setting._id)) {
				await this.loadSecurityLabelsOn();
				this.reportFmnProfile();
			}
		});

		this.onEvent('watch.rooms', async ({ clientAction, room }): Promise<void> => {
			if (clientAction === 'updated') {
				await this.onRoomUpdated(room);
			}
			if (clientAction === 'removed') {
				this.onRoomDeleted(room._id);
			}
		});

		this.onEvent('watch.subscriptions', async (data): Promise<void> => {
			if (data.clientAction !== 'removed') {
				await this.onSubscriptionChanged(data.subscription);
			}
		});

		this.onEvent('abac.xmppPeerClearancesChanged', async (): Promise<void> => {
			this.reportFmnProfile();
		});

		this.onEvent('abac.securityPolicyChanged', async (): Promise<void> => {
			await this.loadSecurityLabelsOn();
			this.reportFmnProfile();
		});

		this.onEvent('license.module', async ({ module }): Promise<void> => {
			if (module === 'federation') {
				await this.reconfigure();
			}
		});
	}

	override async started(): Promise<void> {
		await this.loadSecurityLabelsOn();
		await this.reconfigure();
	}

	/**
	 * What a remote domain is cleared for, as attributes of the active policy, as the database holds it now; nothing for a
	 * domain cleared for nothing or when it cannot be read (security-labels R5, R6, R20).
	 */
	async getPeerClearance(domain: string): Promise<IAbacAttributeDefinition[] | undefined> {
		try {
			return (await XmppPeerClearances.findOneByDomain(domain))?.abacAttributes;
		} catch (err) {
			this.logger.error({ msg: 'Failed to read an XMPP peer clearance; the peer is cleared for nothing', domain, err });
			return undefined;
		}
	}

	private readonly clearanceOf = (domain: string): Promise<IAbacAttributeDefinition[] | undefined> => this.getPeerClearance(domain);

	/** The remote domains with a recorded clearance; none when they cannot be read (security-labels R20). */
	private async clearedDomains(): Promise<Set<string>> {
		try {
			return new Set((await XmppPeerClearances.findAll()).map(({ _id }) => _id));
		} catch (err) {
			this.logger.error({ msg: 'Failed to read the XMPP peer clearances', err });
			return new Set();
		}
	}

	/** Labels are on with ABAC, the label setting and an active policy; when that cannot be read they are off (security-labels R4). */
	private async loadSecurityLabelsOn(): Promise<void> {
		try {
			const [abacEnabled, labelsEnabled, labelsRequired] = await Promise.all(
				SECURITY_LABEL_SETTING_KEYS.map((key) => Settings.get<boolean>(key)),
			);
			this.securityLabelsRequired = labelsRequired === true;
			this.securityLabelsOn =
				abacEnabled === true && labelsEnabled === true && !!(await AbacSecurityPolicies.findActive({ projection: { _id: 1 } }));
		} catch (err) {
			this.securityLabelsOn = false;
			this.logger.error({ msg: 'Failed to read whether security labels are on; they are off', err });
		}
	}

	/**
	 * Decides a message a remote server sent into a room before anything is done with it (security-labels R7, R8):
	 * the label it accepted the message with, or a refusal.
	 */
	private async authorizeLabelledMessage(
		rid: string,
		peerDomain: string,
		securityLabels: Element[],
		correction?: { authorKey: string; replaceId?: string; retractId?: string },
	): Promise<XmppMessageDecision> {
		if (!this.securityLabelsOn) {
			return { accept: true };
		}
		// An unlabelled retraction adds nothing to read; it only removes the author's own message (fmn-spiral-6 message-retraction R3)
		if (correction?.retractId && securityLabels.length === 0) {
			return { accept: true };
		}
		const replaces =
			correction?.replaceId && this.deriveMessageId({ rid, authorKey: correction.authorKey, senderId: correction.replaceId });
		return Abac.authorizeXmppMessage({
			labels: securityLabels.map((label) => label.toString()),
			peerDomain,
			peerAttributes: await this.getPeerClearance(peerDomain),
			rid,
			...(replaces && { replaces }),
		});
	}

	override async stopped(): Promise<void> {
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
			try {
				const config = await readXMPPServerConfiguration((key) => Settings.get(key), await License.hasModule('federation'));
				this.configuration = config;
				await this.applyConfiguration(config);
				this.reportFmnProfile();
			} catch (err) {
				this.logger.error({ msg: 'Failed to configure native XMPP server', err });
			}
		});
		return this.reconfiguring;
	}

	/** Whether the FMN Spiral 6 profile is on, and every setting that keeps the workspace from it (fmn-spiral-6 profile R3, R5) */
	async fmnProfileStatus(): Promise<{ on: boolean; deviations: FmnProfileDeviation[] }> {
		const config = this.configuration;
		if (!config?.enabled || !config.fmnProfile) {
			return { on: false, deviations: [] };
		}
		return {
			on: true,
			deviations: fmnProfileDeviations({
				config,
				labelsOn: this.securityLabelsOn,
				labelsRequired: this.securityLabelsRequired,
				clearedDomains: await this.clearedDomains(),
			}),
		};
	}

	/** Joins a local user into a room on another server by its address (fmn-spiral-6 remote-rooms R1 to R3) */
	async joinRemoteRoomByAddress(userId: string, roomJid: string, password?: string): Promise<XmppRemoteRoomJoin> {
		return this.remoteDirectory.joinRoom(userId, roomJid, password);
	}

	/** Lists the rooms of another server's conference service (fmn-spiral-6 remote-rooms R4, R5) */
	async browseRemoteRooms(userId: string, address: string, after?: string): Promise<XmppRemoteRoomList> {
		return this.remoteDirectory.browseRooms(userId, address, after);
	}

	/** The user search form of another server (fmn-spiral-6 remote-rooms R6) */
	async remoteUserSearchForm(address: string): Promise<XmppUserSearchForm> {
		return this.remoteDirectory.userSearchForm(address);
	}

	/** Searches another server's users (fmn-spiral-6 remote-rooms R6) */
	async searchRemoteUsers(address: string, fields: Record<string, string>): Promise<XmppUserSearchResults> {
		return this.remoteDirectory.searchUsers(address, fields);
	}

	/** Publishes a form, or edits one under a new template version (fmn-spiral-6 pubsub-forms R11) */
	async saveXmppForm(actor: IXmppForm['updatedBy'], input: XmppFormInput, formId?: string): Promise<XmppFormOutcome> {
		return this.pubsubForms.save(actor, input, formId);
	}

	/** Publishes the SITREP-style test form into a room (fmn-spiral-6 pubsub-forms R12) */
	async importXmppTestForm(actor: IXmppForm['updatedBy'], rid: string): Promise<XmppFormOutcome> {
		return this.pubsubForms.importTestForm(actor, rid);
	}

	/** Retracts a form and tells its subscribers (fmn-spiral-6 pubsub-forms R11) */
	async retractXmppForm(formId: string): Promise<boolean> {
		return this.pubsubForms.retract(formId);
	}

	/** Fills in a form from its room (fmn-spiral-6 pubsub-forms R9) */
	async submitXmppForm(
		userId: string,
		formId: string,
		values: Record<string, string[]>,
		securityLabel?: ISecurityLabel,
	): Promise<XmppFormSubmission> {
		return this.pubsubForms.submitFromRoom(userId, formId, values, securityLabel);
	}

	/** Logs where the workspace falls short of the FMN profile while it is on, once per change (R4) */
	private reportFmnProfile(): void {
		void this.fmnProfileStatus().then(({ on, deviations }) => {
			const report = on ? JSON.stringify(deviations) : undefined;
			if (report === this.lastFmnProfileReport) {
				return;
			}
			this.lastFmnProfileReport = report;
			if (!on) {
				return;
			}
			if (deviations.length) {
				this.logger.warn({ msg: 'The workspace falls short of the FMN Spiral 6 profile', deviations });
			} else {
				this.logger.info('The workspace meets the FMN Spiral 6 profile');
			}
		});
	}

	private async applyConfiguration(config: XMPPServerConfiguration): Promise<void> {
		if (!config.enabled || !config.domain) {
			await this.stopServer();
			return;
		}

		this.messageIdSecret = config.messageIdSecret;
		this.serverInfo = { location: config.location, registrationUrl: config.registrationUrl, informationUrl: config.informationUrl };

		const fingerprint = this.fingerprintOf(config);

		if (this.server?.isRunning && this.fingerprint === fingerprint) {
			this.presenceEnabled = config.presenceEnabled;
			this.logger.debug('XMPP server configuration updated (no restart required)');
			return;
		}

		await this.stopServer();

		try {
			const server = new XMPPServer(this.toCoreConfig(config), { resolver: this.resolver });
			this.observeInboundEvents(server);
			this.recordSecurityEvents(server);
			if (this.forwardToRocketChat) {
				this.attachHandlers(server, config);
			} else {
				this.logger.warn('XMPP server running in decode-only mode: inbound traffic will not reach Rocket.Chat');
			}
			await server.start();
			this.server = server;
			this.fingerprint = fingerprint;
			this.presenceEnabled = config.presenceEnabled;
			this.logger.info(`XMPP server started for domain ${config.domain} on port ${config.port}`);
		} catch (error) {
			this.logger.error({ msg: 'Failed to start XMPP server', err: error });
			throw error;
		}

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
		try {
			await server.stop();
			this.logger.info('XMPP server stopped');
		} catch (error) {
			this.logger.error({ msg: 'Error stopping XMPP server', err: error });
		}
	}

	async sendMessage(message: IMessage, room: IRoom, user: IUser): Promise<void> {
		// XEP-0308 corrections carry an id of their own and always point back at the original message
		const stanza = isEditedMessage(message) ? { id: Random.id(), replaceId: message._id } : { id: message._id };
		await this.relayToXmpp(message, room, user, { ...stanza, body: message.msg });
	}

	/** Asks the other side to remove a message its author deleted (fmn-spiral-6 message-retraction R2) */
	async retractMessage(message: IMessage, room: IRoom, user: IUser): Promise<void> {
		// In a remote room a retraction names the archive id the room gave the message (XEP-0424 §4)
		const retractId = (room.xmppFederation?.role === 'remote-muc' && message.xmppRoomStanzaId) || message._id;
		await this.relayToXmpp(message, room, user, { id: Random.id(), retractId, body: RETRACTION_FALLBACK_BODY });
	}

	private async relayToXmpp(
		message: IMessage,
		room: IRoom,
		user: IUser,
		stanza: { id: string; body: string; replaceId?: string; retractId?: string },
	): Promise<void> {
		if (!this.server || !isRoomXMPPFederated(room) || !user.username) {
			return;
		}
		const localJid = this.addressOf(user);
		if (!localJid) {
			return;
		}

		const federation = room.xmppFederation;
		const outbound = await this.outboundLabel(message, destinationOf(federation));
		if (!outbound.send) {
			this.logger.warn({ msg: 'Labelled message withheld from XMPP', rid: room._id, mid: message._id });
			return;
		}
		const labelled = { ...stanza, ...(outbound.securityLabel && { securityLabel: outbound.securityLabel }) };

		switch (federation.role) {
			case 'dm':
				if (federation.with) {
					await this.server.sendChatMessage({
						from: localJid,
						to: federation.with,
						...labelled,
					});
				}
				break;
			case 'host-muc':
				if (federation.muc) {
					await this.server.mucBroadcastMessage({
						roomId: coreRoomIdOf(federation.muc),
						fromNick: user.username,
						...labelled,
					});
				}
				break;
			case 'remote-muc':
				if (federation.muc) {
					// The author may have no session in the room yet
					await this.joinRemoteMUC(user._id, room._id);
					await this.server.mucSendToRemoteRoom({
						localJid,
						roomJid: federation.muc,
						...labelled,
					});
				}
				break;
		}
	}

	/**
	 * The label a local message leaves with (security-labels R1), and whether it may leave at all: a labelled message is
	 * withheld when its label cannot be written, or when `destinationDomain`, the one server it goes to, is not cleared
	 * for it (R10, R20). A room hosted here filters each server itself (R13). While labels are off nothing is labelled (R4).
	 */
	private async outboundLabel(
		message: Pick<IMessage, 'securityLabel'>,
		destinationDomain: string | undefined,
	): Promise<{ send: false } | { send: true; securityLabel?: Element }> {
		if (!message.securityLabel || !this.securityLabelsOn) {
			return { send: true };
		}
		try {
			const encoded = await Abac.encodeXmppLabel(message.securityLabel);
			if (!encoded) {
				return { send: false };
			}
			if (destinationDomain) {
				const permitted = await Abac.permittedXmppPeers({
					label: encoded,
					peers: [{ domain: destinationDomain, abacAttributes: await this.getPeerClearance(destinationDomain) }],
				});
				if (!permitted.includes(destinationDomain)) {
					return { send: false };
				}
			}
			return { send: true, securityLabel: parseXml(encoded) };
		} catch (err) {
			this.logger.error({ msg: 'Failed to label an outbound XMPP message', err });
			return { send: false };
		}
	}

	async registerHostedRoom(room: IRoom): Promise<void> {
		await this.syncHostedRoomWithCore(room);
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

		await this.syncHostedRoomWithCore(room);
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

		await this.syncHostedRoomWithCore(room);
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(rid, userId, { projection: { roles: 1 } });
		this.server.mucAddLocalOccupant({
			roomId: coreRoomIdOf(room.xmppFederation.muc),
			localJid,
			nick: user.username,
			...memberStanding(room, user.username, subscription?.roles),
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
		} else {
			this.server.mucRemoveLocalOccupant({ roomId, nick: user.username });
		}
		await this.deleteIfEmptyTemporary(room._id);
	}

	/** Deletes a temporary room once its last member left, as the system, and audits it (fmn-spiral-6 managed-rooms R15) */
	private async deleteIfEmptyTemporary(rid: string): Promise<void> {
		if (!this.configuration?.fmnProfile) {
			return;
		}
		const room = await Rooms.findOneById(rid, { projection: { _id: 1, name: 1, xmppFederation: 1 } });
		if (!room || !isRoomXMPPHostedMuc(room) || !room.xmppFederation.temporary) {
			return;
		}
		if (await Room.deleteEmptyRoom(room._id)) {
			await recordSecurityEvent(this.logger, 'xmpp.room.temporary.deleted', { room: { _id: room._id, name: room.name } });
		}
	}

	/** Keeps what the MUC service advertises for a hosted room in step with its Rocket.Chat settings. */
	private async onRoomUpdated(room: Pick<IRoom, '_id'> & Partial<IRoom>): Promise<void> {
		if (!this.server || !isRoomXMPPHostedMuc(room)) {
			return;
		}
		// The payload may be partial; a missing `t` must not read as a private group
		const current = await Rooms.findOneById(room._id, { projection: HOSTED_ROOM_PROJECTION });
		if (current && isRoomXMPPHostedMuc(current) && (await this.syncHostedRoomWithCore(current))) {
			await this.refreshStandings(current);
		}
	}

	/** Closes a deleted hosted room for its occupants, with the reason its owner gave, if any (fmn-spiral-6 managed-rooms R11) */
	private onRoomDeleted(rid: string, reason?: string): void {
		const hosted = this.hostedRooms.get(rid);
		if (this.server && hosted) {
			this.hostedRooms.delete(rid);
			this.server.mucDestroyRoom(hosted.roomId, reason);
		}
	}

	/** Gives the core a member's standing when their roles in a hosted room change (fmn-spiral-6 managed-rooms R7) */
	private async onSubscriptionChanged(subscription: Pick<ISubscription, 'rid' | 'u' | 'roles'>): Promise<void> {
		const hosted = this.hostedRooms.get(subscription.rid);
		if (!this.server || !hosted) {
			return;
		}
		const user = await Users.findOneById(subscription.u._id, { projection: { username: 1, xmppFederation: 1 } });
		const bareJid = user && this.occupantJidOf(user);
		if (user?.username && bareJid) {
			this.server.mucUpdateStanding({ roomId: hosted.roomId, bareJid, ...memberStanding(hosted.voice, user.username, subscription.roles) });
		}
	}

	/** Gives the core every member's standing, after a change to who may speak in the room (R7) */
	private async refreshStandings(room: Pick<IRoom, '_id'> & HostedRoomVoice & Pick<IRoomXMPPHostedMuc, 'xmppFederation'>): Promise<void> {
		const subscriptions = await Subscriptions.findByRoomId(room._id, { projection: { 'u._id': 1, 'roles': 1 } }).toArray();
		const rolesOf = new Map(subscriptions.map(({ u, roles }) => [u._id, roles]));
		const members = await Users.findByIds([...rolesOf.keys()], { projection: { username: 1, xmppFederation: 1 } }).toArray();
		for (const member of members) {
			const bareJid = this.occupantJidOf(member);
			if (member.username && bareJid) {
				this.server?.mucUpdateStanding({
					roomId: coreRoomIdOf(room.xmppFederation.muc),
					bareJid,
					...memberStanding(room, member.username, rolesOf.get(member._id)),
				});
			}
		}
	}

	/** The bare JID a member occupies a hosted room with: an XMPP user's own, a Rocket.Chat user's address on this server */
	private occupantJidOf(user: Pick<IUser, '_id' | 'username' | 'xmppFederation'>): string | undefined {
		return isUserXMPPFederated(user) ? user.username : this.addressOf(user);
	}

	/**
	 * Registers a hosted room with the core, with its type (fmn-spiral-6 managed-rooms R1) and its subject labelled with the highest
	 * classification the room accepts (security-labels R15). Tells whether who may speak in it changed since it was last registered.
	 */
	private async syncHostedRoomWithCore(
		room: Pick<IRoom, '_id' | 't' | 'topic' | 'xmppFederation' | 'ro' | 'muted' | 'unmuted' | 'joinCodeRequired' | 'description'>,
	): Promise<boolean> {
		if (!this.server || !isRoomXMPPHostedMuc(room)) {
			return false;
		}
		const roomId = coreRoomIdOf(room.xmppFederation.muc);
		const subjectLabel = await this.subjectLabelOf(room._id);
		this.server?.mucCreateRoom({
			roomId,
			public: room.t === 'c',
			subject: room.topic ?? '',
			settings: hostedRoomSettings(room),
			...(subjectLabel && { subjectLabel }),
		});

		const voice = { ro: room.ro, muted: room.muted, unmuted: room.unmuted };
		const previous = this.hostedRooms.get(room._id);
		this.hostedRooms.set(room._id, { roomId, voice });
		return !!previous && JSON.stringify(previous.voice) !== JSON.stringify(voice);
	}

	private async subjectLabelOf(rid: string): Promise<Element | undefined> {
		if (!this.securityLabelsOn) {
			return undefined;
		}
		try {
			const encoded = await Abac.xmppSubjectLabel(rid);
			return encoded ? parseXml(encoded) : undefined;
		} catch (err) {
			this.logger.error({ msg: 'Failed to label a hosted room subject', rid, err });
			return undefined;
		}
	}

	/** Re-registers every hosted room and its local occupants with the core. */
	private async registerHostedRooms(): Promise<void> {
		this.hostedRooms.clear();
		const rooms = await Rooms.findByXMPPRole('host-muc', { projection: HOSTED_ROOM_PROJECTION }).toArray();
		for (const room of rooms) {
			await this.syncHostedRoomWithCore(room);
			await this.registerLocalOccupants(room);
		}
		if (rooms.length) {
			this.logger.debug(`Registered ${rooms.length} hosted MUC room(s)`);
		}
	}

	/** Re-publishes the room's local members as virtual occupants after a restart. */
	private async registerLocalOccupants(
		room: Pick<IRoom, '_id' | 't' | 'u' | 'xmppFederation' | 'ro' | 'muted' | 'unmuted'>,
	): Promise<void> {
		if (!this.server || !isRoomXMPPHostedMuc(room)) {
			return;
		}
		const roomId = coreRoomIdOf(room.xmppFederation.muc);
		const subscriptions = await Subscriptions.findByRoomId(room._id, { projection: { 'u._id': 1, 'roles': 1 } }).toArray();
		const rolesOf = new Map(subscriptions.map(({ u, roles }) => [u._id, roles]));
		const members = await Users.findByIds([...rolesOf.keys()], { projection: { username: 1, xmppFederation: 1 } }).toArray();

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
				...memberStanding(room, member.username, rolesOf.get(member._id)),
			});
		}
	}

	/** Joins a member's session into a remote room, with `password` when given and otherwise the one kept for the room (fmn-spiral-6 remote-rooms R11) */
	async joinRemoteMUC(userId: string, rid: string, password?: string): Promise<void> {
		await this.sendRemoteMucJoin(userId, rid, password);
	}

	/** Sends a member's join to a remote room unless they already hold a session there; answers the JID it joined as, if it sent one */
	private async sendRemoteMucJoin(
		userId: string,
		rid: string,
		password?: string,
		options: { untilAccepted?: boolean } = {},
	): Promise<string | undefined> {
		if (!this.server) {
			return;
		}
		const [user, room] = await Promise.all([
			Users.findOneById(userId, { projection: { username: 1, federated: 1, xmppFederation: 1 } }),
			Rooms.findOneById(rid, { projection: { xmppFederation: 1, joinCodeRequired: 1, joinCode: 1 } }),
		]);
		if (!user?.username || isUserXMPPFederated(user) || !room || !isRoomXMPPRemoteMuc(room)) {
			return;
		}
		const localJid = this.addressOf(user);
		if (!localJid || this.server.hasRemoteMucSession({ localJid, roomJid: room.xmppFederation.muc })) {
			return;
		}
		const roomPassword = password || (isRoomWithJoinCode(room) ? room.joinCode : undefined);
		await this.server.mucJoinRemoteRoom({
			localJid,
			roomJid: room.xmppFederation.muc,
			nick: user.username,
			...(roomPassword && { password: roomPassword }),
			// History catches up on messages missed while offline; decode-only mode has nowhere to store them
			...(!this.forwardToRocketChat && { maxHistoryStanzas: 0 }),
			...(options.untilAccepted && { untilAccepted: true }),
		});
		return localJid;
	}

	/** Keeps the password a remote room accepted, out of what clients receive (fmn-spiral-6 remote-rooms R11) */
	private async keepRemoteRoomPassword(rid: string, password: string): Promise<void> {
		await Rooms.setJoinCodeById(rid, password);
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
				// A room whose server is down right now is joined once it is back (fmn-spiral-6 room-rejoin R7)
				await this.sendRemoteMucJoin(u._id, room._id, undefined, { untilAccepted: true }).catch((err) =>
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
			await createOrUpdateXMPPUser({ jid, clearanceOf: this.clearanceOf });
		}
	}

	/** Stores a remote user's direct message and, when that fails, tells the sender instead of dropping it silently. */
	private async handleIncomingDirectMessage(event: IncomingChatMessage): Promise<void> {
		try {
			await this.onIncomingDirectMessage(event);
		} catch (err) {
			await this.server
				?.failMessage(event.raw)
				.catch((answerErr) => this.logger.warn({ msg: 'Failed to tell an XMPP sender their message was not stored', err: answerErr }));
			throw err;
		}
	}

	/** Stores a remote user's direct message in their DM with the addressee. */
	private async onIncomingDirectMessage(event: IncomingChatMessage): Promise<void> {
		const localUser = await this.findLocalUser(event.to);
		if (!localUser) {
			this.logger.debug({ msg: 'XMPP message for unknown local user', to: event.to });
			return;
		}

		const remoteJid = normalizeUserBareJid(event.from);
		const remoteUser = await createOrUpdateXMPPUser({ jid: remoteJid, clearanceOf: this.clearanceOf });

		const { rid } = await Room.createDirectMessage({ to: remoteUser._id, from: localUser._id });

		const room = await Rooms.findOneById(rid, { projection: { xmppFederation: 1 } });
		if (room && !isRoomXMPPFederated(room)) {
			await Rooms.setXMPPFederationById(rid, { version: 1, role: 'dm', with: remoteJid, origin: domainOfJid(remoteJid) });
		}

		const decision = await this.authorizeLabelledMessage(rid, domainOfJid(remoteJid), parseSecurityLabels(event.raw), {
			authorKey: remoteJid,
			replaceId: event.replaceId,
			retractId: event.retractId,
		});
		if (!decision.accept) {
			await this.server?.refuseMessage(event.raw, decision.condition);
			return;
		}

		await this.receiveMessage({
			rid,
			author: remoteUser,
			authorKey: remoteJid,
			originDomain: domainOfJid(remoteJid),
			body: event.body,
			senderId: event.id,
			replaceId: event.replaceId,
			retractId: event.retractId,
			securityLabel: decision.label,
		});
	}

	private toCoreConfig(config: XMPPServerConfiguration): XMPPServerConfig {
		const tlsProvided = config.tlsCert.trim() !== '' && config.tlsKey.trim() !== '';
		return {
			domain: config.domain,
			port: config.port,
			mucSubdomain: config.mucSubdomain,
			// The workspace's own lasting secret keeps occupant ids stable across restarts (fmn-spiral-6 occupant-id R2)
			...(config.messageIdSecret && { occupantIdSecret: `occupant-id:${config.messageIdSecret}` }),
			...(tlsProvided
				? {
						requireTls: true,
						tls: {
							cert: config.tlsCert,
							key: config.tlsKey,
							...(config.tlsCa.trim() && { ca: config.tlsCa }),
							...(config.tlsCrl.trim() && { crl: config.tlsCrl }),
						},
					}
				: { requireTls: false }),
			...(config.fmnProfile && { tlsProfile: 'fmn-spiral-6' as const, roomAdministration: true, ocsp: config.tlsOcsp }),
			serverInfo: () => this.serverInfo,
			allowedDomains: config.domainAllowList,
			// Decode-only mode must not read the database
			...(this.forwardToRocketChat && {
				delegates: {
					authorizeMucJoin: (params) =>
						this.authorizeMucJoin(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					authorizeMucMessage: (params) =>
						this.authorizeMucMessage(
							normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`),
							params,
						),
					describeUser: (params) => this.describeUser(params),
					roomHistory: (params) =>
						this.roomHistory(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					queryRoomArchive: (params) =>
						this.queryRoomArchive(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					archiveIdOf: (params) =>
						this.archiveIdOf(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					administerRoom: (params) =>
						this.administerRoom(
							normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`),
							params,
							config.fmnProfile,
						),
					listRoomAffiliation: (params) =>
						this.listRoomAffiliation(
							normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`),
							params,
						),
					changeRoomSubject: (params) =>
						this.changeRoomSubject(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					roomConfiguration: (params) =>
						this.roomConfiguration(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					configureRoom: (params) =>
						this.configureRoom(
							normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`),
							params,
							config.fmnProfile,
						),
					destroyRoom: (params) =>
						this.destroyRoom(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					requestMembership: (params) =>
						this.requestMembership(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					cancelMembership: (params) =>
						this.cancelMembership(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					labelCatalog: (params) =>
						this.labelCatalog(normalizeDomain(`${config.mucSubdomain || XMPP_SERVER_DEFAULTS.mucSubdomain}.${config.domain}`), params),
					authorizeLabelDelivery: async ({ securityLabel, domains }) =>
						Abac.permittedXmppPeers({
							label: securityLabel.toString(),
							peers: await Promise.all(domains.map(async (domain) => ({ domain, abacAttributes: await this.getPeerClearance(domain) }))),
						}),
					searchUsers: (params) => this.remoteDirectory.searchLocalUsers(params),
					listForms: (params) => this.pubsubForms.listForms(params),
					findForm: (params) => this.pubsubForms.findForm(params),
					formItems: (params) => this.pubsubForms.formItems(params),
					publishForm: (params) => this.pubsubForms.publishForm(params),
					subscribeForm: (params) => this.pubsubForms.subscribe(params),
					unsubscribeForm: (params) => this.pubsubForms.unsubscribe(params),
					formSubscriptions: (params) => this.pubsubForms.subscriptions(params),
				},
				securityLabelsOn: () => this.securityLabelsOn,
				userSearchOn: () => this.configuration?.userSearch === true,
				formsOn: () => this.configuration?.forms === true,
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

	/** Keeps the federation's security events in the audit log, and tells administrators of refused peers (fmn-spiral-6 accounting). */
	private recordSecurityEvents(server: XMPPServer): void {
		server.on('connection.established', ({ domain, direction, authMethod, tls }) => {
			void recordSecurityEvent(this.logger, 'xmpp.link.established', { domain, direction, authMethod, tls });
		});
		server.on('connection.lost', ({ domain, direction, error }) => {
			void recordSecurityEvent(this.logger, 'xmpp.link.closed', { domain, direction, outcome: 'lost', error: error?.message });
		});
		server.on('connection.failed', ({ domain, error }) => {
			void recordSecurityEvent(this.logger, 'xmpp.link.closed', { domain, direction: 'outbound', outcome: 'failed', error: error.message });
		});
		server.on('tls.peerRejected', ({ domain, direction, reason, detail }) => {
			this.logger.error({ msg: 'XMPP peer refused: its certificate does not prove its domain', domain, direction, reason, detail });
			void recordSecurityEvent(this.logger, 'xmpp.peer.rejected', { domain, direction, reason, detail });
			void this.peerRejectionNotifier.notify(domain, reason);
		});
	}

	/**
	 * Hosted-room join policy: public channels are open to any federated domain,
	 * private groups only to remote users who already hold a subscription (i.e. were invited),
	 * and neither to a user banned from the room nor to a JID a user of this server holds as username.
	 */
	private async authorizeMucJoin(
		mucDomain: string,
		params: { roomId: string; occupantJid: string; password?: string },
		purpose: 'join' | 'archive' = 'join',
	): Promise<MucJoinDecision> {
		const mucJid = `${params.roomId}@${mucDomain}`;
		const room = await Rooms.findOneByXMPPMucJid(mucJid, {
			projection: { _id: 1, t: 1, name: 1, abacAttributes: 1, ro: 1, muted: 1, unmuted: 1, joinCodeRequired: 1, joinCode: 1 },
		});
		if (!room) {
			this.logger.warn({ msg: `MUC ${purpose} refused: no room hosts this JID`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(null, params.occupantJid, 'no-room', 'forbidden', purpose);
		}

		const occupant = remoteUsernameOf(params.occupantJid);
		const holder = occupant ? await Users.findOneByUsername(occupant, { projection: { _id: 1, xmppFederation: 1 } }) : null;
		if (holder && !isUserXMPPFederated(holder)) {
			this.logger.warn({ msg: `MUC ${purpose} refused: a user of this server holds this JID`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(room, params.occupantJid, 'local-jid', 'forbidden', purpose);
		}
		const subscription =
			holder && (await Subscriptions.findOneByRoomIdAndUserId(room._id, holder._id, { projection: { status: 1, roles: 1 } }));
		if (subscription && isBannedSubscription(subscription)) {
			this.logger.warn({ msg: `MUC ${purpose} refused: banned from this room`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(room, params.occupantJid, 'banned', 'banned', purpose);
		}
		if (room.abacAttributes?.length && !(await this.admittedByClearance(room, params.occupantJid))) {
			this.logger.warn({ msg: `MUC ${purpose} refused: their server is not cleared for this room`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(room, params.occupantJid, 'not-cleared', 'forbidden', purpose);
		}
		if (isRoomWithJoinCode(room) && !subscription && params.password !== room.joinCode) {
			this.logger.warn({ msg: `MUC ${purpose} refused: no or wrong password`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(room, params.occupantJid, 'wrong-password', 'not-authorized', purpose);
		}
		if (room.t !== 'c' && !subscription) {
			this.logger.warn({ msg: `MUC ${purpose} refused: not a member of this private room`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(room, params.occupantJid, 'members-only', 'members-only', purpose);
		}
		// A members-only room's password binds its members too (fmn-spiral-6 managed-rooms R14)
		if (purpose === 'join' && room.t === 'p' && isRoomWithJoinCode(room) && params.password !== room.joinCode) {
			this.logger.warn({ msg: `MUC ${purpose} refused: no or wrong password`, muc: mucJid, from: params.occupantJid });
			return this.refuseMucJoin(room, params.occupantJid, 'wrong-password', 'not-authorized', purpose);
		}
		// An admitted joiner becomes a member if they were not one (hosted-muc R7)
		return { allow: true, ...memberStanding(room, occupant ?? '', subscription?.roles) };
	}

	/**
	 * The latest messages of a hosted room, read as the joining remote user: what Rocket.Chat would show them, and
	 * nothing above their server's clearance (fmn-spiral-6 history R2, R4).
	 */
	private async roomHistory(
		mucDomain: string,
		{ roomId, occupantJid, limit, since }: { roomId: string; occupantJid: string; limit: number; since?: Date },
	): Promise<MucArchivedMessage[]> {
		const room = await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`, { projection: { _id: 1 } });
		if (!room) {
			return [];
		}
		const reader = await this.remoteReader(occupantJid);
		const messages = await Messages.findVisibleUserMessagesPage(
			reader,
			room._id,
			{ ...(since && { start: since }), limit, newestFirst: true },
			{ projection: { _id: 1, msg: 1, ts: 1, u: 1, securityLabel: 1 } },
		).toArray();
		return this.toArchivedMessages([...messages].reverse());
	}

	/** Gives stored messages as a hosted room's archive gives them back, each label as the XEP-0258 element it travels as. */
	private async toArchivedMessages(
		messages: Pick<IMessage, '_id' | 'msg' | 'ts' | 'u' | 'securityLabel'>[],
	): Promise<MucArchivedMessage[]> {
		const encoded = new Map<string, Promise<Element | undefined>>();
		const labelOf = (label: ISecurityLabel): Promise<Element | undefined> => {
			const key = JSON.stringify(label);
			let element = encoded.get(key);
			if (!element) {
				element = Abac.encodeXmppLabel(label).then(
					(xml) => (xml ? parseXml(xml) : undefined),
					() => undefined,
				);
				encoded.set(key, element);
			}
			return element;
		};

		const archived: MucArchivedMessage[] = [];
		for (const message of messages) {
			const securityLabel = message.securityLabel && this.securityLabelsOn ? await labelOf(message.securityLabel) : undefined;
			// A label that cannot be encoded must not leave as an unlabelled message (security-labels R11)
			if (message.securityLabel && this.securityLabelsOn && !securityLabel) {
				continue;
			}
			const authorJid = message.u.username?.includes('@') ? message.u.username : message.u.username && this.addressOf(message.u);
			archived.push({
				id: message._id,
				// A remote author's username is their JID and their name the nick they last used (ADR 0006, ADR 0015)
				nick: (message.u.username?.includes('@') && message.u.name) || message.u.username || message.u._id,
				...(authorJid && { authorJid }),
				body: message.msg,
				ts: message.ts,
				...(securityLabel && { securityLabel }),
			});
		}
		return archived;
	}

	/** Whom a remote user reads as: their mirrored clearance once labels are in use, unlabelled messages only when it cannot be read. */
	private async remoteReader(occupantJid: string): Promise<MessageReader> {
		try {
			if ((await Settings.get<boolean>('ABAC_Security_Labels_In_Use')) !== true) {
				return 'unrestricted';
			}
			const user = await createOrUpdateXMPPUser({ jid: toBareJid(occupantJid), clearanceOf: this.clearanceOf });
			return (await Abac.getReaderAccess(user._id)) || [];
		} catch (err) {
			this.logger.error({ msg: 'Failed to read what a remote user may read; serving unlabelled messages only', occupantJid, err });
			return [];
		}
	}

	/** The `_id` a remote occupant's message will be stored under, when it can be known before storing (ADR 0014, ADR 0016). */
	private async archiveIdOf(mucDomain: string, { roomId, occupantJid, id }: { roomId: string; occupantJid: string; id?: string }) {
		if (!id) {
			return undefined;
		}
		const room = await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`, { projection: { _id: 1 } });
		const archiveId = room && this.deriveMessageId({ rid: room._id, authorKey: normalizeUserBareJid(occupantJid), senderId: id });
		if (!archiveId || (await Messages.findOneById(archiveId, { projection: { _id: 1 } }))) {
			return undefined;
		}
		return archiveId;
	}

	/** The hosted room a remote user's request names, their Rocket.Chat account, and their affiliation to the room (fmn-spiral-6 managed-rooms R9) */
	private async roomRequest(
		mucDomain: string,
		roomId: string,
		requesterJid: string,
	): Promise<
		| { room: Pick<IRoom, '_id' | 't' | 'name' | 'topic' | 'abacAttributes'>; actor: IUser; affiliation: MucListAffiliation }
		| { condition: 'item-not-found' | 'forbidden' }
	> {
		const room = await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`, {
			projection: { _id: 1, t: 1, name: 1, topic: 1, abacAttributes: 1 },
		});
		if (!room) {
			return { condition: 'item-not-found' };
		}
		const actor = await this.findXMPPUser(requesterJid);
		if (!actor) {
			return { condition: 'forbidden' };
		}
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, actor._id, { projection: { roles: 1, status: 1 } });
		return { room, actor, affiliation: affiliationOf(subscription) };
	}

	/** The Rocket.Chat user a bare JID names: a user of this server by their address, a remote one by their JID, made when `create` asks */
	private async userOfJid(bareJid: string, create: boolean): Promise<Pick<IUser, '_id' | 'username'> | null> {
		if (this.server && domainOfJid(bareJid) === this.server.domain) {
			return this.findLocalUser(bareJid);
		}
		const existing = await this.findXMPPUser(bareJid);
		return existing || !create ? existing : createOrUpdateXMPPUser({ jid: bareJid, clearanceOf: this.clearanceOf });
	}

	/**
	 * Makes a change an admin request asks of a hosted room, in Rocket.Chat as the requester, so their permissions there decide.
	 * Affiliation changes keep XEP-0045's ranks: owners change anyone, admins only those below them (fmn-spiral-6 managed-rooms R9).
	 * Under the FMN profile a room moderator may also make moderators (R13).
	 */
	private async administerRoom(
		mucDomain: string,
		{ roomId, requesterJid, change }: Parameters<NonNullable<MucDelegates['administerRoom']>>[0],
		fmnProfile = false,
	): Promise<MucAdminOutcome> {
		const request = await this.roomRequest(mucDomain, roomId, requesterJid);
		if ('condition' in request) {
			return { ok: false, condition: request.condition };
		}
		const { room, actor } = request;
		const target = await this.userOfJid(change.targetJid, 'affiliation' in change && change.affiliation !== 'none');
		if (!target?.username) {
			return { ok: false, condition: 'item-not-found' };
		}
		try {
			if ('kick' in change) {
				await Room.removeUserFromRoomAs(actor._id, room._id, target.username);
			} else if ('voice' in change) {
				await Room.setMemberVoice(actor._id, room._id, target.username, change.voice);
			} else if ('moderator' in change) {
				return await this.grantModerator(
					{ room, actor, affiliation: request.affiliation, requesterJid },
					change.targetJid,
					target,
					fmnProfile,
				);
			} else {
				const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, target._id, { projection: { roles: 1, status: 1 } });
				const from = affiliationOf(subscription);
				if (request.affiliation !== 'owner' && request.affiliation !== 'admin') {
					return { ok: false, condition: 'forbidden' };
				}
				if (!mayChangeAffiliation(request.affiliation, from, change.affiliation)) {
					return { ok: false, condition: 'not-allowed' };
				}
				await this.changeAffiliation(actor._id, room._id, { ...target, username: target.username }, from, change.affiliation);
			}
			return { ok: true };
		} catch (err) {
			const code = (err as { error?: unknown })?.error;
			if (code === 'error-remove-last-owner' || code === 'error-you-are-last-owner') {
				return { ok: false, condition: 'conflict' };
			}
			if (typeof code === 'string' && code.startsWith('error-')) {
				return { ok: false, condition: 'not-allowed' };
			}
			this.logger.error({ msg: 'Failed to administer a hosted room', room: room._id, err });
			return { ok: false, condition: 'internal-server-error' };
		}
	}

	/**
	 * Makes an occupant a moderator, which Rocket.Chat keeps as the room's moderator role (R9). An owner does it as themself; under the
	 * FMN profile a room moderator has the room do it for them, and the audit log names them (R13).
	 */
	private async grantModerator(
		request: { room: Pick<IRoom, '_id' | 'name'>; actor: IUser; affiliation: MucListAffiliation; requesterJid: string },
		targetJid: string,
		target: Pick<IUser, '_id' | 'username'>,
		fmnProfile: boolean,
	): Promise<MucAdminOutcome> {
		const { room, actor, affiliation } = request;
		const from = affiliationOf(await Subscriptions.findOneByRoomIdAndUserId(room._id, target._id, { projection: { roles: 1, status: 1 } }));
		if (from === 'admin' || from === 'owner') {
			return { ok: true };
		}
		if (affiliation === 'owner') {
			await this.changeAffiliation(actor._id, room._id, { _id: target._id, username: target.username ?? targetJid }, from, 'admin');
			return { ok: true };
		}
		if (affiliation !== 'admin' || !fmnProfile) {
			return { ok: false, condition: 'forbidden' };
		}
		await Room.addModeratorForRoomModerator(actor._id, room._id, target._id);
		await recordSecurityEvent(this.logger, 'xmpp.room.moderator.granted', {
			room: { _id: room._id, name: room.name },
			requester: toBareJid(request.requesterJid),
			member: targetJid,
		});
		return { ok: true };
	}

	/** Gives a user an affiliation through the Rocket.Chat changes that stand for it: a ban, membership, the owner or moderator role */
	private async changeAffiliation(
		actorId: string,
		rid: string,
		target: Pick<IUser, '_id'> & { username: string },
		from: MucListAffiliation,
		to: MucListAffiliation,
	): Promise<void> {
		if (from === to) {
			return;
		}
		if (to === 'outcast') {
			await Room.setUserBanned(actorId, rid, target.username, true);
			return;
		}
		if (from === 'outcast') {
			await Room.setUserBanned(actorId, rid, target.username, false);
		}
		if (to === 'none') {
			if (from !== 'outcast') {
				await Room.removeUserFromRoomAs(actorId, rid, target.username);
			}
			return;
		}
		if (from === 'none' || from === 'outcast') {
			await Room.addUsersToRoomAs(actorId, rid, [target.username]);
		}
		if (from === 'owner') {
			await Room.removeUserRoleRoomScoped(actorId, target._id, rid, 'owner');
		}
		if (from === 'admin' || (from === 'owner' && to !== 'admin')) {
			const roles = (await Subscriptions.findOneByRoomIdAndUserId(rid, target._id, { projection: { roles: 1 } }))?.roles;
			if (roles?.includes('moderator')) {
				await Room.removeUserRoleRoomScoped(actorId, target._id, rid, 'moderator');
			}
		}
		if (to === 'admin' && from !== 'owner') {
			await Room.addUserRoleRoomScoped(actorId, target._id, rid, 'moderator');
		} else if (to === 'admin') {
			const roles = (await Subscriptions.findOneByRoomIdAndUserId(rid, target._id, { projection: { roles: 1 } }))?.roles;
			if (!roles?.includes('moderator')) {
				await Room.addUserRoleRoomScoped(actorId, target._id, rid, 'moderator');
			}
		}
		if (to === 'owner') {
			await Room.addUserRoleRoomScoped(actorId, target._id, rid, 'owner');
		}
	}

	/** Who in a hosted room holds an affiliation, for a requester XEP-0045 lets read that list (R9) */
	private async listRoomAffiliation(
		mucDomain: string,
		{ roomId, requesterJid, affiliation }: Parameters<NonNullable<MucDelegates['listRoomAffiliation']>>[0],
	): Promise<MucAffiliationList> {
		const request = await this.roomRequest(mucDomain, roomId, requesterJid);
		if ('condition' in request) {
			return { allowed: false, condition: request.condition };
		}
		if (!mayListAffiliation(request.affiliation, affiliation)) {
			return { allowed: false, condition: 'forbidden' };
		}
		const subscriptions = await Subscriptions.findByRoomId(request.room._id, {
			projection: { 'u._id': 1, 'roles': 1, 'status': 1 },
		}).toArray();
		const holders = subscriptions.filter((subscription) => affiliationOf(subscription) === affiliation).map(({ u }) => u._id);
		const users = await Users.findByIds(holders, { projection: { username: 1, xmppFederation: 1 } }).toArray();
		const items = users.map((user) => this.occupantJidOf(user)).filter((jid): jid is string => !!jid);
		return { allowed: true, items: items.map((jid) => ({ jid, affiliation })) };
	}

	/**
	 * Makes a moderator's new subject the hosted room's topic, when Rocket.Chat lets them edit the room and ABAC does not hold
	 * the topic (R10)
	 */
	private async changeRoomSubject(
		mucDomain: string,
		{ roomId, requesterJid, subject }: Parameters<NonNullable<MucDelegates['changeRoomSubject']>>[0],
	): Promise<boolean> {
		const request = await this.roomRequest(mucDomain, roomId, requesterJid);
		if ('condition' in request || !(await Authorization.hasPermission(request.actor._id, 'edit-room', request.room._id))) {
			return false;
		}
		if (isABACManagedRoom(request.room) && subject !== (request.room.topic ?? '')) {
			return false;
		}
		try {
			await Room.saveRoomTopic(request.room._id, subject, request.actor);
			return true;
		} catch (err) {
			this.logger.warn({ msg: 'A hosted room subject change was refused', room: request.room._id, err });
			return false;
		}
	}

	/** A hosted room's configuration as Rocket.Chat holds it, for the room's owner (R11) */
	private async roomConfiguration(
		mucDomain: string,
		{ roomId, requesterJid }: Parameters<NonNullable<MucDelegates['roomConfiguration']>>[0],
	): Promise<MucRoomConfigAnswer> {
		const request = await this.roomRequest(mucDomain, roomId, requesterJid);
		if ('condition' in request) {
			return { allowed: false, condition: request.condition };
		}
		const room = await Rooms.findOneById(request.room._id, { projection: ROOM_CONFIG_PROJECTION });
		if (!room || !isRoomXMPPHostedMuc(room)) {
			return { allowed: false, condition: 'item-not-found' };
		}
		if (request.affiliation !== 'owner') {
			return { allowed: false, condition: 'forbidden' };
		}
		return {
			allowed: true,
			config: {
				name: room.fname ?? room.name ?? '',
				description: room.description ?? '',
				public: room.t === 'c',
				passwordProtected: !!room.joinCodeRequired,
				moderated: !!room.ro,
				whois: room.xmppFederation.whois ?? 'anyone',
				persistent: !room.xmppFederation.temporary,
			},
		};
	}

	/**
	 * Makes the changes an owner's submitted form asks for, as the owner's Rocket.Chat account, so Rocket.Chat's permissions
	 * decide. A password applies to a public room only, and protecting a room needs one (R11). Under the FMN profile a
	 * members-only room may take a password (R14) and the room may be made temporary (R15).
	 */
	private async configureRoom(
		mucDomain: string,
		{ roomId, requesterJid, change }: Parameters<NonNullable<MucDelegates['configureRoom']>>[0],
		fmnProfile = false,
	): Promise<MucOwnerOutcome> {
		const request = await this.roomRequest(mucDomain, roomId, requesterJid);
		if ('condition' in request) {
			return { ok: false, condition: request.condition };
		}
		const room = await Rooms.findOneById(request.room._id, { projection: ROOM_CONFIG_PROJECTION });
		if (!room || !isRoomXMPPHostedMuc(room)) {
			return { ok: false, condition: 'item-not-found' };
		}
		if (request.affiliation !== 'owner') {
			return { ok: false, condition: 'forbidden' };
		}
		if (!(await Authorization.hasPermission(request.actor._id, 'edit-room', room._id))) {
			return { ok: false, condition: 'not-allowed' };
		}

		if (change.persistent === false && !fmnProfile) {
			return { ok: false, condition: 'not-acceptable', text: 'Every room here is persistent' };
		}
		const settings = roomSettingsChange(room, change, fmnProfile);
		if ('condition' in settings) {
			return { ok: false, ...settings };
		}
		try {
			if (Object.keys(settings).length) {
				await Room.saveRoomSettingsAs(request.actor._id, room._id, settings);
			}
			const { temporary: wasTemporary, ...federation } = room.xmppFederation;
			const temporary = change.persistent === undefined ? !!wasTemporary : !change.persistent;
			const whoisChanged = !!change.whois && change.whois !== (room.xmppFederation.whois ?? 'anyone');
			if (whoisChanged || temporary !== !!wasTemporary) {
				await Rooms.setXMPPFederationById(room._id, {
					...federation,
					...(whoisChanged && { whois: change.whois }),
					...(temporary && { temporary }),
				});
				await this.onRoomUpdated(room);
			}
			return { ok: true };
		} catch (err) {
			return this.refusalOf(err, room._id, 'configure');
		}
	}

	/** Deletes a hosted room as its owner's Rocket.Chat account, then closes it for its occupants with the owner's reason (R11) */
	private async destroyRoom(
		mucDomain: string,
		{ roomId, requesterJid, reason }: Parameters<NonNullable<MucDelegates['destroyRoom']>>[0],
	): Promise<MucOwnerOutcome> {
		const request = await this.roomRequest(mucDomain, roomId, requesterJid);
		if ('condition' in request) {
			return { ok: false, condition: request.condition };
		}
		if (request.affiliation !== 'owner') {
			return { ok: false, condition: 'forbidden' };
		}
		try {
			await Room.eraseRoomAs(request.actor._id, request.room._id);
		} catch (err) {
			return this.refusalOf(err, request.room._id, 'destroy');
		}
		this.onRoomDeleted(request.room._id, reason);
		return { ok: true };
	}

	/**
	 * Whether a remote user may ask for membership of a hosted private group, and, once they sent the form, asks each of its owners
	 * on this server in a direct message from the system user, with Approve and Deny buttons (fmn-spiral-6 managed-rooms R12)
	 */
	private async requestMembership(
		mucDomain: string,
		{ roomId, requesterJid, registration }: Parameters<NonNullable<MucDelegates['requestMembership']>>[0],
	): Promise<MucRegistrationOutcome> {
		const room = await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`, {
			projection: { _id: 1, t: 1, name: 1, fname: 1, abacAttributes: 1 },
		});
		if (!room) {
			return { ok: false, condition: 'item-not-found' };
		}
		const jid = remoteUsernameOf(requesterJid);
		const holder = jid ? await Users.findOneByUsername(jid, { projection: { _id: 1, xmppFederation: 1 } }) : null;
		if (room.t !== 'p' || !jid || (holder && !isUserXMPPFederated(holder))) {
			return { ok: false, condition: 'not-allowed' };
		}
		const subscription = holder && (await Subscriptions.findOneByRoomIdAndUserId(room._id, holder._id, { projection: { status: 1 } }));
		if (subscription) {
			return { ok: false, condition: isBannedSubscription(subscription) ? 'forbidden' : 'conflict' };
		}
		if (room.abacAttributes?.length && !(await this.admittedByClearance(room, jid))) {
			return { ok: false, condition: 'not-allowed' };
		}
		if (!registration) {
			return { ok: true };
		}
		try {
			await createOrUpdateXMPPUser({ jid, name: registration.nick, clearanceOf: this.clearanceOf });
			if (!(await this.askOwners(room, jid, registration))) {
				this.logger.warn({ msg: 'A membership request found no owner on this server to ask', room: room._id, from: jid });
				return { ok: false, condition: 'not-allowed' };
			}
		} catch (err) {
			this.logger.error({ msg: 'Failed to ask the owners of a hosted room for membership', room: room._id, err });
			return { ok: false, condition: 'internal-server-error' };
		}
		await recordSecurityEvent(this.logger, 'xmpp.room.membership.requested', {
			room: { _id: room._id, name: room.name },
			requester: jid,
			nick: registration.nick,
		});
		return { ok: true };
	}

	/** Ends a remote user's membership of a hosted room at their request, unless they are banned or its last owner (R16) */
	private async cancelMembership(
		mucDomain: string,
		{ roomId, requesterJid }: Parameters<NonNullable<MucDelegates['cancelMembership']>>[0],
	): Promise<MucRegistrationOutcome> {
		const room = await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`);
		const user = room && (await this.findXMPPUser(requesterJid));
		const subscription =
			room && user && (await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, { projection: { roles: 1, status: 1 } }));
		if (!room || !isRoomXMPPHostedMuc(room) || !user?.username || !subscription) {
			return { ok: false, condition: 'item-not-found' };
		}
		if (isBannedSubscription(subscription)) {
			return { ok: false, condition: 'forbidden' };
		}
		if (subscription.roles?.includes('owner')) {
			const owners = await Subscriptions.findByRoomIdAndRoles(room._id, ['owner'], { projection: { _id: 1 } }).toArray();
			if (owners.length <= 1) {
				return { ok: false, condition: 'not-allowed' };
			}
		}
		try {
			// performUserRemoval runs no callbacks, so the live room is told here
			await Room.performUserRemoval(room, user);
			this.server?.mucKickOccupantByJid({ roomId: coreRoomIdOf(room.xmppFederation.muc), bareJid: user.username });
			await this.deleteIfEmptyTemporary(room._id);
		} catch (err) {
			this.logger.error({ msg: 'Failed to end a membership of a hosted room', room: room._id, err });
			return { ok: false, condition: 'internal-server-error' };
		}
		return { ok: true };
	}

	/** Sends each local owner of a room their copy of a membership request; tells whether there was anyone to ask (R12) */
	private async askOwners(room: Pick<IRoom, '_id' | 'name' | 'fname'>, jid: string, registration: MucRegistration): Promise<boolean> {
		const ownerIds = (await Subscriptions.findByRoomIdAndRoles(room._id, ['owner'], { projection: { 'u._id': 1 } }).toArray()).map(
			({ u }) => u._id,
		);
		const owners = (await Users.findByIds(ownerIds, { projection: { username: 1, xmppFederation: 1 } }).toArray()).filter(
			(owner) => owner.username && !isUserXMPPFederated(owner),
		);
		const sender = await Users.findOneById('rocket.cat');
		if (!owners.length || !sender) {
			return false;
		}
		const request = { rid: room._id, jid, nick: registration.nick, messageIds: owners.map(() => Random.id()) };
		const message = membershipRequestMessage({ roomName: room.fname ?? room.name ?? '', jid, registration, request });
		for (const [index, owner] of owners.entries()) {
			const { rid } = await Room.createDirectMessage({ to: owner._id, from: sender._id });
			const dm = await Rooms.findOneById(rid);
			if (dm) {
				await Message.sendMessageWithValidation(sender, { _id: request.messageIds[index], rid, ...message }, dm);
			}
		}
		return true;
	}

	/** The error a refused owner request is answered with: Rocket.Chat's refusals are `not-allowed`, anything else a failure */
	private refusalOf(err: unknown, rid: string, action: string): MucOwnerOutcome {
		if (isRocketChatRefusal(err)) {
			const { reason } = err as { reason?: unknown };
			return { ok: false, condition: 'not-allowed', ...(typeof reason === 'string' && reason && { text: reason }) };
		}
		this.logger.error({ msg: `Failed to ${action} a hosted room`, room: rid, err });
		return { ok: false, condition: 'internal-server-error' };
	}

	/**
	 * A page of a hosted room's archive, for a remote user the room would let in, read as them: what Rocket.Chat would
	 * show them, and nothing above their server's clearance (fmn-spiral-6 history R5, R7).
	 */
	private async queryRoomArchive(
		mucDomain: string,
		{ roomId, requesterJid, start, end, after, before, fromEnd, max }: Parameters<NonNullable<MucDelegates['queryRoomArchive']>>[0],
	): Promise<ArchivePage> {
		const room = await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`, { projection: { _id: 1 } });
		if (!room) {
			return { allowed: false, condition: 'item-not-found' };
		}
		if (!(await this.authorizeMucJoin(mucDomain, { roomId, occupantJid: requesterJid }, 'archive')).allow) {
			return { allowed: false, condition: 'forbidden' };
		}
		const reader = await this.remoteReader(requesterJid);
		// A message the requester's server may not read is no anchor, so paging cannot tell it exists
		const anchor = async (id: string | undefined) => {
			const message = id
				? await Messages.findOneById(id, { projection: { _id: 1, ts: 1, rid: 1, securityLabel: 1, securityAccess: 1 } })
				: undefined;
			return message?.rid === room._id && isReadableBy(message, reader) ? { _id: message._id, ts: message.ts } : undefined;
		};
		const [afterMessage, beforeMessage] = await Promise.all([anchor(after), anchor(before)]);
		if ((after && !afterMessage) || (before && !beforeMessage)) {
			return { allowed: false, condition: 'item-not-found' };
		}

		const newestFirst = fromEnd || !!beforeMessage;
		const found = await Messages.findVisibleUserMessagesPage(
			reader,
			room._id,
			{
				...(start && { start }),
				...(end && { end }),
				...(afterMessage && { after: afterMessage }),
				...(beforeMessage && { before: beforeMessage }),
				limit: max + 1,
				newestFirst,
			},
			{ projection: { _id: 1, msg: 1, ts: 1, u: 1, securityLabel: 1 } },
		).toArray();
		const page = found.slice(0, max);
		return {
			allowed: true,
			messages: await this.toArchivedMessages(newestFirst ? [...page].reverse() : page),
			complete: found.length <= max,
		};
	}

	/** Refuses a remote user's join, keeping the refusal in the audit log (fmn-spiral-6 accounting R1). */
	private async refuseMucJoin(
		room: Pick<IRoom, '_id' | 'name'> | null,
		occupant: string,
		refusal: XmppRoomJoinRefusal,
		reason: Extract<MucJoinDecision, { allow: false }>['reason'],
		purpose: 'join' | 'archive',
	): Promise<MucJoinDecision> {
		if (purpose === 'archive') {
			return { allow: false, reason };
		}
		await recordSecurityEvent(this.logger, 'xmpp.room.join.refused', {
			room: room && { _id: room._id, name: room.name },
			occupant,
			refusal,
		});
		return { allow: false, reason };
	}

	/** Decides a remote occupant's message before the hosted room reflects it to anyone (security-labels R12). */
	private async authorizeMucMessage(
		mucDomain: string,
		params: { roomId: string; occupantJid: string; message: Element },
	): Promise<MucMessageDecision> {
		if (!this.securityLabelsOn) {
			return { accept: true };
		}
		const room = await Rooms.findOneByXMPPMucJid(`${params.roomId}@${mucDomain}`, { projection: { _id: 1 } });
		if (!room) {
			return { accept: false, condition: 'policy-violation' };
		}
		const labels = parseSecurityLabels(params.message);
		const authorKey = normalizeUserBareJid(params.occupantJid);
		const retractId = parseRetractId(params.message);
		const decision = await this.authorizeLabelledMessage(room._id, domainOfJid(params.occupantJid), labels, {
			authorKey,
			replaceId: parseReplaceId(params.message),
			retractId,
		});
		if (!decision.accept) {
			return { accept: false, condition: decision.condition };
		}
		if (!retractId || labels.length) {
			return { accept: true };
		}
		const retracted = await this.findRetractedMessage({ rid: room._id, authorKey, originDomain: domainOfJid(params.occupantJid), retractId });
		const outbound = retracted?.u.username === authorKey ? await this.outboundLabel(retracted, undefined) : undefined;
		return { accept: true, ...(outbound?.send && outbound.securityLabel && { securityLabel: outbound.securityLabel }) };
	}

	/** The labels a remote server may use here, or in a hosted room (security-labels R19). */
	private async labelCatalog(
		mucDomain: string,
		{ roomId, requesterDomain }: { roomId?: string; requesterDomain: string },
	): Promise<LabelCatalog | undefined> {
		const room = roomId ? await Rooms.findOneByXMPPMucJid(`${roomId}@${mucDomain}`, { projection: { _id: 1 } }) : undefined;
		if (roomId && !room) {
			return undefined;
		}
		const items = await Abac.xmppLabelCatalog({
			...(room && { rid: room._id }),
			peerAttributes: await this.getPeerClearance(requesterDomain),
		});
		if (!items) {
			return undefined;
		}
		return {
			restrict: true,
			items: items.map(({ selector, default: isDefault, label }) => ({ selector, default: isDefault, securityLabel: parseXml(label) })),
		};
	}

	/** Whether the clearance of a remote occupant's server satisfies the room's attributes (security-labels R14, ADR SL-0003). */
	private async admittedByClearance(room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>, occupantJid: string): Promise<boolean> {
		try {
			const occupant = await createOrUpdateXMPPUser({ jid: toBareJid(occupantJid), clearanceOf: this.clearanceOf });
			const decision = await Abac.evaluateUsersAllowedInRoom([occupant._id], room, { audit: false });
			return decision.allowed && decision.userIds.includes(occupant._id);
		} catch (err) {
			this.logger.error({ msg: 'Failed to evaluate a remote occupant against the room attributes', err });
			return false;
		}
	}

	private attachHandlers(server: XMPPServer, _config: XMPPServerConfiguration): void {
		server.on('message.received', (event) => {
			this.track('message.received', this.handleIncomingDirectMessage(event), 'Failed to handle inbound XMPP message');
		});

		server.on('presence.received', (event) => {
			this.track('presence.received', this.onIncomingPresence(event), 'Failed to handle inbound XMPP presence');
		});

		server.on('presence.probe', (event) => {
			this.track('presence.probe', this.onPresenceProbe(event), 'Failed to answer an XMPP presence probe');
		});

		server.on('presence.subscriptionRequest', (event) => {
			this.track('presence.subscriptionRequest', this.onSubscriptionRequest(event), 'Failed to handle XMPP subscription request');
		});

		server.on('muc.occupantJoined', (event) => {
			this.track(
				'muc.occupantJoined',
				this.onHostedOccupantJoined(`${event.roomId}@${server.mucDomain}`, event.jid, event.nick),
				'Failed to handle hosted MUC join',
			);
		});


		server.on('muc.messageReceived', (event) => {
			this.track(
				'muc.messageReceived',
				this.persistMucMessage(`${event.roomId}@${server.mucDomain}`, event),
				'Failed to persist hosted MUC message',
			);
		});

		server.on('muc.remoteMessage', (event) => {
			this.track('muc.remoteMessage', this.onRemoteMucMessage(event), 'Failed to persist remote MUC message');
		});

		server.on('muc.remoteOwnMessageArchived', (event) => {
			this.track(
				'muc.remoteOwnMessageArchived',
				this.recordRemoteArchiveId(event),
				'Failed to record the archive id of a message in a remote room',
			);
		});

		server.on('muc.remoteJoined', (event) => {
			this.track(
				'muc.remoteJoined',
				this.addRemoteOccupants(
					event.roomJid,
					event.occupants.map(({ nick }) => nick),
				),
				'Failed to add the occupants of a remote room',
			);
		});

		server.on('muc.remoteOccupantJoined', (event) => {
			this.track(
				'muc.remoteOccupantJoined',
				this.addRemoteOccupants(event.roomJid, [event.occupant.nick]),
				'Failed to add the occupant of a remote room',
			);
		});

		server.on('muc.inviteReceived', (event) => {
			this.track('muc.inviteReceived', this.handleInviteInTurn(event), 'Failed to handle MUC invite');
		});
	}

	/** Handlers run detached from the stanza that triggered them; failures are logged, never thrown back into the stream. */
	private track(event: keyof XMPPServerEventMap, handling: Promise<void>, failureMessage: string): void {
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

		const user = await createOrUpdateXMPPUser({ jid: toBareJid(occupantJid), name: nick, clearanceOf: this.clearanceOf });
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, { projection: { _id: 1 } });
		if (subscription) {
			return;
		}

		// Bypasses addUserToRoom on purpose: this is the echo of a join that already happened
		await Room.createUserSubscription({ room, ts: new Date(), userToBeAdded: user });
	}

	/** The record of the remote XMPP user a JID names, never that of a local user holding the same username. */
	private async findXMPPUser(jid: string): Promise<IUser | null> {
		const username = remoteUsernameOf(jid);
		const user = username ? await Users.findOneByUsername(username) : null;
		return user && isUserXMPPFederated(user) ? user : null;
	}

	/** The user of this server a JID on our domain names in any case, never a remote user whose username its localpart unescapes to. */
	private async findLocalUser(jid: string): Promise<Pick<IUser, '_id' | 'username'> | null> {
		return Users.findOneLocalByUsernameIgnoringCase(localUsernameOf(jid), { projection: { _id: 1, username: 1 } });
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
	private async persistMucMessage(
		mucJid: string,
		{ fromJid, fromNick, body, id, replaceId, retractId, securityLabel }: XMPPServerEventMap['muc.messageReceived'],
	): Promise<void> {
		const room = await Rooms.findOneByXMPPMucJid(mucJid, { projection: { _id: 1 } });
		if (!room) {
			return;
		}
		// The room reflected it only once accepted; this gives the label it was accepted with
		const decision = await this.authorizeLabelledMessage(room._id, domainOfJid(fromJid), securityLabel ? [securityLabel] : [], {
			authorKey: normalizeUserBareJid(fromJid),
			replaceId,
			retractId,
		});
		if (!decision.accept) {
			return;
		}
		const authorJid = normalizeUserBareJid(fromJid);
		const author = await createOrUpdateXMPPUser({ jid: authorJid, name: fromNick, clearanceOf: this.clearanceOf });
		await this.receiveMessage({
			rid: room._id,
			author,
			authorKey: authorJid,
			originDomain: domainOfJid(fromJid),
			body,
			senderId: id,
			replaceId,
			retractId,
			securityLabel: decision.label,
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
		retractId,
		raw,
	}: XMPPServerEventMap['muc.remoteMessage']): Promise<void> {
		const room = await Rooms.findOneByXMPPMucJid(roomJid);
		if (!room) {
			return;
		}
		// A local user's retraction reaches the other members' sessions too; the delete it reports already happened here
		if (retractId && this.server?.remoteOccupantOf(roomJid, fromNick).ours) {
			return;
		}

		// Our own relays come back to the other members' sessions, under a nick only the author's session recognizes
		const relayedId = replaceId ?? originId;
		if (relayedId && (await Messages.findOneById(relayedId, { projection: { _id: 1 } }))) {
			return;
		}
		// A refusal stays local: an error sent into the room could have this server's occupants removed (security-labels R17, Q6)
		// XEP-0308 requires the same nick; the occupant id keeps a later holder of the nick from correcting
		const authorKey = occupantId ? `${fromNick}\0${occupantId}` : fromNick;
		const decision = await this.authorizeLabelledMessage(room._id, domainOfJid(roomJid), parseSecurityLabels(raw), {
			authorKey,
			replaceId,
			retractId,
		});
		if (!decision.accept) {
			return;
		}
		// Without a real JID nothing ties the nick to the same person in another room
		const author = fromJid
			? await createOrUpdateXMPPUser({ jid: fromJid, name: fromNick, clearanceOf: this.clearanceOf })
			: await createOrUpdateRoomOccupant(fromNick, roomJid, this.clearanceOf);
		await this.ensureRemoteRoomMember(room, author);
		await this.receiveMessage({
			rid: room._id,
			author,
			authorKey,
			originDomain: domainOfJid(roomJid),
			body,
			roomStanzaId,
			senderId,
			replaceId,
			retractId,
			securityLabel: decision.label,
		});
	}

	/** Keeps the archive id a remote room gave a local user's message, which a retraction of it must name (fmn-spiral-6 message-retraction R2) */
	private async recordRemoteArchiveId({ roomJid, id, stanzaId }: XMPPServerEventMap['muc.remoteOwnMessageArchived']): Promise<void> {
		const room = await Rooms.findOneByXMPPMucJid(roomJid, { projection: { _id: 1 } });
		if (room) {
			await Messages.setXmppRoomStanzaIdByIdAndRoomId(id, room._id, stanzaId);
		}
	}

	/** Makes the people the remote room shows in it members of its mirror, except this server's own users (fmn-spiral-6 remote-rooms R9) */
	private async addRemoteOccupants(roomJid: string, nicks: string[]): Promise<void> {
		const room = await Rooms.findOneByXMPPMucJid(roomJid);
		if (!room || !this.server) {
			return;
		}
		for (const nick of nicks) {
			const occupant = this.server.remoteOccupantOf(roomJid, nick);
			if (occupant.ours) {
				continue;
			}
			// Without a real JID nothing ties the nick to the same person in another room
			const user = occupant.jid
				? await createOrUpdateXMPPUser({ jid: occupant.jid, name: nick, clearanceOf: this.clearanceOf })
				: await createOrUpdateRoomOccupant(nick, roomJid, this.clearanceOf);
			await this.ensureRemoteRoomMember(room, user);
		}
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

	/** Stores an inbound message, or applies it to the one it corrects or retracts, once however many copies arrive and however close together. */
	private async receiveMessage(message: InboundMessage): Promise<void> {
		// A retraction is never stored, whether or not it names a message (fmn-spiral-6 message-retraction R4)
		if (message.retractId) {
			await this.applyRetraction(message, message.retractId);
			return;
		}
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

	/**
	 * Deletes the message `retractId` names as a local delete would, when its author sent the retraction
	 * (fmn-spiral-6 message-retraction R3, R4): named by the sender's own id, by the archive id a room hosted here gave it,
	 * or by the archive id the remote room stamped on it.
	 */
	/** The message of the room a retraction names: by the sender's id, the archive id given here, or the one the remote room gave. */
	private async findRetractedMessage(
		{ rid, authorKey, originDomain, retractId }: { rid: string; authorKey: string; originDomain: string; retractId: string },
		isAuthor: (message: IMessage) => boolean = () => true,
	): Promise<IMessage | undefined> {
		const derivedId = this.deriveMessageId({ rid, authorKey, senderId: retractId });
		const candidates = [
			derivedId && (await Messages.findOneById(derivedId)),
			await Messages.findOneById(retractId),
			await Messages.findOneByFederationId(`xmpp:${originDomain}:${rid}:${retractId}`),
		];
		return candidates.find((message): message is IMessage => !!message && message.rid === rid && isAuthor(message));
	}

	private async applyRetraction({ rid, author, authorKey, originDomain }: InboundMessage, retractId: string): Promise<void> {
		const original = await this.findRetractedMessage({ rid, authorKey, originDomain, retractId }, (message) => message.u._id === author._id);
		if (!original || original.t === 'rm' || original._hidden || this.retractionsBeingApplied.has(original._id)) {
			return;
		}
		// Every member session of a remote room delivers its own copy of the retraction
		this.retractionsBeingApplied.add(original._id);
		try {
			await Message.deleteMessage(author, original);
		} finally {
			this.retractionsBeingApplied.delete(original._id);
		}
	}

	/** Replaces the text of the message `replaceId` names; false when the author has no such message in the room. */
	private async applyCorrection({ rid, author, authorKey, body }: InboundMessage, replaceId: string): Promise<boolean> {
		const id = this.deriveMessageId({ rid, authorKey, senderId: replaceId });
		const original = id && (await Messages.findOneById(id));
		if (!original || original.rid !== rid || original.u._id !== author._id) {
			return false;
		}
		// Every member session of a remote room delivers its own copy of the correction
		if (original.msg !== body) {
			await Message.updateMessage({ ...original, msg: body }, author, original);
		}
		return true;
	}

	private async storeMessage({ rid, author, authorKey, body, senderId, securityLabel }: InboundMessage, eventId: string): Promise<void> {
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
			...(securityLabel && { securityLabel }),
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

	/**
	 * Makes the invited local user a member of the remote MUC's shadow room, creating it on first invite, and joins them into
	 * the MUC with the password the invitation carries; a room that refuses them for want of the right password keeps no
	 * member (fmn-spiral-6 remote-rooms R12). Never touches another kind of room.
	 */
	private async onMucInvite(event: { roomJid: string; toLocalJid: string; fromJid: string; password?: string }): Promise<void> {
		if (!this.server) {
			return;
		}
		const localUser = await this.findLocalUser(event.toLocalJid);
		if (!localUser) {
			return;
		}

		const room = await Rooms.findOneByXMPPMucJid(event.roomJid, { projection: { _id: 1, xmppFederation: 1 } });
		if (room && !isRoomXMPPRemoteMuc(room)) {
			this.logger.warn({ msg: 'MUC invite refused: the room is not a remote room', muc: event.roomJid, from: event.fromJid });
			return;
		}

		const inviter = await createOrUpdateXMPPUser({ jid: toBareJid(event.fromJid), clearanceOf: this.clearanceOf });
		const mirror = await this.mirrorRemoteRoom(event.roomJid, localUser, inviter);
		if (!mirror) {
			return;
		}
		const password = event.password || undefined;
		// Listening starts before the join goes out, so the room's answer cannot come first
		const wait = awaitRemoteJoin(this.server, {
			localJid: this.addressOf(localUser) ?? '',
			roomJid: event.roomJid,
			timeoutMs: REMOTE_JOIN_TIMEOUT_MS,
		});
		let sent: string | undefined;
		try {
			sent = await this.sendRemoteMucJoin(localUser._id, mirror.rid, password);
		} finally {
			if (!sent) {
				wait.cancel();
			}
		}
		if (!sent) {
			return;
		}
		const outcome = await wait.outcome;
		if (!outcome.joined && 'condition' in outcome && outcome.condition === 'not-authorized') {
			this.logger.warn({ msg: 'MUC invite unusable: the room refused its password', muc: event.roomJid, from: event.fromJid });
			await this.undoMirror(mirror, localUser);
			return;
		}
		if (outcome.joined && password) {
			await this.keepRemoteRoomPassword(mirror.rid, password);
		}
		await this.announceRemoteJoin(mirror, localUser, inviter);
	}

	/**
	 * Makes a local user a member of the remote room's mirror, creating it as a private group on first use (remote-muc R1);
	 * none when the JID names a room of another kind. The room hears of the join only once the remote room accepts it (D36).
	 */
	private async mirrorRemoteRoom(
		roomJid: string,
		localUser: Pick<IUser, '_id' | 'username'>,
		inviter?: Pick<IUser, '_id' | 'username'>,
	): Promise<RemoteRoomMirror | undefined> {
		const existing = await Rooms.findOneByXMPPMucJid(roomJid, { projection: { _id: 1, name: 1, xmppFederation: 1 } });
		if (existing && !isRoomXMPPRemoteMuc(existing)) {
			return undefined;
		}
		if (existing) {
			await Room.addUserToRoom(existing._id, localUser, inviter, { skipSystemMessage: true });
			return { rid: existing._id, name: existing.name ?? '', created: false };
		}
		try {
			const created = await Room.create(localUser._id, {
				type: 'p',
				name: mirroredRoomName(roomJid),
				members: [localUser.username as string],
				extraData: {
					fname: mirroredRoomDisplayName(roomJid),
					xmppFederation: { version: 1, role: 'remote-muc', muc: roomJid, origin: domainOfJid(roomJid) },
				},
			});
			return { rid: created._id, name: created.name ?? mirroredRoomName(roomJid), created: true };
		} catch (err) {
			// Another member's first join or invitation may have created it meanwhile
			const raced = await Rooms.findOneByXMPPMucJid(roomJid, { projection: { _id: 1, name: 1, xmppFederation: 1 } });
			if (!raced || !isRoomXMPPRemoteMuc(raced)) {
				throw err;
			}
			await Room.addUserToRoom(raced._id, localUser, inviter, { skipSystemMessage: true });
			return { rid: raced._id, name: raced.name ?? '', created: false };
		}
	}

	/**
	 * Tells an existing mirror's members that the local user joined, by invitation or on their own; the user who created the
	 * mirror is its first member and needs no message (fmn-spiral-6 remote-rooms R3, D36)
	 */
	private async announceRemoteJoin(
		mirror: RemoteRoomMirror,
		localUser: Pick<IUser, '_id' | 'username'>,
		inviter?: Pick<IUser, '_id' | 'username'>,
	): Promise<void> {
		if (mirror.created || !localUser.username) {
			return;
		}
		try {
			if (inviter) {
				await Message.saveSystemMessage('au', mirror.rid, localUser.username, localUser, {
					u: { _id: inviter._id, username: inviter.username },
				});
				return;
			}
			await Message.saveSystemMessage('uj', mirror.rid, localUser.username, localUser);
		} catch (err) {
			this.logger.error({ msg: 'Failed to announce a join to a remote room', rid: mirror.rid, err });
		}
	}

	/** Leaves nothing of a join a remote room refused: the mirror it created, or the membership it added (fmn-spiral-6 remote-rooms R3) */
	private async undoMirror(mirror: RemoteRoomMirror, localUser: Pick<IUser, '_id' | 'username'>): Promise<void> {
		if (mirror.created) {
			try {
				await Room.eraseRoomAs(localUser._id, mirror.rid);
				return;
			} catch (err) {
				// The creator may lack the permission to delete groups; they are at least taken out of it
				this.logger.warn({ msg: 'Failed to delete the mirror of a remote room a join was refused', rid: mirror.rid, err });
			}
		}
		const [room, user] = await Promise.all([Rooms.findOneById(mirror.rid), Users.findOneById(localUser._id)]);
		if (room && user) {
			await Room.removeUserFromRoom(room._id, user, { skipSystemMessage: true });
		}
	}

	private async broadcastLocalPresence(user: Pick<IUser, '_id' | 'username' | 'status'>): Promise<void> {
		if (!this.server) {
			return;
		}
		const from = this.addressOf(user);
		if (!from) {
			return;
		}
		const { availability, show } = mapStatusToPresence(user.status);

		const rooms = await Rooms.findXMPPDirectMessagesByUserId(user._id, { projection: { xmppFederation: 1 } }).toArray();

		for (const room of rooms) {
			const to = room.xmppFederation?.role === 'dm' ? room.xmppFederation.with : undefined;
			if (to) {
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

		const status = this.statusAcrossResources(user._id, event);
		await Users.updateStatusAndStatusDefaultById(user._id, status);

		void api.broadcast('presence.status', {
			user: { ...user, status },
			previousStatus: undefined,
		});
	}

	/**
	 * A remote user's status from every resource they are available on: the latest word of one still available, offline
	 * once none is (fmn-spiral-6 presence R3).
	 */
	private statusAcrossResources(userId: string, event: Pick<IncomingPresence, 'from' | 'availability' | 'show'>): UserStatus {
		const slash = event.from.indexOf('/');
		const resource = slash < 0 ? '' : event.from.slice(slash + 1);
		const resources = this.remoteResources.get(userId) ?? new Map<string, UserStatus>();
		if (event.availability === 'unavailable') {
			// An unavailable presence to the bare JID speaks for every resource (RFC 6121 §4.5.3)
			if (resource) {
				resources.delete(resource);
			} else {
				resources.clear();
			}
		} else {
			resources.delete(resource);
			resources.set(resource, mapPresenceToStatus(event));
		}
		if (resources.size) {
			this.remoteResources.set(userId, resources);
		} else {
			this.remoteResources.delete(userId);
		}
		return [...resources.values()].at(-1) ?? UserStatus.OFFLINE;
	}

	/** Answers a DM partner's probe with the local user's current presence; anyone else learns nothing (fmn-spiral-6 presence R1). */
	private async onPresenceProbe(event: { from: string; to: string }): Promise<void> {
		if (!this.server || !this.presenceEnabled) {
			return;
		}
		const localUser = await this.findLocalUser(event.to);
		if (localUser && (await this.sharesDirectMessage(localUser, event.from))) {
			await this.sendCurrentPresence(localUser, event.from);
		}
	}

	/** Sends a local user's current presence to one remote JID. */
	private async sendCurrentPresence(localUser: Pick<IUser, '_id' | 'username'>, to: string): Promise<void> {
		const from = this.addressOf(localUser);
		const user = from && (await Users.findOneById(localUser._id, { projection: { status: 1 } }));
		if (!this.server || !from || !user) {
			return;
		}
		await this.server.sendPresence({ from, to: toBareJid(to), ...mapStatusToPresence(user.status) });
	}

	/** Accepts a presence subscription only from a remote user who shares a DM with the addressee. */
	private async onSubscriptionRequest(event: { from: string; to: string }): Promise<void> {
		if (!this.server || !this.presenceEnabled) {
			return;
		}
		const localUser = await this.findLocalUser(event.to);

		if (localUser && (await this.sharesDirectMessage(localUser, event.from))) {
			await this.server.sendSubscription({ from: event.to, to: event.from, type: 'subscribed' });
			await this.server.sendSubscription({ from: event.to, to: event.from, type: 'subscribe' });
			// The new subscriber learns the current status at once rather than at its next change (fmn-spiral-6 presence R2)
			await this.sendCurrentPresence(localUser, event.from);
		} else {
			await this.server.sendSubscription({ from: event.to, to: event.from, type: 'unsubscribed' });
		}
	}

	/** A local user's vCard, only for a remote user they already share an XMPP direct message with (fmn-spiral-6 info-handlers R3). */
	private async describeUser({ localpart, requesterJid }: { localpart: string; requesterJid: string }): Promise<UserCard | undefined> {
		const user = await Users.findOneLocalByUsernameIgnoringCase(unescapeLocalpart(localpart), {
			projection: { _id: 1, username: 1, name: 1 },
		});
		if (!user?.username || !(await this.sharesDirectMessage(user, requesterJid))) {
			return undefined;
		}
		return { nickname: user.username, ...(user.name && { fullName: user.name }) };
	}

	/** Whether the remote user `remoteJid` names already shares an XMPP direct message with `localUser` (ADR 0010). */
	private async sharesDirectMessage(localUser: Pick<IUser, '_id'>, remoteJid: string): Promise<boolean> {
		const remoteUsername = remoteUsernameOf(remoteJid);
		const remoteUser = remoteUsername && (await Users.findOneByUsername(remoteUsername, { projection: { _id: 1 } }));
		return (
			!!remoteUser &&
			!!(await Rooms.findOneXMPPDirectMessageByUserIdAndRemoteJid(localUser._id, remoteUsername, { projection: { _id: 1 } }))
		);
	}

	/** Changes exactly when a setting the listener is bound to changes. */
	private fingerprintOf(config: XMPPServerConfiguration): string {
		return [
			config.domain,
			config.port,
			config.mucSubdomain,
			config.tlsCert,
			config.tlsKey,
			config.tlsCa,
			config.tlsCrl,
			config.tlsOcsp,
			config.fmnProfile,
		].join('\0');
	}
}
