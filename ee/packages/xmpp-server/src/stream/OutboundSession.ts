import net from 'node:net';

import type Element from 'ltx/lib/Element';

import type { ResolvedXMPPServerConfig } from '../config';
import { ConnectionFailedError } from '../errors';
import type { XMPPServerEventMap } from '../events';
import type { Logger } from '../logger';
import { XmppStream } from './XmppStream';
import type { DialbackVerdict } from '../s2s/dialback';
import { generateDialbackKey } from '../s2s/dialback';
import type { XmppDnsResolver } from '../s2s/dnsResolver';
import type { PeerRevocationCheck } from '../s2s/revocation';
import { peerCertificateProblem } from '../s2s/saslExternal';
import { requiresTrustedPeer, tlsSecurityOptions } from '../s2s/tlsProfile';
import { xml } from '../xml/build';
import { NS_DIALBACK, NS_SASL, NS_STREAMS, NS_TLS } from '../xml/namespaces';
import { resolveElement } from '../xml/resolve';

const NEGOTIATION_STEP_TIMEOUT_MS = 30000;

const MAX_PENDING_NEGOTIATION_ELEMENTS = 4;

export type OutboundSessionOptions = {
	config: ResolvedXMPPServerConfig;
	logger: Logger;
	/** Normalized local origin domain — the server domain or the MUC service domain. */
	localDomain: string;
	/** Normalized remote domain. */
	targetDomain: string;
	resolver: XmppDnsResolver;
	answerDialbackVerify?: (req: {
		receivingDomain: string;
		originatingDomain: string;
		streamId: string;
		key: string;
	}) => 'valid' | 'invalid';
	onClosed?: (error?: Error) => void;
	/** The peer was refused for its certificate (fmn-spiral-6 transport-security R4). */
	onPeerRejected?: (rejection: Omit<XMPPServerEventMap['tls.peerRejected'], 'domain' | 'direction'>) => void;
	/** Refuses a peer whose certificate was revoked (fmn-spiral-6 transport-security R7) */
	revocation?: PeerRevocationCheck;
};

type Waiter = {
	predicate: (stanza: Element, resolved: { localName: string; ns: string | undefined }) => boolean;
	resolve: (stanza: Element) => void;
	reject: (error: Error) => void;
	timer: NodeJS.Timeout;
};

/**
 * Originating-server side of one outbound S2S connection: SRV resolution,
 * STARTTLS, then SASL EXTERNAL or dialback. `authMethod` is set once ready.
 */
export class OutboundSession {
	authMethod: 'dialback' | 'sasl-external' | undefined;

	private ageTimer: NodeJS.Timeout | undefined;

	private stream: XmppStream | undefined;

	private streamHeader: Element | undefined;

	private currentStreamId: string | undefined;

	private readonly waiters = new Set<Waiter>();

	/** Negotiation stanzas that arrived before a waiter was registered (same-segment race). */
	private readonly pending: Element[] = [];

	private headerWaiters: Array<{ resolve: (header: Element) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }> = [];

	private closed = false;

	private closedError: Error | undefined;

	private readonly logger: Logger;

	constructor(private readonly options: OutboundSessionOptions) {
		this.logger = options.logger.child({ direction: 'outbound', domain: options.targetDomain });
	}

	get isReady(): boolean {
		return this.authMethod !== undefined && !this.closed;
	}

	get isSecure(): boolean {
		return this.stream?.isSecure ?? false;
	}

	send(el: Element): void {
		if (!this.stream) {
			throw new ConnectionFailedError(this.options.targetDomain);
		}
		this.stream.send(el);
	}

	async close(): Promise<void> {
		await this.stream?.close();
		this.markClosed();
	}

	/** Drops the connection at once, unless it is already gone or closing on its own. */
	destroy(): void {
		if (!this.closed) {
			this.stream?.destroy();
		}
		this.markClosed();
	}

	/** Full connection establishment for stanza traffic; resolves once authenticated. */
	async connect(): Promise<void> {
		const { config } = this.options;
		const features = await this.establishStream();

		if (config.saslExternalEnabled && config.tls && this.stream?.isSecure && this.offersSaslExternal(features)) {
			try {
				await this.authenticateSaslExternal();
				this.markAuthenticated('sasl-external');
				return;
			} catch (error) {
				this.logger.debug({ err: error }, 'SASL EXTERNAL failed, falling back to dialback');
			}
		}

		if (!config.dialbackEnabled) {
			throw new ConnectionFailedError(this.options.targetDomain, new Error('No usable authentication mechanism'));
		}

		await this.authenticateDialback();
		this.markAuthenticated('dialback');
	}

	/** Negotiation is over: nothing the peer sent unasked can be taken by a step any more. */
	private markAuthenticated(method: 'dialback' | 'sasl-external'): void {
		this.assertOpen();
		this.pending.length = 0;
		this.authMethod = method;
		const { maxSessionAgeMs } = this.options.config;
		if (maxSessionAgeMs > 0) {
			this.ageTimer = setTimeout(() => void this.close(), maxSessionAgeMs);
			this.ageTimer.unref();
		}
	}

	/**
	 * One-shot verify-mode connection (receiving-server side of dialback):
	 * establishes a stream to the claimed authoritative server, sends db:verify
	 * and resolves with the verdict.
	 */
	async verifyDialback(req: { originatingStreamId: string; key: string }): Promise<DialbackVerdict> {
		try {
			await this.establishStream();

			this.send(xml('db:verify', { from: this.options.localDomain, to: this.options.targetDomain, id: req.originatingStreamId }, req.key));

			const answer = await this.waitForStanza(
				(stanza, { localName, ns }) =>
					ns === NS_DIALBACK && localName === 'verify' && !!stanza.attrs.type && stanza.attrs.id === req.originatingStreamId,
			);
			this.assertOpen();

			return answer.attrs.type === 'valid' || answer.attrs.type === 'invalid' ? answer.attrs.type : 'error';
		} catch (error) {
			this.logger.debug({ err: error }, 'Dialback verify connection failed');
			return 'error';
		} finally {
			await this.close();
		}
	}

	/** Resolves with the features of the stream that authentication runs on. */
	private async establishStream(): Promise<Element> {
		const { config } = this.options;

		const socket = await this.connectSocket();
		this.stream = new XmppStream(socket, { maxStanzaSize: config.maxStanzaSize, logger: this.logger });
		this.stream.on('streamStart', (header) => {
			this.streamHeader = header;
			this.currentStreamId = header.attrs.id;
			const waiters = this.headerWaiters;
			this.headerWaiters = [];
			for (const waiter of waiters) {
				clearTimeout(waiter.timer);
				waiter.resolve(header);
			}
		});
		this.stream.on('stanza', (stanza) => this.dispatchStanza(stanza));
		this.stream.on('closed', ({ error }) => this.markClosed(error));

		this.stream.openStream({ from: this.options.localDomain, to: this.options.targetDomain });
		await this.waitForStreamStart();
		let features = await this.waitForFeatures();

		const starttls = features.getChild('starttls', NS_TLS);
		if (starttls && config.tls) {
			this.send(xml('starttls', { xmlns: NS_TLS }));
			await this.waitForStanza((_stanza, { localName, ns }) => ns === NS_TLS && (localName === 'proceed' || localName === 'failure')).then(
				(answer) => {
					if (answer.name.endsWith('failure')) {
						throw new ConnectionFailedError(this.options.targetDomain, new Error('Peer refused STARTTLS'));
					}
				},
			);

			await this.stream.upgradeToTls({
				isServer: false,
				servername: this.options.targetDomain,
				cert: config.tls.cert,
				key: config.tls.key,
				ca: config.tls.ca,
				requestOCSP: !!this.options.revocation,
				...tlsSecurityOptions(config),
			});
			this.refuseUntrustedPeer();
			await this.refuseRevokedPeer();
			this.stream.restart();
			this.pending.length = 0;
			this.stream.openStream({ from: this.options.localDomain, to: this.options.targetDomain });
			await this.waitForStreamStart();
			features = await this.waitForFeatures();
		} else if (config.requireTls || requiresTrustedPeer(config)) {
			if (requiresTrustedPeer(config)) {
				this.options.onPeerRejected?.({ reason: 'no-tls' });
			}
			throw new ConnectionFailedError(this.options.targetDomain, new Error('Peer does not offer STARTTLS'));
		}

		return features;
	}

	/** Under a profile that asks for it, ends the connection unless the peer's certificate proves its domain. */
	private refuseUntrustedPeer(): void {
		const { tlsSocket } = this.stream ?? {};
		if (!requiresTrustedPeer(this.options.config) || !tlsSocket) {
			return;
		}
		const reason = peerCertificateProblem(tlsSocket, this.options.targetDomain);
		if (reason) {
			const detail = tlsSocket.authorizationError ? String(tlsSocket.authorizationError) : undefined;
			this.options.onPeerRejected?.({ reason, ...(detail && { detail }) });
			throw new ConnectionFailedError(this.options.targetDomain, new Error(`Peer certificate refused: ${reason}`));
		}
	}

	/** Ends the connection when the peer's certificate was revoked, or when nothing can tell whether it was (R10) */
	private async refuseRevokedPeer(): Promise<void> {
		const { tlsSocket } = this.stream ?? {};
		if (!this.options.revocation || !tlsSocket) {
			return;
		}
		const verdict = await this.options.revocation.verdict(tlsSocket, this.stream?.stapledOcspResponse);
		if (!verdict.accept) {
			this.options.onPeerRejected?.({ reason: 'untrusted-certificate', detail: verdict.detail });
			throw new ConnectionFailedError(this.options.targetDomain, new Error(`Peer certificate refused: ${verdict.detail}`));
		}
	}

	private async connectSocket(): Promise<net.Socket> {
		const { config } = this.options;
		const addresses = await this.options.resolver(this.options.targetDomain);

		let lastError: Error | undefined;
		for (const address of addresses) {
			try {
				return await new Promise<net.Socket>((resolve, reject) => {
					const socket = net.connect({ host: address.host, port: address.port });
					const timer = setTimeout(() => {
						socket.destroy();
						reject(new Error(`Connection timeout to ${address.host}:${address.port}`));
					}, config.connectTimeoutMs);

					socket.once('connect', () => {
						clearTimeout(timer);
						socket.removeAllListeners('error');
						resolve(socket);
					});
					socket.once('error', (error: Error) => {
						clearTimeout(timer);
						reject(error);
					});
				});
			} catch (error) {
				lastError = error instanceof Error ? error : new Error(String(error));
				this.logger.debug({ err: lastError, host: address.host, port: address.port }, 'Address attempt failed');
			}
		}

		throw new ConnectionFailedError(this.options.targetDomain, lastError);
	}

	private offersSaslExternal(features: Element): boolean {
		const mechanisms = features.getChild('mechanisms', NS_SASL);
		return mechanisms?.getChildren('mechanism').some((m) => m.getText().trim() === 'EXTERNAL') ?? false;
	}

	private async authenticateSaslExternal(): Promise<void> {
		this.send(xml('auth', { xmlns: NS_SASL, mechanism: 'EXTERNAL' }, Buffer.from(this.options.localDomain, 'utf8').toString('base64')));

		const answer = await this.waitForStanza(
			(_stanza, { localName, ns }) => ns === NS_SASL && (localName === 'success' || localName === 'failure'),
		);
		if (answer.name.endsWith('failure')) {
			throw new Error('SASL EXTERNAL rejected');
		}

		if (!this.stream) {
			throw new ConnectionFailedError(this.options.targetDomain);
		}
		this.stream.restart();
		this.pending.length = 0;
		this.stream.openStream({ from: this.options.localDomain, to: this.options.targetDomain });
		await this.waitForStreamStart();
		await this.waitForFeatures();
	}

	private async authenticateDialback(): Promise<void> {
		const { config } = this.options;
		const streamId = this.currentStreamId;
		if (!streamId) {
			throw new ConnectionFailedError(this.options.targetDomain, new Error('Peer sent no stream id, dialback is impossible'));
		}

		const key = generateDialbackKey(config.dialbackSecret, this.options.targetDomain, this.options.localDomain, streamId);
		this.send(xml('db:result', { from: this.options.localDomain, to: this.options.targetDomain }, key));

		const answer = await this.waitForStanza(
			(stanza, { localName, ns }) => ns === NS_DIALBACK && localName === 'result' && !!stanza.attrs.type,
		);

		if (answer.attrs.type !== 'valid') {
			throw new ConnectionFailedError(this.options.targetDomain, new Error(`Dialback rejected: ${answer.attrs.type}`));
		}
	}

	private dispatchStanza(stanza: Element): void {
		if (this.closed) {
			return;
		}

		const resolved = resolveElement(stanza, this.streamHeader);

		for (const waiter of this.waiters) {
			if (waiter.predicate(stanza, resolved)) {
				this.waiters.delete(waiter);
				clearTimeout(waiter.timer);
				waiter.resolve(stanza);
				return;
			}
		}

		// A peer may use this stream to verify keys we issued (authoritative role)
		if (resolved.ns === NS_DIALBACK && resolved.localName === 'verify' && !stanza.attrs.type && this.options.answerDialbackVerify) {
			const { from, to, id } = stanza.attrs;
			const key = stanza.getText().trim();
			if (from && to && id && key) {
				const verdict = this.options.answerDialbackVerify({ receivingDomain: from, originatingDomain: to, streamId: id, key });
				this.send(xml('db:verify', { from: to, to: from, id, type: verdict }));
			}
			return;
		}

		const isNegotiationElement =
			resolved.ns === NS_STREAMS || resolved.ns === NS_TLS || resolved.ns === NS_SASL || resolved.ns === NS_DIALBACK;
		if (isNegotiationElement && !this.authMethod) {
			if (this.pending.length >= MAX_PENDING_NEGOTIATION_ELEMENTS) {
				this.logger.warn({ limit: MAX_PENDING_NEGOTIATION_ELEMENTS }, 'Too many unrequested negotiation elements');
				void this.stream?.close({ condition: 'policy-violation' });
				this.markClosed(new ConnectionFailedError(this.options.targetDomain, new Error('Too many unrequested negotiation elements')));
				return;
			}
			this.pending.push(stanza);
			return;
		}

		this.logger.debug({ name: stanza.name }, 'Ignoring unexpected element on outbound stream');
	}

	/** An answer that arrived on a stream closed before it was acted on authenticates nothing. */
	private assertOpen(): void {
		if (this.closed) {
			throw this.closedError ?? new ConnectionFailedError(this.options.targetDomain);
		}
	}

	private waitForStreamStart(): Promise<Element> {
		return new Promise<Element>((resolve, reject) => {
			if (this.closed) {
				return reject(this.closedError ?? new ConnectionFailedError(this.options.targetDomain));
			}
			const timer = setTimeout(() => {
				this.headerWaiters = this.headerWaiters.filter((w) => w.timer !== timer);
				reject(new Error('Timed out waiting for stream header'));
			}, NEGOTIATION_STEP_TIMEOUT_MS);
			this.headerWaiters.push({ resolve, reject, timer });
		});
	}

	private waitForFeatures(): Promise<Element> {
		return this.waitForStanza((_stanza, { localName, ns }) => ns === NS_STREAMS && localName === 'features');
	}

	private waitForStanza(predicate: Waiter['predicate']): Promise<Element> {
		return new Promise<Element>((resolve, reject) => {
			if (this.closed) {
				return reject(this.closedError ?? new ConnectionFailedError(this.options.targetDomain));
			}

			const bufferedIndex = this.pending.findIndex((stanza) => predicate(stanza, resolveElement(stanza, this.streamHeader)));
			if (bufferedIndex !== -1) {
				const [stanza] = this.pending.splice(bufferedIndex, 1);
				return resolve(stanza);
			}

			const waiter: Waiter = {
				predicate,
				resolve,
				reject,
				timer: setTimeout(() => {
					this.waiters.delete(waiter);
					reject(new Error('Timed out waiting for peer response'));
				}, NEGOTIATION_STEP_TIMEOUT_MS),
			};
			this.waiters.add(waiter);
		});
	}

	private markClosed(error?: Error): void {
		if (this.closed) {
			return;
		}
		this.closed = true;
		this.closedError = error;
		this.authMethod = undefined;
		clearTimeout(this.ageTimer);

		const failure = error ?? new ConnectionFailedError(this.options.targetDomain, new Error('Stream closed'));
		for (const waiter of this.waiters) {
			clearTimeout(waiter.timer);
			waiter.reject(failure);
		}
		this.waiters.clear();
		for (const waiter of this.headerWaiters) {
			clearTimeout(waiter.timer);
			waiter.reject(failure);
		}
		this.headerWaiters = [];

		this.options.onClosed?.(error);
	}
}
