import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'expect';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

let getDdpTransport: typeof import('./websocket').getDdpTransport;

describe('getDdpTransport', () => {
	before(() => {
		mock.module('./ddpServer', { exports: {} });
		getDdpTransport = requireFresh<typeof import('./websocket')>(require, './websocket').getDdpTransport;
	});
	after(() => mock.restoreAll());

	(
		[
			['/websocket', '', 'raw'],
			['/websocket/', '', 'raw'],
			['/sockjs/websocket', '', 'raw'],
			['/sockjs/123/abcdef/websocket', '', 'sockjs'],
			['/chat/websocket', '/chat', 'raw'],
			['/chat/sockjs/123/abcdef/websocket', '/chat', 'sockjs'],
		] as const
	).forEach(([pathname, prefix, transport]) => {
		it(`serves ${pathname} under prefix "${prefix}" as ${transport}`, () => {
			expect(getDdpTransport(pathname, prefix)).toBe(transport);
		});
	});

	(
		[
			['/', ''],
			['/websocketx', ''],
			['/sockjs/info', ''],
			['/sockjs/123/abcdef/xhr', ''],
			['/sockjs/1/2/3/websocket', ''],
			['/websocket', '/chat'],
			['/chatwebsocket', '/chat'],
			['/_hmr/websocket', ''],
		] as const
	).forEach(([pathname, prefix]) => {
		it(`leaves ${pathname} under prefix "${prefix}" alone`, () => {
			expect(getDdpTransport(pathname, prefix)).toBeUndefined();
		});
	});
});
