import { EventEmitter } from 'events';
import type { IncomingMessage } from 'http';

import type { ISocketConnection } from '@rocket.chat/core-typings';
import { COMPACT_WIRE_PROTOCOL, HANDSHAKE_LOGIN_ID } from '@rocket.chat/ddp-client';
import { throttle } from 'underscore';
import { v1 as uuidv1 } from 'uuid';
import type WebSocket from 'ws';

import { getClientAddress } from './clientAddress';
import type { FanOutFrames } from './codec';
import {
	SERVER_ID,
	SOCKJS_OPEN_FRAME,
	decode,
	decodeCompact,
	encodeConnected,
	encodePing,
	encodePong,
	getHandshakeToken,
	toCompactPayload,
	withoutHandshakeToken,
	wrapForSockJs,
} from './codec';
import { DDP_EVENTS, WS_ERRORS, WS_ERRORS_MESSAGES, TIMEOUT } from './constants';
import type { IPacket } from './IPacket';
import type { ConnectionLifecycle } from './lifecycle';
import type { Publication } from './Publication';
import type { Server } from './Server';

type WebSocketWithSender = { _sender: { sendFrame(frame: Buffer[], cb: (err?: Error) => void): void } };

export class Session extends EventEmitter {
	private chain = Promise.resolve();

	protected timeout: NodeJS.Timeout;

	public readonly session = uuidv1();

	public subscriptions = new Map<string, Publication>();

	public connection: ISocketConnection;

	public userId?: string;

	public userToken?: string;

	/** Whether this session speaks the compact wire its client offered in the handshake, instead of DDP. */
	public readonly compact: boolean;

	private reportActivity = throttle(() => this.lifecycle.emit('activity', this), TIMEOUT, { leading: true, trailing: false });

	constructor(
		private readonly server: Server,
		private readonly lifecycle: ConnectionLifecycle,
		public ws: WebSocket,
		public meteorClient: boolean,
		req: IncomingMessage,
	) {
		super();

		this.compact = ws.protocol === COMPACT_WIRE_PROTOCOL;

		this.connection = {
			id: this.session,
			instanceId: server.id,
			onClose: (fn): void => {
				this.on('close', fn);
			},
			clientAddress: getClientAddress(req),
			httpHeaders: withoutHandshakeToken(req.headers),
		};

		this.renewTimeout(TIMEOUT / 1000);
		this.ws.on('message', this.handler);
		this.ws.on('close', (...args) => {
			this.lifecycle.emit('disconnected', this);
			this.emit('close', ...args);
			this.subscriptions.clear();
			clearTimeout(this.timeout);
		});

		this.ws.on('error', (err) => {
			console.error('Unexpected error:', err);
			this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR, WS_ERRORS_MESSAGES.CLOSE_PROTOCOL_ERROR);
		});

		this.setMaxListeners(50);

		this.ws.on('message', () => this.renewTimeout(TIMEOUT));

		if (this.compact) {
			this.lifecycle.emit('connected', this);
			this.send(encodeConnected(this.session));
			this.loginFromHandshake(req);
			return;
		}

		this.greeting();

		this.lifecycle.emit('connected', this);

		this.once('message', ({ msg }) => {
			if (msg !== DDP_EVENTS.CONNECT) {
				return this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR, WS_ERRORS_MESSAGES.CLOSE_PROTOCOL_ERROR);
			}
			return this.send(encodeConnected(this.session));
		});

		this.send(SERVER_ID);
	}

	// Queued before any frame of the client, so everything the client sends runs logged in without waiting for this result.
	private loginFromHandshake(req: IncomingMessage): void {
		const token = getHandshakeToken(req.headers);
		if (!token) {
			return;
		}
		void this.callMethod({ msg: DDP_EVENTS.METHOD, id: HANDSHAKE_LOGIN_ID, method: 'login', params: [{ resume: token }] } as IPacket);
	}

	greeting(): void {
		if (this.meteorClient) {
			return this.ws.send(SOCKJS_OPEN_FRAME);
		}
	}

	async callMethod(packet: IPacket): Promise<void> {
		this.enqueue(() => this.server.call(this, packet));
	}

	async callSubscribe(packet: IPacket): Promise<void> {
		this.enqueue(() => this.server.subscribe(this, packet));
	}

	// A rejected task must not poison the chain, or every later message from this client would be dropped.
	private enqueue(task: () => Promise<void>): void {
		this.chain = this.chain.then(task).catch((err) => {
			console.error('Error processing DDP message:', err);
		});
	}

	process(action: string, packet: IPacket): void {
		switch (action) {
			case DDP_EVENTS.PING:
				this.pong(packet.id);
				break;
			case DDP_EVENTS.METHOD:
				if (!packet.method) {
					return this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR);
				}
				if (!packet.id) {
					return this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR);
				}
				void this.callMethod(packet);
				break;
			case DDP_EVENTS.SUBSCRIBE:
				if (!packet.name) {
					return this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR);
				}
				if (!packet.id) {
					return this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR);
				}
				void this.callSubscribe(packet);
				break;
			case DDP_EVENTS.UNSUBSCRIBE: {
				if (!packet.id) {
					return this.ws.close(WS_ERRORS.CLOSE_PROTOCOL_ERROR);
				}
				const subscription = this.subscriptions.get(packet.id);
				if (!subscription) {
					return;
				}
				subscription.stop();
				break;
			}
		}
	}

	closeTimeout = (): void => {
		this.ws.close(WS_ERRORS.TIMEOUT, WS_ERRORS_MESSAGES.TIMEOUT);
	};

	ping(id?: string): void {
		this.send(encodePing(id));
	}

	pong(id?: string): void {
		this.send(encodePong(id));
	}

	handleIdle = (): void => {
		this.ping();
		this.timeout = setTimeout(this.closeTimeout, TIMEOUT);
	};

	renewTimeout(timeout = TIMEOUT): void {
		clearTimeout(this.timeout);
		this.timeout = setTimeout(this.handleIdle, timeout);
	}

	handler = async (payload: WebSocket.Data, isBinary: boolean): Promise<void> => {
		try {
			const packet = this.compact ? decodeCompact(payload, isBinary) : decode(payload, isBinary);
			this.reportActivity();
			this.emit('message', packet);
			this.process(packet.msg, packet);
		} catch (err) {
			console.error(err);
			return this.ws.close(WS_ERRORS.UNSUPPORTED_DATA, WS_ERRORS_MESSAGES.UNSUPPORTED_DATA);
		}
	};

	encodePayload(payload: string): string {
		if (this.meteorClient) {
			return wrapForSockJs(payload);
		}
		return payload;
	}

	send(payload: string): void {
		if (this.compact) {
			const frame = toCompactPayload(payload);
			return frame === undefined ? undefined : this.ws.send(frame);
		}
		return this.ws.send(this.encodePayload(payload));
	}

	/** Writes a message the codec framed once, picking the frame for this session's transport. */
	sendFrames(frames: FanOutFrames): Promise<void> {
		const transport = this.meteorClient ? 'sockjs' : 'raw';
		return new Promise((resolve, reject) => {
			// ws.send would frame the payload again, which is what the shared frame exists to avoid.
			(this.ws as unknown as WebSocketWithSender)._sender.sendFrame(frames[this.compact ? 'compact' : transport], (err) =>
				err ? reject(err) : resolve(),
			);
		});
	}
}
