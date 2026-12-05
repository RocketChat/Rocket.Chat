import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { resolveConfig } from '../config';
import type { MucDelegates } from '../config';
import type { Logger } from '../logger';
import { IqRegistry } from './IqRegistry';
import { buildDiscoReply } from './disco';
import { registerInfoHandlers } from './info';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const p = (s: string): Element => parse(s) as unknown as Element;

const get = (to: string, payload: string, from = 'alice@remote.tld/pc') =>
	p(`<iq type='get' id='i1' from='${from}' to='${to}'>${payload}</iq>`);

const errorOf = (reply: Element) => reply.getChild('error')?.getChildElements()[0]?.name;

const setup = (describeUser?: MucDelegates['describeUser']) => {
	const registry = new IqRegistry();
	registerInfoHandlers(registry, {
		config: resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger, delegates: { describeUser } }),
		uptimeSeconds: () => 3_600.7,
		now: () => new Date('2026-12-04T18:30:15.123Z'),
	});
	return registry;
};

describe('info handlers (fmn-spiral-6 info-handlers)', () => {
	it('gives the server time in UTC (R1)', async () => {
		const reply = await setup().answer(get('rc.tld', "<time xmlns='urn:xmpp:time'/>"));

		expect(reply.attrs).toMatchObject({ type: 'result', id: 'i1', from: 'rc.tld', to: 'alice@remote.tld/pc' });
		const time = reply.getChild('time', 'urn:xmpp:time');
		expect(time?.getChildText('tzo')).toBe('+00:00');
		expect(time?.getChildText('utc')).toBe('2026-12-04T18:30:15Z');
	});

	it('gives how long the server has been running as its last activity (R2)', async () => {
		const reply = await setup().answer(get('rc.tld', "<query xmlns='jabber:iq:last'/>"));

		expect(reply.getChild('query', 'jabber:iq:last')?.attrs.seconds).toBe('3600');
	});

	it.each([
		['a user', 'bob@rc.tld'],
		['the MUC service', 'conference.rc.tld'],
		['a hosted room', 'team@conference.rc.tld'],
	])('answers time and last activity of %s with service-unavailable, so no user is disclosed (R1, R2)', async (_, to) => {
		const registry = setup();

		expect(errorOf(await registry.answer(get(to, "<time xmlns='urn:xmpp:time'/>")))).toBe('service-unavailable');
		expect(errorOf(await registry.answer(get(to, "<query xmlns='jabber:iq:last'/>")))).toBe('service-unavailable');
	});

	it('gives a user vCard to someone the integration layer allows (R3)', async () => {
		const describeUser = jest.fn(async () => ({ fullName: 'Bob Builder', nickname: 'bob' }));
		const reply = await setup(describeUser).answer(get('bob@rc.tld', "<vCard xmlns='vcard-temp'/>"));

		expect(describeUser).toHaveBeenCalledWith({ localpart: 'bob', requesterJid: 'alice@remote.tld' });
		const vcard = reply.getChild('vCard', 'vcard-temp');
		expect(vcard?.getChildText('FN')).toBe('Bob Builder');
		expect(vcard?.getChildText('NICKNAME')).toBe('bob');
		expect(vcard?.getChildElements().map(({ name }) => name)).toEqual(['FN', 'NICKNAME']);
	});

	it('answers a vCard nobody may read, of a user who does not exist, or of anything but a user, with service-unavailable (R3)', async () => {
		const describeUser = jest.fn(async () => undefined);
		const registry = setup(describeUser);

		expect(errorOf(await registry.answer(get('bob@rc.tld', "<vCard xmlns='vcard-temp'/>")))).toBe('service-unavailable');
		expect(errorOf(await registry.answer(get('rc.tld', "<vCard xmlns='vcard-temp'/>")))).toBe('service-unavailable');
		expect(errorOf(await registry.answer(get('bob@other.tld', "<vCard xmlns='vcard-temp'/>")))).toBe('service-unavailable');
		expect(errorOf(await setup().answer(get('bob@rc.tld', "<vCard xmlns='vcard-temp'/>")))).toBe('service-unavailable');
		expect(describeUser).toHaveBeenCalledTimes(1);
	});

	it('advertises time, last activity and vCards on the server domain (R4)', () => {
		const config = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger });
		const reply = buildDiscoReply(get('rc.tld', "<query xmlns='http://jabber.org/protocol/disco#info'/>"), config, () => []);

		const features = reply
			?.getChild('query')
			?.getChildren('feature')
			.map((feature) => feature.attrs.var);
		expect(features).toEqual(expect.arrayContaining(['urn:xmpp:time', 'jabber:iq:last', 'vcard-temp']));
	});
});
