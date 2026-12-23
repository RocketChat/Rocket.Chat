/** The subprotocol a client offers to speak the compact wire instead of DDP. */
export const COMPACT_WIRE_PROTOCOL = 'rc-ddp.2';

/** Prefix of the subprotocol entry that carries a resume token, so the session is logged in before its first frame. */
export const AUTH_PROTOCOL_PREFIX = 'rc-auth.';

/**
 * The subprotocol entry that carries `token`. A subprotocol only takes HTTP token characters, which a login token may not
 * be limited to, so the token travels as base64url.
 */
export const toAuthProtocol = (token: string): string => {
	const utf8 = encodeURIComponent(token).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
	return `${AUTH_PROTOCOL_PREFIX}${btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
};

/** The token an entry made by `toAuthProtocol` carries, or `undefined` for anything else. */
export const fromAuthProtocol = (protocol: string): string | undefined => {
	if (!protocol.startsWith(AUTH_PROTOCOL_PREFIX)) {
		return undefined;
	}
	try {
		const utf8 = atob(protocol.slice(AUTH_PROTOCOL_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
		return decodeURIComponent(Array.from(utf8, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')) || undefined;
	} catch {
		return undefined;
	}
};

/** Id of the result answering the login the server makes from the handshake's token. */
export const HANDSHAKE_LOGIN_ID = 'rc-auth';

/**
 * Each frame is an array whose first item is one of these. A stream event, `[EVENT, collection, eventName, args]`, is a
 * DDP `changed` without the keys its subscription already implies.
 */
export const OP = {
	WELCOME: 0,
	PING: 1,
	PONG: 2,
	RESULT: 3,
	READY: 4,
	NOSUB: 5,
	ADDED: 6,
	CHANGED: 7,
	REMOVED: 8,
	EVENT: 9,
	METHOD: 10,
	SUB: 11,
	UNSUB: 12,
} as const;

type Packet = Record<string, unknown>;

type Fields = Record<string, unknown>;

const isStreamEvent = (packet: Packet): packet is Packet & { fields: { eventName: unknown; args: unknown } } => {
	const fields = packet.fields as Fields | undefined;
	return packet.id === 'id' && !!fields && Object.keys(fields).length === 2 && 'eventName' in fields && 'args' in fields;
};

const withOptional = (frame: unknown[], ...optional: unknown[]): unknown[] => {
	let end = optional.length;
	while (end > 0 && optional[end - 1] === undefined) end--;
	return [...frame, ...optional.slice(0, end).map((value) => value ?? null)];
};

/**
 * The compact frame of a DDP message, or `undefined` for a message the compact wire doesn't carry: the handshake is the
 * WebSocket's own, and a method's result already means its writes are visible, so `updated` is dropped.
 */
export function toCompact(packet: Packet): unknown[] | undefined {
	switch (packet.msg) {
		case 'connected':
			return [OP.WELCOME, packet.session];
		case 'ping':
			return withOptional([OP.PING], packet.id);
		case 'pong':
			return withOptional([OP.PONG], packet.id);
		case 'result':
			return withOptional([OP.RESULT, packet.id], packet.result, packet.error);
		case 'ready':
			return [OP.READY, ...(packet.subs as unknown[])];
		case 'nosub':
			return withOptional([OP.NOSUB, packet.id], packet.error);
		case 'added':
			return withOptional([OP.ADDED, packet.collection, packet.id], packet.fields);
		case 'changed':
			if (isStreamEvent(packet)) {
				return [OP.EVENT, packet.collection, packet.fields.eventName, packet.fields.args];
			}
			return withOptional([OP.CHANGED, packet.collection, packet.id], packet.fields, packet.cleared);
		case 'removed':
			return [OP.REMOVED, packet.collection, packet.id];
		case 'method':
			return withOptional([OP.METHOD, packet.id, packet.method], packet.params);
		case 'sub':
			return withOptional([OP.SUB, packet.id, packet.name], packet.params);
		case 'unsub':
			return [OP.UNSUB, packet.id];
		default:
			return undefined;
	}
}

const defined = (entries: Record<string, unknown>): Packet =>
	Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined && value !== null));

/** The DDP message a compact frame stands for. */
export function fromCompact(frame: unknown): Packet {
	if (!Array.isArray(frame)) {
		throw new Error('Not a compact frame');
	}
	const [op, a, b, c, d] = frame;
	switch (op) {
		case OP.WELCOME:
			return { msg: 'connected', session: a };
		case OP.PING:
			return defined({ msg: 'ping', id: a });
		case OP.PONG:
			return defined({ msg: 'pong', id: a });
		case OP.RESULT:
			return defined({ msg: 'result', id: a, result: b, error: c });
		case OP.READY:
			return { msg: 'ready', subs: frame.slice(1) };
		case OP.NOSUB:
			return defined({ msg: 'nosub', id: a, error: b });
		case OP.ADDED:
			return defined({ msg: 'added', collection: a, id: b, fields: c });
		case OP.CHANGED:
			return defined({ msg: 'changed', collection: a, id: b, fields: c, cleared: d });
		case OP.REMOVED:
			return { msg: 'removed', collection: a, id: b };
		case OP.EVENT:
			return { msg: 'changed', collection: a, id: 'id', fields: { eventName: b, args: c } };
		case OP.METHOD:
			return { msg: 'method', id: a, method: b, params: c ?? [] };
		case OP.SUB:
			return { msg: 'sub', id: a, name: b, params: c ?? [] };
		case OP.UNSUB:
			return { msg: 'unsub', id: a };
		default:
			throw new Error(`Unknown compact frame op ${String(op)}`);
	}
}
