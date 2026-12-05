import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { IqRegistry } from './IqRegistry';
import { xml } from '../xml/build';

const p = (s: string): Element => parse(s) as unknown as Element;

const request = (payload: string, type = 'get') => p(`<iq type='${type}' id='q1' from='peer.tld' to='rc.tld'>${payload}</iq>`);

const result = (iq: Element, marker: string) =>
	xml('iq', { type: 'result', id: iq.attrs.id, to: iq.attrs.from, from: iq.attrs.to, marker });

const errorOf = (reply: Element) => reply.getChild('error')?.getChildElements()[0]?.name;

describe('IqRegistry (fmn-spiral-6 WI-6.1)', () => {
	it('answers a request with the handler registered for its type and payload', async () => {
		const registry = new IqRegistry();
		registry.register('get', 'time', 'urn:xmpp:time', (iq) => result(iq, 'time'));
		registry.register('set', 'time', 'urn:xmpp:time', (iq) => result(iq, 'set'));

		expect((await registry.answer(request("<time xmlns='urn:xmpp:time'/>"))).attrs.marker).toBe('time');
		expect((await registry.answer(request("<time xmlns='urn:xmpp:time'/>", 'set'))).attrs.marker).toBe('set');
	});

	it('tries the handlers of a payload in order until one answers', async () => {
		const registry = new IqRegistry();
		registry.register('get', 'query', 'urn:example', () => undefined);
		registry.register('get', 'query', 'urn:example', async (iq) => result(iq, 'second'));

		expect((await registry.answer(request("<query xmlns='urn:example'/>"))).attrs.marker).toBe('second');
	});

	it('answers service-unavailable when no handler answers, and after a handler is removed', async () => {
		const registry = new IqRegistry();
		expect(errorOf(await registry.answer(request("<query xmlns='urn:example'/>")))).toBe('service-unavailable');

		const remove = registry.register('get', 'query', 'urn:example', (iq) => result(iq, 'once'));
		remove();
		expect(errorOf(await registry.answer(request("<query xmlns='urn:example'/>")))).toBe('service-unavailable');
		expect(errorOf(await registry.answer(request("<query xmlns='urn:other'/>")))).toBe('service-unavailable');
	});

	it('answers bad-request without exactly one payload, and internal-server-error when a handler fails', async () => {
		const registry = new IqRegistry();
		registry.register('get', 'query', 'urn:example', () => {
			throw new Error('down');
		});

		expect(errorOf(await registry.answer(request('')))).toBe('bad-request');
		expect(errorOf(await registry.answer(request("<a xmlns='urn:a'/><b xmlns='urn:b'/>")))).toBe('bad-request');
		const failed = await registry.answer(request("<query xmlns='urn:example'/>"));
		expect(failed.attrs).toMatchObject({ type: 'error', id: 'q1', to: 'peer.tld', from: 'rc.tld' });
		expect(errorOf(failed)).toBe('internal-server-error');
	});
});
