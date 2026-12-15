import type net from 'node:net';
import tls from 'node:tls';

import { Emitter } from '@rocket.chat/emitter';
import { escapeXML } from 'ltx';
import type Element from 'ltx/lib/Element';

import type { Logger } from '../logger';
import { StanzaParser } from '../xml/StanzaParser';
import { NS_DIALBACK, NS_SERVER, NS_STREAMS, NS_STREAM_ERRORS } from '../xml/namespaces';

const TLS_HANDSHAKE_TIMEOUT_MS = 10000;
const GRACEFUL_CLOSE_TIMEOUT_MS = 2000;

export type XmppStreamEvents = {
	streamStart: Element;
	stanza: Element;
	closed: { error?: Error };
};

/** Direction-agnostic stream mechanics: header exchange, stanza framing, STARTTLS upgrade, graceful close. */
export class XmppStream extends Emitter<XmppStreamEvents> {
	private socket: net.Socket | tls.TLSSocket;

	private parser: StanzaParser;

	private closedEmitted = false;

	private stapledOcsp: Buffer | undefined;

	private readonly maxStanzaSize?: number;

	private readonly logger: Logger;

	constructor(socket: net.Socket | tls.TLSSocket, opts: { maxStanzaSize?: number; logger: Logger }) {
		super();
		this.socket = socket;
		this.maxStanzaSize = opts.maxStanzaSize;
		this.logger = opts.logger;
		this.parser = this.createParser();
		this.attachSocket(socket);
	}

	private createParser(): StanzaParser {
		const parser = new StanzaParser({ maxStanzaSize: this.maxStanzaSize });
		parser.on('streamStart', (el) => this.emit('streamStart', el));
		parser.on('stanza', (el) => this.emit('stanza', el));
		parser.on('streamEnd', () => {
			void this.close();
		});
		parser.on('error', (error) => {
			this.logger.debug({ err: error }, 'XML stream error');
			void this.close({ condition: 'not-well-formed' });
		});
		return parser;
	}

	private attachSocket(socket: net.Socket | tls.TLSSocket): void {
		socket.on('data', (data: Buffer) => this.parser.write(data));
		socket.on('error', (error: Error) => {
			this.destroy(error);
		});
		socket.on('close', () => {
			this.destroy();
		});
	}

	private detachSocket(socket: net.Socket | tls.TLSSocket): void {
		socket.removeAllListeners('data');
		socket.removeAllListeners('error');
		socket.removeAllListeners('close');
	}

	/** Writes the XML declaration and the opening `<stream:stream>` tag. */
	openStream(attrs: { from?: string; to?: string; id?: string }): void {
		const parts = [
			`<?xml version='1.0'?>`,
			`<stream:stream xmlns='${NS_SERVER}' xmlns:db='${NS_DIALBACK}' xmlns:stream='${NS_STREAMS}' version='1.0'`,
		];
		for (const [name, value] of Object.entries(attrs)) {
			if (value) {
				parts.push(` ${name}='${escapeXML(value)}'`);
			}
		}
		parts.push('>');
		this.sendRaw(parts.join(''));
	}

	send(el: Element): void {
		this.sendRaw(el.toString());
	}

	sendRaw(xml: string): void {
		if (this.socket.destroyed || !this.socket.writable) {
			return;
		}
		this.socket.write(xml);
	}

	/**
	 * Upgrades the underlying socket to TLS. The caller must have sent/received
	 * `<proceed/>` already. Rejects (and destroys the socket) when the TLS material
	 * cannot be loaded or the handshake fails or times out.
	 */
	upgradeToTls(options: tls.TlsOptions & { isServer: boolean; servername?: string }): Promise<tls.TLSSocket> {
		const rawSocket = this.socket;
		this.detachSocket(rawSocket);

		return new Promise((resolve, reject) => {
			const fail = (error: unknown) => {
				clearTimeout(timeout);
				rawSocket.destroy();
				reject(error instanceof Error ? error : new Error(String(error)));
			};
			const secured = (tlsSocket: tls.TLSSocket) => {
				clearTimeout(timeout);
				this.socket = tlsSocket;
				this.attachSocket(tlsSocket);
				resolve(tlsSocket);
			};
			const timeout = setTimeout(() => fail(new Error('TLS handshake timeout')), TLS_HANDSHAKE_TIMEOUT_MS);

			try {
				if (options.isServer) {
					// A socket accepted through a TLS server is the only kind whose peer certificate Node verifies
					const server = tls.createServer({
						cert: options.cert,
						key: options.key,
						ca: options.ca,
						minVersion: options.minVersion,
						ciphers: options.ciphers,
						crl: options.crl,
						requestCert: true,
						rejectUnauthorized: false,
					});
					server.once('secureConnection', secured);
					server.once('tlsClientError', fail);
					server.emit('connection', rawSocket);
					return;
				}

				const tlsSocket = tls.connect({
					socket: rawSocket,
					servername: options.servername,
					cert: options.cert,
					key: options.key,
					ca: options.ca,
					minVersion: options.minVersion,
					ciphers: options.ciphers,
					crl: options.crl,
					requestOCSP: options.requestOCSP,
					rejectUnauthorized: false,
				});
				tlsSocket.once('OCSPResponse', (response: Buffer) => {
					this.stapledOcsp = response?.length ? response : undefined;
				});
				tlsSocket.once('secureConnect', () => secured(tlsSocket));
				tlsSocket.once('error', fail);
			} catch (error) {
				fail(error);
			}
		});
	}

	restart(): void {
		this.parser.reset();
	}

	get isSecure(): boolean {
		return this.socket instanceof tls.TLSSocket && this.socket.encrypted === true;
	}

	get peerCertificate(): tls.PeerCertificate | undefined {
		if (!(this.socket instanceof tls.TLSSocket)) {
			return undefined;
		}
		const cert = this.socket.getPeerCertificate(false);
		return cert && Object.keys(cert).length > 0 ? cert : undefined;
	}

	get tlsSocket(): tls.TLSSocket | undefined {
		return this.socket instanceof tls.TLSSocket ? this.socket : undefined;
	}

	/** The OCSP response the peer stapled to its certificate when asked to (fmn-spiral-6 transport-security R9) */
	get stapledOcspResponse(): Buffer | undefined {
		return this.stapledOcsp;
	}

	get remoteAddress(): string | undefined {
		return this.socket.remoteAddress;
	}

	/** Sends an optional stream error and `</stream:stream>`, then destroys the socket after a bounded wait. */
	close(streamError?: { condition: string; text?: string }): Promise<void> {
		return new Promise((resolve) => {
			if (this.socket.destroyed) {
				this.destroy();
				return resolve();
			}

			if (streamError) {
				const text = streamError.text ? `<text xmlns='${NS_STREAM_ERRORS}'>${escapeXML(streamError.text)}</text>` : '';
				this.sendRaw(`<stream:error><${streamError.condition} xmlns='${NS_STREAM_ERRORS}'/>${text}</stream:error>`);
			}
			this.sendRaw('</stream:stream>');

			const timeout = setTimeout(() => {
				this.destroy();
				resolve();
			}, GRACEFUL_CLOSE_TIMEOUT_MS);
			timeout.unref();

			this.socket.once('close', () => {
				clearTimeout(timeout);
				this.destroy();
				resolve();
			});
			this.socket.end();
		});
	}

	destroy(error?: Error): void {
		if (!this.socket.destroyed) {
			this.socket.destroy();
		}
		if (!this.closedEmitted) {
			this.closedEmitted = true;
			this.emit('closed', { error });
		}
	}
}
