import net from 'node:net';

import type { Emitter } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element';

import { isHostedDomain } from '../config';
import type { ResolvedXMPPServerConfig } from '../config';
import { ConnectionFailedError, DomainNotAllowedError, InvalidJidError, QueueOverflowError } from '../errors';
import type { ConnectionStatus, XMPPServerEventMap } from '../events';
import { Backoff } from './backoff';
import type { DialbackVerdict } from './dialback';
import { verifyDialbackKey } from './dialback';
import type { XmppDnsResolver } from './dnsResolver';
import { OcspChecker } from './ocsp';
import { PeerRevocationCheck } from './revocation';
import { isDomainAllowed, normalizeDomain } from '../jid/normalize';
import type { Logger } from '../logger';
import { InboundSession } from '../stream/InboundSession';
import { OutboundSession } from '../stream/OutboundSession';

const MAX_CONSECUTIVE_FAILURES = 3;
const IDLE_REAP_INTERVAL_MS = 60000;

type QueuedStanza = { el: Element; resolve: () => void; reject: (error: Error) => void };

type DomainRoute = {
	/** Local origin domain of this route — dialback authenticates (origin, target) pairs. */
	localDomain: string;
	targetDomain: string;
	session?: OutboundSession;
	connecting: boolean;
	queue: QueuedStanza[];
	backoff: Backoff;
	/** Connection attempts that failed since the last one that succeeded. */
	failures: number;
	reconnectTimer?: NodeJS.Timeout;
	lastActivity: number;
	status: ConnectionStatus;
};

export type S2SManagerDeps = {
	config: ResolvedXMPPServerConfig;
	logger: Logger;
	resolver: XmppDnsResolver;
	/** Asks OCSP responders about peer certificates under the FMN Spiral 6 profile; the default suits production. */
	ocspChecker?: OcspChecker;
	events: Emitter<XMPPServerEventMap>;
	/** Delivery target for authenticated inbound stanzas. */
	onStanza: (stanza: Element, meta: { authenticatedFromDomains: Set<string> }) => void;
};

/**
 * The S2S hub: owns the TCP listener, the per-domain outbound routes
 * (connection reuse, bounded queueing, backoff) and both sides of dialback.
 */
export class S2SManager {
	private server: net.Server | undefined;

	private readonly inboundSessions = new Set<InboundSession>();

	private readonly routes = new Map<string, DomainRoute>();

	private dialbackVerificationsInFlight = 0;

	private reapTimer: NodeJS.Timeout | undefined;

	private stopped = true;

	private readonly logger: Logger;

	private readonly revocation: PeerRevocationCheck | undefined;

	constructor(private readonly deps: S2SManagerDeps) {
		this.logger = deps.logger.child({ component: 's2s' });
		const { ocsp, tls } = deps.config;
		const revocationList = [tls?.crl ?? []].flat().some((list) => list.length > 0);
		this.revocation = ocsp ? new PeerRevocationCheck(deps.ocspChecker ?? new OcspChecker(), revocationList, this.logger) : undefined;
	}

	async startListener(): Promise<void> {
		const { config } = this.deps;
		this.stopped = false;

		await new Promise<void>((resolve, reject) => {
			const server = net.createServer((socket) => this.acceptInbound(socket));
			server.once('error', reject);
			server.listen(config.port, config.bindAddress, () => {
				server.removeListener('error', reject);
				server.on('error', (error: Error) => {
					this.deps.events.emit('error', { scope: 'internal', error });
				});
				this.server = server;
				resolve();
			});
		});

		this.reapTimer = setInterval(() => this.reapIdleRoutes(), IDLE_REAP_INTERVAL_MS);
		this.reapTimer.unref();
	}

	get listeningPort(): number | undefined {
		const address = this.server?.address();
		return typeof address === 'object' && address ? address.port : undefined;
	}

	async stopAll(): Promise<void> {
		this.stopped = true;

		if (this.reapTimer) {
			clearInterval(this.reapTimer);
			this.reapTimer = undefined;
		}

		const listenerClosed = this.server
			? new Promise<void>((resolve) => {
					this.server?.close(() => resolve());
				})
			: Promise.resolve();
		this.server = undefined;

		for (const route of this.routes.values()) {
			if (route.reconnectTimer) {
				clearTimeout(route.reconnectTimer);
			}
			for (const queued of route.queue) {
				queued.reject(new ConnectionFailedError('*', new Error('Server stopping')));
			}
			route.queue = [];
			route.session?.destroy();
		}
		this.routes.clear();

		await Promise.all([...this.inboundSessions].map((session) => session.close()));
		this.inboundSessions.clear();

		await listenerClosed;
	}

	getConnectionStatus(domain: string): ConnectionStatus {
		try {
			const target = normalizeDomain(domain);
			const statuses = [...this.routes.values()].filter((route) => route.targetDomain === target).map((route) => route.status);
			if (statuses.includes('connected')) {
				return 'connected';
			}
			if (statuses.includes('connecting')) {
				return 'connecting';
			}
			if (statuses.includes('failed')) {
				return 'failed';
			}
			return 'disconnected';
		} catch {
			return 'disconnected';
		}
	}

	/** Routes a stanza to the remote domain in its `to` attribute, connecting on demand. */
	async sendStanza(el: Element): Promise<void> {
		const { to, from } = el.attrs;
		if (!to || !from) {
			throw new InvalidJidError('(missing to/from attribute)');
		}

		const domain = normalizeDomain(to.split('/')[0].split('@').pop() as string);
		const localDomain = normalizeDomain(from.split('/')[0].split('@').pop() as string);
		const { config } = this.deps;

		if (isHostedDomain(config, domain)) {
			throw new InvalidJidError(`Stanza addressed to the local domain: ${to}`);
		}

		if (!isHostedDomain(config, localDomain)) {
			throw new InvalidJidError(`Stanza not originated by the local domain: ${from}`);
		}

		if (!isDomainAllowed(domain, config.allowedDomains, config.deniedDomains)) {
			throw new DomainNotAllowedError(domain);
		}

		const route = this.getRoute(localDomain, domain);
		route.lastActivity = Date.now();

		if (route.session?.isReady) {
			route.session.send(el);
			return;
		}

		if (route.queue.length >= config.outboundQueueLimit) {
			const overflow = new QueueOverflowError(domain);
			this.deps.events.emit('error', { scope: 'internal', domain, error: overflow });
			throw overflow;
		}

		const queued = new Promise<void>((resolve, reject) => {
			route.queue.push({ el, resolve, reject });
		});

		this.ensureConnection(route);
		return queued;
	}

	private getRoute(localDomain: string, targetDomain: string): DomainRoute {
		const key = `${localDomain} ${targetDomain}`;
		let route = this.routes.get(key);
		if (!route) {
			route = {
				localDomain,
				targetDomain,
				connecting: false,
				queue: [],
				backoff: new Backoff(),
				failures: 0,
				lastActivity: Date.now(),
				status: 'disconnected',
			};
			this.routes.set(key, route);
		}
		return route;
	}

	private ensureConnection(route: DomainRoute): void {
		if (this.stopped || route.connecting || route.session?.isReady || route.reconnectTimer) {
			return;
		}

		const domain = route.targetDomain;
		route.connecting = true;
		route.status = 'connecting';

		const session = new OutboundSession({
			config: this.deps.config,
			logger: this.logger,
			localDomain: route.localDomain,
			targetDomain: domain,
			resolver: this.deps.resolver,
			answerDialbackVerify: (req) => this.answerDialbackVerify(req),
			onPeerRejected: (rejection) => this.deps.events.emit('tls.peerRejected', { ...rejection, domain, direction: 'outbound' }),
			revocation: this.revocation,
			onClosed: (error) => {
				if (route.session !== session) {
					return;
				}
				route.session = undefined;
				if (route.status === 'connected') {
					route.status = 'disconnected';
					this.deps.events.emit('connection.lost', { domain, direction: 'outbound', error });
				}
				if (route.queue.length > 0) {
					this.scheduleReconnect(route);
				}
			},
		});

		session
			.connect()
			.then(() => {
				route.connecting = false;
				route.session = session;
				route.status = 'connected';
				route.backoff.reset();
				route.failures = 0;
				this.deps.events.emit('connection.established', {
					domain,
					direction: 'outbound',
					tls: session.isSecure,
					authMethod: session.authMethod ?? 'dialback',
				});
				this.flushQueue(route);
			})
			.catch((error: Error) => {
				route.connecting = false;
				route.failures += 1;
				session.destroy();
				this.logger.warn({ err: error, domain }, 'Outbound connection failed');
				this.scheduleReconnect(route, error);
			});
	}

	private scheduleReconnect(route: DomainRoute, error?: Error): void {
		if (this.stopped || route.reconnectTimer) {
			return;
		}

		const domain = route.targetDomain;
		if (route.failures >= MAX_CONSECUTIVE_FAILURES) {
			route.status = 'failed';
			const failure = error ?? new ConnectionFailedError(domain);
			this.deps.events.emit('connection.failed', { domain, attempts: route.failures, error: failure });
			for (const queued of route.queue) {
				queued.reject(failure);
			}
			route.queue = [];
			route.backoff.reset();
			route.failures = 0;
			return;
		}

		const delay = route.backoff.nextDelayMs();
		route.status = 'connecting';
		route.reconnectTimer = setTimeout(() => {
			route.reconnectTimer = undefined;
			if (route.queue.length > 0) {
				this.ensureConnection(route);
			} else {
				route.status = 'disconnected';
			}
		}, delay);
		route.reconnectTimer.unref();
	}

	private flushQueue(route: DomainRoute): void {
		const { session } = route;
		if (!session?.isReady) {
			return;
		}

		const { queue } = route;
		route.queue = [];
		for (const queued of queue) {
			try {
				session.send(queued.el);
				queued.resolve();
			} catch (error) {
				queued.reject(error instanceof Error ? error : new ConnectionFailedError(route.targetDomain));
			}
		}
		route.lastActivity = Date.now();
	}

	private acceptInbound(socket: net.Socket): void {
		const session = new InboundSession(socket, {
			config: this.deps.config,
			logger: this.logger,
			requestDialbackVerification: (req) => this.requestDialbackVerification(req),
			answerDialbackVerify: (req) => this.answerDialbackVerify(req),
			onDomainAuthenticated: (inbound, domain, authMethod) => {
				this.deps.events.emit('connection.established', { domain, direction: 'inbound', tls: inbound.isSecure, authMethod });
			},
			onStanza: (stanza, inbound) => {
				this.deps.onStanza(stanza, { authenticatedFromDomains: inbound.authenticatedFromDomains });
			},
			onPeerRejected: (rejection) => this.deps.events.emit('tls.peerRejected', { ...rejection, direction: 'inbound' }),
			revocation: this.revocation,
			onClosed: (inbound, error) => {
				this.inboundSessions.delete(inbound);
				for (const domain of inbound.authenticatedFromDomains) {
					this.deps.events.emit('connection.lost', { domain, direction: 'inbound', error });
				}
			},
		});
		this.inboundSessions.add(session);
	}

	/**
	 * Receiving-server side of dialback: dial the CLAIMED domain via DNS (never
	 * the source connection) on a dedicated verify connection and ask it to
	 * validate the key.
	 */
	private async requestDialbackVerification(req: {
		receivingDomain: string;
		originatingDomain: string;
		streamId: string;
		key: string;
	}): Promise<DialbackVerdict> {
		const limit = this.deps.config.maxConcurrentDialbackVerifications;
		if (this.dialbackVerificationsInFlight >= limit) {
			this.logger.warn({ domain: req.originatingDomain, limit }, 'Too many dialback verifications running');
			return 'error';
		}

		const session = new OutboundSession({
			config: this.deps.config,
			logger: this.logger,
			// The db:verify `from` must be the domain the db:result was addressed to
			localDomain: req.receivingDomain,
			targetDomain: req.originatingDomain,
			resolver: this.deps.resolver,
			onPeerRejected: (rejection) =>
				this.deps.events.emit('tls.peerRejected', { ...rejection, domain: req.originatingDomain, direction: 'outbound' }),
			revocation: this.revocation,
		});

		this.dialbackVerificationsInFlight += 1;
		try {
			return await session.verifyDialback({ originatingStreamId: req.streamId, key: req.key });
		} finally {
			this.dialbackVerificationsInFlight -= 1;
		}
	}

	/** Authoritative-server side of dialback: only keys derived from our own secret are valid. */
	private answerDialbackVerify(req: {
		receivingDomain: string;
		originatingDomain: string;
		streamId: string;
		key: string;
	}): 'valid' | 'invalid' {
		const { config } = this.deps;

		try {
			const originatingDomain = normalizeDomain(req.originatingDomain);
			// We issue keys as the server domain and as each of its services' domains
			if (!isHostedDomain(config, originatingDomain)) {
				return 'invalid';
			}
			return verifyDialbackKey(config.dialbackSecret, normalizeDomain(req.receivingDomain), originatingDomain, req.streamId, req.key)
				? 'valid'
				: 'invalid';
		} catch {
			return 'invalid';
		}
	}

	private reapIdleRoutes(): void {
		const now = Date.now();
		for (const [key, route] of this.routes) {
			if (route.queue.length > 0 || route.connecting || route.reconnectTimer) {
				continue;
			}
			if (now - route.lastActivity < this.deps.config.idleTimeoutMs) {
				continue;
			}
			route.session?.destroy();
			this.routes.delete(key);
			this.logger.debug({ domain: route.targetDomain }, 'Closed idle outbound route');
		}
	}
}
