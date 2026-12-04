import { IFRAME_BRIDGE_SOURCE, isIframeBridgePageMessage } from './IframeBridgeMessage.js';

it.each([
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'ready' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'ready', token: 'abc' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'action', value: { a: 1 } }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'action', value: null }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'state', value: 'x' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: 300 }],
])('accepts %j', (message) => {
	expect(isIframeBridgePageMessage(message)).toBe(true);
});

it.each([
	['null', null],
	['a string', 'ready'],
	['no source', { type: 'ready' }],
	['another source', { source: 'other', type: 'ready' }],
	['a non-string token', { source: IFRAME_BRIDGE_SOURCE, type: 'ready', token: 1 }],
	['an action without value', { source: IFRAME_BRIDGE_SOURCE, type: 'action' }],
	['a string height', { source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: '300' }],
	['a NaN height', { source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: Number.NaN }],
	['an infinite height', { source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: Number.POSITIVE_INFINITY }],
	['a host message', { source: IFRAME_BRIDGE_SOURCE, type: 'data', data: 1 }],
])('rejects %s', (_label, message) => {
	expect(isIframeBridgePageMessage(message)).toBe(false);
});
