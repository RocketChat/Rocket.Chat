import { IFRAME_BRIDGE_SOURCE, isIframeBridgePageMessage } from './IframeBridgeMessage.js';

it.each([
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'ready' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'action', value: { a: 1 } }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'action', value: null }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'state', value: 'x' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: 300 }],
])('accepts %j', (message) => {
	expect(isIframeBridgePageMessage(message)).toBe(true);
});

it.each([
	[null],
	['ready'],
	[{ type: 'ready' }],
	[{ source: 'other', type: 'ready' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'action' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: '300' }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: Number.NaN }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'resize', height: Number.POSITIVE_INFINITY }],
	[{ source: IFRAME_BRIDGE_SOURCE, type: 'data', data: 1 }],
])('rejects %j', (message) => {
	expect(isIframeBridgePageMessage(message)).toBe(false);
});
