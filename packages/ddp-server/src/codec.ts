import type { IncomingHttpHeaders } from 'http';

import { ClientSafeError, isClientSafeError } from '@rocket.chat/core-services';
import { AUTH_PROTOCOL_PREFIX, COMPACT_WIRE_PROTOCOL, OP, fromAuthProtocol, fromCompact, toCompact } from '@rocket.chat/ddp-client';
import { ejsonStringify, ejsonParse } from '@rocket.chat/tools';
import WebSocket from 'ws';

import { DDP_EVENTS } from './constants';
import type { IPacket } from './IPacket';

export const SERVER_ID = ejsonStringify({ msg: 'server_id', server_id: '0' });

export const SOCKJS_OPEN_FRAME = 'o';

const serialize = ejsonStringify;

/** Decodes an incoming DDP message, unwrapping the SockJS array envelope when present. */
export function decode(data: WebSocket.Data, isBinary: boolean): IPacket {
	if (isBinary || !(typeof data === 'string' || Buffer.isBuffer(data))) {
		throw new ClientSafeError(500, 'Binary data not supported');
	}
	const packet = data.toString();

	const payload = packet.startsWith('[') ? JSON.parse(packet)[0] : packet;
	return ejsonParse(payload) as IPacket;
}

/** Decodes an incoming frame of the compact wire. A frame still in DDP form is accepted, as a client may have queued it before the socket agreed on the wire. */
export function decodeCompact(data: WebSocket.Data, isBinary: boolean): IPacket {
	if (isBinary || !(typeof data === 'string' || Buffer.isBuffer(data))) {
		throw new ClientSafeError(500, 'Binary data not supported');
	}
	const frame = ejsonParse(data.toString());
	return (Array.isArray(frame) ? fromCompact(frame) : frame) as IPacket;
}

// ponytail: re-parses a payload already serialised as DDP; only per-session sends take this path, a fan-out encodes its
// compact frame directly (`encodeStreamEvent`). Move the encoders to packets if per-session traffic shows in profiles.
/** The compact frame of an encoded DDP payload, or `undefined` when the compact wire doesn't carry that message. */
export function toCompactPayload(payload: string): string | undefined {
	const frame = toCompact(JSON.parse(payload));
	return frame && JSON.stringify(frame);
}

export const encodeStreamEvent = (collection: string, eventName: string, args: unknown[]): string =>
	serialize([OP.EVENT, collection, eventName, args]);

/** Picks the compact wire when the client offers it; any other offer keeps the client on DDP. */
export const selectProtocol = (protocols: Set<string>): string | false =>
	protocols.has(COMPACT_WIRE_PROTOCOL) ? COMPACT_WIRE_PROTOCOL : false;

const offeredProtocols = (headers: IncomingHttpHeaders): string[] =>
	(headers['sec-websocket-protocol'] ?? '')
		.split(',')
		.map((protocol) => protocol.trim())
		.filter(Boolean);

/** The resume token a client put in the handshake's subprotocols, if any. */
export const getHandshakeToken = (headers: IncomingHttpHeaders): string | undefined =>
	offeredProtocols(headers)
		.map(fromAuthProtocol)
		.find((token) => token !== undefined);

/** The handshake's headers without the resume token, so the connection object never exposes it. */
export const withoutHandshakeToken = (headers: IncomingHttpHeaders): IncomingHttpHeaders => {
	if (!offeredProtocols(headers).some((protocol) => protocol.startsWith(AUTH_PROTOCOL_PREFIX))) {
		return headers;
	}
	return {
		...headers,
		'sec-websocket-protocol': offeredProtocols(headers)
			.filter((protocol) => !protocol.startsWith(AUTH_PROTOCOL_PREFIX))
			.join(', '),
	};
};

const serializeError = (error: Error | ClientSafeError): object => (isClientSafeError(error) ? (error.toJSON() as object) : error);

export const encodeConnected = (session: string): string => serialize({ [DDP_EVENTS.MSG]: DDP_EVENTS.CONNECTED, session });

export const encodePing = (id?: string): string => serialize({ [DDP_EVENTS.MSG]: DDP_EVENTS.PING, ...(id && { [DDP_EVENTS.ID]: id }) });

export const encodePong = (id?: string): string => serialize({ [DDP_EVENTS.MSG]: DDP_EVENTS.PONG, ...(id && { [DDP_EVENTS.ID]: id }) });

export const encodeResult = (id: string, result?: any, error?: Error | ClientSafeError): string =>
	serialize({
		[DDP_EVENTS.MSG]: DDP_EVENTS.RESULT,
		id,
		...(result && { result }),
		...(error && { error: serializeError(error) }),
	});

export const encodeUpdated = (id: string): string => serialize({ [DDP_EVENTS.MSG]: DDP_EVENTS.UPDATED, [DDP_EVENTS.METHODS]: [id] });

export const encodeNosub = (id: string, error?: Error | ClientSafeError): string =>
	serialize({
		[DDP_EVENTS.MSG]: DDP_EVENTS.NO_SUBSCRIBE,
		id,
		...(error && { error: serializeError(error) }),
	});

export const encodeReady = (id: string): string => serialize({ [DDP_EVENTS.MSG]: DDP_EVENTS.READY, [DDP_EVENTS.SUBSCRIPTIONS]: [id] });

export const encodeAdded = (collection: string, id: string, fields: any): string =>
	serialize({
		[DDP_EVENTS.MSG]: DDP_EVENTS.ADDED,
		[DDP_EVENTS.COLLECTION]: collection,
		[DDP_EVENTS.ID]: id,
		[DDP_EVENTS.FIELDS]: fields,
	});

export const encodeChanged = (collection: string, id: string, fields: any): string =>
	serialize({
		[DDP_EVENTS.MSG]: DDP_EVENTS.CHANGED,
		[DDP_EVENTS.COLLECTION]: collection,
		[DDP_EVENTS.ID]: id,
		[DDP_EVENTS.FIELDS]: fields,
	});

export const encodeRemoved = (collection: string, id: string): string =>
	serialize({
		[DDP_EVENTS.MSG]: DDP_EVENTS.REMOVED,
		[DDP_EVENTS.COLLECTION]: collection,
		[DDP_EVENTS.ID]: id,
	});

export const wrapForSockJs = (payload: string): string => `a${JSON.stringify([payload])}`;

const TEXT_FRAME_OPTIONS = {
	fin: true,
	rsv1: false,
	opcode: 1,
	mask: false,
	readOnly: false,
};

export type FanOutFrames = { sockjs: Buffer[]; raw: Buffer[]; readonly compact: Buffer[] };

const frame = (payload: string): Buffer[] => [Buffer.concat(WebSocket.Sender.frame(Buffer.from(payload), TEXT_FRAME_OPTIONS))];

/**
 * Frames a payload once per transport so a fan-out writes ready-made frames instead of encoding per subscriber. The
 * compact frame is built on first use, so a fan-out with no compact session pays nothing for it.
 */
export function preframe(payload: string, compactPayload: () => string | undefined = () => toCompactPayload(payload)): FanOutFrames {
	let compact: Buffer[] | undefined;
	return {
		sockjs: frame(wrapForSockJs(payload)),
		raw: frame(payload),
		get compact() {
			compact ??= frame(compactPayload() ?? payload);
			return compact;
		},
	};
}
