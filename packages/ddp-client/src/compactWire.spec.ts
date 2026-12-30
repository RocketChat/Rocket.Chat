import { AUTH_PROTOCOL_PREFIX, OP, fromAuthProtocol, fromCompact, toAuthProtocol, toCompact } from './compactWire';

describe('compact wire', () => {
	it.each([
		['connected', { msg: 'connected', session: 's' }, [OP.WELCOME, 's']],
		['ping', { msg: 'ping' }, [OP.PING]],
		['ping with id', { msg: 'ping', id: 'p' }, [OP.PING, 'p']],
		['pong', { msg: 'pong', id: 'p' }, [OP.PONG, 'p']],
		['result', { msg: 'result', id: 'm', result: { a: 1 } }, [OP.RESULT, 'm', { a: 1 }]],
		['result without value', { msg: 'result', id: 'm' }, [OP.RESULT, 'm']],
		['result with error', { msg: 'result', id: 'm', error: { error: 403 } }, [OP.RESULT, 'm', null, { error: 403 }]],
		['ready', { msg: 'ready', subs: ['a', 'b'] }, [OP.READY, 'a', 'b']],
		['nosub', { msg: 'nosub', id: 's', error: { error: 'not-allowed' } }, [OP.NOSUB, 's', { error: 'not-allowed' }]],
		['added', { msg: 'added', collection: 'users', id: 'u', fields: { username: 'x' } }, [OP.ADDED, 'users', 'u', { username: 'x' }]],
		['changed', { msg: 'changed', collection: 'users', id: 'u', fields: { name: 'x' } }, [OP.CHANGED, 'users', 'u', { name: 'x' }]],
		['removed', { msg: 'removed', collection: 'users', id: 'u' }, [OP.REMOVED, 'users', 'u']],
		[
			'stream event',
			{ msg: 'changed', collection: 'stream-room-messages', id: 'id', fields: { eventName: 'r', args: [{ _id: 'm' }] } },
			[OP.EVENT, 'stream-room-messages', 'r', [{ _id: 'm' }]],
		],
		['method', { msg: 'method', id: 'm', method: 'login', params: [{ resume: 't' }] }, [OP.METHOD, 'm', 'login', [{ resume: 't' }]]],
		['sub', { msg: 'sub', id: 's', name: 'stream-x', params: ['e', {}] }, [OP.SUB, 's', 'stream-x', ['e', {}]]],
		['unsub', { msg: 'unsub', id: 's' }, [OP.UNSUB, 's']],
	])('round-trips %s', (_name, packet, frame) => {
		expect(toCompact(packet)).toEqual(frame);
		expect(fromCompact(JSON.parse(JSON.stringify(frame)))).toEqual(packet);
	});

	it.each(['updated', 'connect', 'server_id'])('carries no %s frame', (msg) => {
		expect(toCompact({ msg })).toBeUndefined();
	});

	it('refuses a frame that is no compact frame', () => {
		expect(() => fromCompact({ msg: 'ping' })).toThrow();
		expect(() => fromCompact([99])).toThrow();
	});
});

describe('handshake token', () => {
	// An HTTP token: what a subprotocol may hold.
	const tchar = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

	it.each(['tnaaWuCmBx7Ku+ho29+pJfhWwrs9kQ+TyzlHnGTKIh4=', 'a/b=c d', 'ção', 'x'])('carries %p in a valid subprotocol', (token) => {
		const protocol = toAuthProtocol(token);

		expect(protocol).toMatch(tchar);
		expect(fromAuthProtocol(protocol)).toBe(token);
	});

	it.each(['rc-ddp.2', AUTH_PROTOCOL_PREFIX, `${AUTH_PROTOCOL_PREFIX}%%%`, `${AUTH_PROTOCOL_PREFIX}_w`])(
		'reads no token from %p',
		(protocol) => {
			expect(fromAuthProtocol(protocol)).toBeUndefined();
		},
	);
});
