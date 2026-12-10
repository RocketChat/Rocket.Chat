import crypto from 'node:crypto';

import type Element from 'ltx/lib/Element';
import { pino } from 'pino';

import type { UserSearchHit, UserSearchQuery } from './iq/search';
import { normalizeDomain } from './jid/normalize';
import type { Logger } from './logger';
import type { MucAdminChange, MucAdminOutcome, MucAffiliationList, MucListAffiliation } from './muc/admin';
import type { MucOwnerOutcome, MucRoomConfigAnswer, MucRoomConfigChange } from './muc/owner';
import type { MucRegistration, MucRegistrationOutcome } from './muc/register';
import type { MucStanding } from './muc/standing';
import type { PubSubFormDelegates } from './pubsub/forms';
import { FMN_MAX_SESSION_AGE_MS } from './s2s/tlsProfile';
import type { TlsProfile } from './s2s/tlsProfile';
import { DEFAULT_MAX_STANZA_SIZE } from './xml/StanzaParser';

export type TlsConfig = {
	cert: string | Buffer;
	key: string | Buffer;
	/** Extra CA chain used to validate peer certificates for SASL EXTERNAL. */
	ca?: string | Buffer;
	/** Certificate revocation lists, PEM; a peer certificate they revoke is untrusted. */
	crl?: string | Buffer | Array<string | Buffer>;
};

/** An admitted joiner comes in with their standing in the room (fmn-spiral-6 managed-rooms R5, R6); a refusal names why */
export type MucJoinDecision =
	| ({ allow: true } & Partial<MucStanding>)
	| { allow: false; reason: 'forbidden' | 'members-only' | 'banned' | 'not-authorized' };

/**
 * A refusal names the stanza error condition the sender is answered with. An acceptance may give the label a message
 * without one is relayed with: a retraction travels with the label of the message it removes.
 */
export type MucMessageDecision =
	| { accept: true; securityLabel?: Element }
	| { accept: false; condition: 'policy-violation' | 'not-acceptable' };

/** A message of a hosted room as its archive gives it back: on join, and later to an archive query */
export type MucArchivedMessage = {
	/** The archive id: the message's Rocket.Chat `_id` (ADR 0016) */
	id: string;
	nick: string;
	/** The author's JID, from which the room gives the message its occupant id (fmn-spiral-6 occupant-id R2) */
	authorJid?: string;
	body: string;
	ts: Date;
	securityLabel?: Element;
};

/** What an archive query gets back: a page, or the error that answers the query */
export type ArchivePage =
	| { allowed: true; messages: MucArchivedMessage[]; complete: boolean }
	| { allowed: false; condition: 'forbidden' | 'item-not-found' };

/** What a vCard (XEP-0054) may say about a local user. */
export type UserCard = { fullName?: string; nickname?: string };

/** What the server domain publishes about the service it runs (fmn-spiral-6 server-info R4) */
export type ServerContactInfo = { location?: string; registrationUrl?: string; informationUrl?: string };

export type MucDelegates = PubSubFormDelegates & {
	/** The vCard of a local user for the remote user asking, or none when they may not read it (fmn-spiral-6 info-handlers R3). Default: none. */
	describeUser?: (params: { localpart: string; requesterJid: string }) => Promise<UserCard | undefined>;
	/** The latest messages of a hosted room the joining occupant may read, oldest first (fmn-spiral-6 history R2). Default: none. */
	roomHistory?: (params: { roomId: string; occupantJid: string; limit: number; since?: Date }) => Promise<MucArchivedMessage[]>;
	/**
	 * A page of a hosted room's archive the requester may read, oldest first, and whether it reaches the end of what
	 * was asked; refused when the requester may not read the archive or a paging id names no message (fmn-spiral-6 history R5).
	 */
	queryRoomArchive?: (params: {
		roomId: string;
		requesterJid: string;
		start?: Date;
		end?: Date;
		after?: string;
		before?: string;
		fromEnd: boolean;
		max: number;
	}) => Promise<ArchivePage>;
	/** The archive id a remote occupant's message will be stored under, which its reflection carries (fmn-spiral-6 history R1). */
	archiveIdOf?: (params: { roomId: string; occupantJid: string; id?: string }) => Promise<string | undefined>;
	/** Makes a change an admin request asks of a hosted room, as the requester's Rocket.Chat account (fmn-spiral-6 managed-rooms R9) */
	administerRoom?: (params: { roomId: string; requesterJid: string; change: MucAdminChange }) => Promise<MucAdminOutcome>;
	/** Who in a hosted room holds an affiliation, when the requester may see it (R9) */
	listRoomAffiliation?: (params: { roomId: string; requesterJid: string; affiliation: MucListAffiliation }) => Promise<MucAffiliationList>;
	/** Makes a moderator's new subject the hosted room's topic, telling whether Rocket.Chat accepted it (R10) */
	changeRoomSubject?: (params: { roomId: string; requesterJid: string; subject: string }) => Promise<boolean>;
	/** A hosted room's configuration, for its owner (fmn-spiral-6 managed-rooms R11) */
	roomConfiguration?: (params: { roomId: string; requesterJid: string }) => Promise<MucRoomConfigAnswer>;
	/** Changes a hosted room's settings as its owner's Rocket.Chat account (R11) */
	configureRoom?: (params: { roomId: string; requesterJid: string; change: MucRoomConfigChange }) => Promise<MucOwnerOutcome>;
	/** Deletes a hosted room as its owner's Rocket.Chat account, closing it for its occupants (R11) */
	destroyRoom?: (params: { roomId: string; requesterJid: string; reason?: string }) => Promise<MucOwnerOutcome>;
	/** Whether a remote user may ask for membership of a hosted room, and, given their form, asks its owners (fmn-spiral-6 managed-rooms R12) */
	requestMembership?: (params: { roomId: string; requesterJid: string; registration?: MucRegistration }) => Promise<MucRegistrationOutcome>;
	/** Ends a remote user's membership of a hosted room at their request (fmn-spiral-6 managed-rooms R16) */
	cancelMembership?: (params: { roomId: string; requesterJid: string }) => Promise<MucRegistrationOutcome>;
	/** Decides whether a remote occupant may join a hosted room. Default: allow as participant. */
	authorizeMucJoin?: (params: { roomId: string; occupantJid: string; nick: string; password?: string }) => Promise<MucJoinDecision>;
	/** Decides a remote occupant's message before a hosted room reflects it to anyone (security-labels R12). Default: accept. */
	authorizeMucMessage?: (params: { roomId: string; occupantJid: string; message: Element }) => Promise<MucMessageDecision>;
	/** The domains, among `domains`, that may receive a message carrying `securityLabel` (security-labels R13). Default: all. */
	authorizeLabelDelivery?: (params: { roomId: string; securityLabel: Element; domains: string[] }) => Promise<string[]>;
	/**
	 * The labels a remote server may use, in a hosted room when `roomId` is given, otherwise on this server; none when it
	 * has no catalog to give (security-labels R19). Default: no catalog.
	 */
	labelCatalog?: (params: { roomId?: string; requesterDomain: string }) => Promise<LabelCatalog | undefined>;
	/** The active human users of this server a remote search finds, at most `limit` (fmn-spiral-6 remote-rooms R7). Default: none. */
	searchUsers?: (params: { query: UserSearchQuery; requesterJid: string; limit: number }) => Promise<UserSearchHit[]>;
};

/** An XEP-0258 catalog: the labels to offer, each with the path that names it and whether it is the default */
export type LabelCatalog = {
	name?: string;
	desc?: string;
	/** Whether only the catalog's labels may be used */
	restrict: boolean;
	items: Array<{ selector: string; default: boolean; securityLabel: Element }>;
};

export const XMPP_SERVER_DEFAULTS = {
	port: 5269,
	bindAddress: '0.0.0.0',
	requireTls: true,
	dialbackEnabled: true,
	saslExternalEnabled: true,
	mucSubdomain: 'conference',
	pubsubSubdomain: 'pubsub',
	maxStanzaSize: DEFAULT_MAX_STANZA_SIZE,
	connectTimeoutMs: 15_000,
	idleTimeoutMs: 10 * 60_000,
	inboundAuthTimeoutMs: 60_000,
	outboundQueueLimit: 256,
	maxConcurrentDialbackVerifications: 64,
	mucDecisionTimeoutMs: 10_000,
	iqTimeoutMs: 30_000,
	tlsProfile: 'default',
	roomAdministration: false,
} as const;

/** Inbound: advertise STARTTLS as required. Outbound: abort if the peer lacks STARTTLS. */
type TlsRequirement = { requireTls?: true; tls: TlsConfig } | { requireTls: false; tls?: TlsConfig };

/** An option left out takes its value from {@link XMPP_SERVER_DEFAULTS}. */
export type XMPPServerConfig = TlsRequirement & {
	/** The XMPP domain this server serves, e.g. `chat.example.com`. */
	domain: string;
	/** S2S listen port. */
	port?: number;
	bindAddress?: string;
	dialbackEnabled?: boolean;
	/** An ephemeral random secret is generated when omitted. */
	dialbackSecret?: string;
	/** Keeps hosted rooms' occupant ids (XEP-0421) the same across restarts; an ephemeral random secret when omitted. */
	occupantIdSecret?: string;
	/** Offer/attempt SASL EXTERNAL when TLS material is available. */
	saslExternalEnabled?: boolean;
	/** Hosted MUC service subdomain. */
	mucSubdomain?: string;
	/** Subdomain of the pub-sub service that carries forms (fmn-spiral-6 pubsub-forms R1). */
	pubsubSubdomain?: string;
	/** When set, only these remote domains may federate. */
	allowedDomains?: string[];
	deniedDomains?: string[];
	maxStanzaSize?: number;
	connectTimeoutMs?: number;
	/** Outbound sessions idle longer than this are closed. */
	idleTimeoutMs?: number;
	/** Inbound connections that authenticate no domain within this time are closed. */
	inboundAuthTimeoutMs?: number;
	/** Max stanzas queued per remote domain while connecting. */
	outboundQueueLimit?: number;
	/** Dialback verifications running at once across the server; a request past it gets the error verdict. */
	maxConcurrentDialbackVerifications?: number;
	delegates?: MucDelegates;
	/** Whether security labels are on: advertised in disco#info and carried on reflected messages. Default: never. */
	securityLabelsOn?: () => boolean;
	/** Whether remote servers may search this server's users, advertised in the domain's disco#info (fmn-spiral-6 remote-rooms R7). Default: never. */
	userSearchOn?: () => boolean;
	/** Whether the pub-sub service publishes forms; while off every request to it is refused (fmn-spiral-6 pubsub-forms R1). Default: never. */
	formsOn?: () => boolean;
	/** How long a hosted room waits for a decision on a message before refusing it. */
	mucDecisionTimeoutMs?: number;
	/** How long a request IQ this server sends waits for its answer. */
	iqTimeoutMs?: number;
	/** How strictly links are secured; `fmn-spiral-6` limits TLS 1.2 suites, requires trusted peer certificates and caps session age. */
	tlsProfile?: TlsProfile;
	/** Sessions older than this are closed and reopened on demand; 0 never closes them. Default: 48 h under the FMN profile, else 0. */
	maxSessionAgeMs?: number;
	/** Whether the FMN profile asks each peer certificate's OCSP responder if it was revoked (fmn-spiral-6 transport-security R7). Default: yes. */
	ocsp?: boolean;
	/** Whether remote users may administer hosted rooms from their clients (fmn-spiral-6 managed-rooms R9 to R11). Default: no. */
	roomAdministration?: boolean;
	/** What the server domain publishes about the service, as it stands when asked (fmn-spiral-6 server-info R4). Default: nothing. */
	serverInfo?: () => ServerContactInfo;
	logger?: Logger;
};

export type ResolvedXMPPServerConfig = Required<
	Omit<XMPPServerConfig, 'tls' | 'allowedDomains' | 'deniedDomains' | 'delegates' | 'securityLabelsOn' | 'logger'>
> & {
	tls?: TlsConfig;
	allowedDomains?: string[];
	deniedDomains?: string[];
	delegates: MucDelegates;
	securityLabelsOn: () => boolean;
	logger: Logger;
	mucDomain: string;
	pubsubDomain: string;
};

/** Whether `domain` is one this server serves: its own, its conference service's or its pub-sub service's */
export function isHostedDomain(config: Pick<ResolvedXMPPServerConfig, 'domain' | 'mucDomain' | 'pubsubDomain'>, domain: string): boolean {
	return domain === config.domain || domain === config.mucDomain || domain === config.pubsubDomain;
}

/** The profile's own settings, refusing a profile the rest of the configuration cannot meet. */
function resolveTlsProfile(
	config: XMPPServerConfig,
	requireTls: boolean,
): Pick<ResolvedXMPPServerConfig, 'tlsProfile' | 'maxSessionAgeMs' | 'ocsp'> {
	const tlsProfile = config.tlsProfile ?? XMPP_SERVER_DEFAULTS.tlsProfile;
	if (tlsProfile === 'fmn-spiral-6' && (!requireTls || !config.tls)) {
		throw new Error('The fmn-spiral-6 TLS profile requires TLS');
	}
	return {
		tlsProfile,
		maxSessionAgeMs: config.maxSessionAgeMs ?? (tlsProfile === 'fmn-spiral-6' ? FMN_MAX_SESSION_AGE_MS : 0),
		ocsp: tlsProfile === 'fmn-spiral-6' && (config.ocsp ?? true),
	};
}

/** Where the forms service answers and whether it publishes forms (fmn-spiral-6 pubsub-forms R1) */
function resolvePubsubService(
	config: XMPPServerConfig,
	domain: string,
): Pick<ResolvedXMPPServerConfig, 'pubsubSubdomain' | 'pubsubDomain' | 'formsOn'> {
	const pubsubSubdomain = config.pubsubSubdomain?.trim() || XMPP_SERVER_DEFAULTS.pubsubSubdomain;
	return {
		pubsubSubdomain,
		pubsubDomain: normalizeDomain(`${pubsubSubdomain}.${domain}`),
		formsOn: config.formsOn ?? (() => false),
	};
}

export function resolveConfig(config: XMPPServerConfig): ResolvedXMPPServerConfig {
	const domain = normalizeDomain(config.domain);
	const mucSubdomain = config.mucSubdomain?.trim() || XMPP_SERVER_DEFAULTS.mucSubdomain;
	const requireTls = config.requireTls ?? XMPP_SERVER_DEFAULTS.requireTls;

	if (requireTls && !config.tls) {
		throw new Error('TLS material is required unless requireTls is explicitly disabled');
	}

	return {
		domain,
		port: config.port ?? XMPP_SERVER_DEFAULTS.port,
		bindAddress: config.bindAddress ?? XMPP_SERVER_DEFAULTS.bindAddress,
		tls: config.tls,
		requireTls,
		dialbackEnabled: config.dialbackEnabled ?? XMPP_SERVER_DEFAULTS.dialbackEnabled,
		dialbackSecret: config.dialbackSecret || crypto.randomBytes(32).toString('hex'),
		occupantIdSecret: config.occupantIdSecret || crypto.randomBytes(32).toString('hex'),
		saslExternalEnabled: (config.saslExternalEnabled ?? XMPP_SERVER_DEFAULTS.saslExternalEnabled) && !!config.tls,
		mucSubdomain,
		mucDomain: normalizeDomain(`${mucSubdomain}.${domain}`),
		...resolvePubsubService(config, domain),
		allowedDomains: config.allowedDomains?.length ? config.allowedDomains : undefined,
		deniedDomains: config.deniedDomains?.length ? config.deniedDomains : undefined,
		maxStanzaSize: config.maxStanzaSize ?? XMPP_SERVER_DEFAULTS.maxStanzaSize,
		connectTimeoutMs: config.connectTimeoutMs ?? XMPP_SERVER_DEFAULTS.connectTimeoutMs,
		idleTimeoutMs: config.idleTimeoutMs ?? XMPP_SERVER_DEFAULTS.idleTimeoutMs,
		inboundAuthTimeoutMs: config.inboundAuthTimeoutMs ?? XMPP_SERVER_DEFAULTS.inboundAuthTimeoutMs,
		outboundQueueLimit: config.outboundQueueLimit ?? XMPP_SERVER_DEFAULTS.outboundQueueLimit,
		maxConcurrentDialbackVerifications:
			config.maxConcurrentDialbackVerifications ?? XMPP_SERVER_DEFAULTS.maxConcurrentDialbackVerifications,
		delegates: config.delegates ?? {},
		roomAdministration: config.roomAdministration ?? XMPP_SERVER_DEFAULTS.roomAdministration,
		securityLabelsOn: config.securityLabelsOn ?? (() => false),
		userSearchOn: config.userSearchOn ?? (() => false),
		serverInfo: config.serverInfo ?? (() => ({})),
		mucDecisionTimeoutMs: config.mucDecisionTimeoutMs ?? XMPP_SERVER_DEFAULTS.mucDecisionTimeoutMs,
		iqTimeoutMs: config.iqTimeoutMs ?? XMPP_SERVER_DEFAULTS.iqTimeoutMs,
		...resolveTlsProfile(config, requireTls),
		logger: config.logger ?? pino({ name: 'xmpp-server' }),
	};
}
