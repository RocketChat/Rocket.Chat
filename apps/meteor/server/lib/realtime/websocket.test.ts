import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

let getDdpTransport: typeof import('./websocket').getDdpTransport;

describe('getDdpTransport', () => {
	before(async () => {
		mock.module('./ddpServer', { exports: {} });
		getDdpTransport = (await import('./websocket')).getDdpTransport;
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
			expect(getDdpTransport(pathname, prefix)).to.equal(transport);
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
			expect(getDdpTransport(pathname, prefix)).to.be.undefined;
		});
	});
});
