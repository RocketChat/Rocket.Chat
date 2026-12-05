import { Emitter } from '@rocket.chat/emitter';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { buildCatalogReply, isCatalogRequest } from './catalog';
import { resolveConfig } from '../config';
import type { LabelCatalog, MucDelegates } from '../config';
import type { XMPPServerEventMap } from '../events';
import type { Logger } from '../logger';
import { StanzaRouter } from '../router/StanzaRouter';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const p = (xml: string): Element => parse(xml) as unknown as Element;

const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'/></label></securitylabel>";

const request = (to: string) =>
	p(`<iq type='get' id='c1' from='alice@remote.tld/pc' to='${to}'><catalog xmlns='urn:xmpp:sec-label:catalog:2' to='${to}'/></iq>`);

const catalog: LabelCatalog = {
	name: 'ops',
	restrict: true,
	items: [
		{ selector: 'UNCLASSIFIED', default: false, securityLabel: p(LABEL) },
		{ selector: 'SECRET', default: true, securityLabel: p(LABEL) },
	],
};

const setup = ({ labelsOn = true, labelCatalog }: { labelsOn?: boolean; labelCatalog?: MucDelegates['labelCatalog'] }) => {
	const replies: Element[] = [];
	const router = new StanzaRouter({
		config: resolveConfig({
			domain: 'rc.tld',
			requireTls: false,
			logger: silentLogger,
			securityLabelsOn: () => labelsOn,
			delegates: { labelCatalog },
		}),
		events: new Emitter<XMPPServerEventMap>(),
		logger: silentLogger,
		reply: (stanza) => replies.push(stanza),
		listPublicRooms: () => [],
	});
	const answered = async () => {
		await new Promise((resolve) => setImmediate(resolve));
		return replies;
	};
	return { router, answered };
};

describe('label catalog', () => {
	it('recognises a catalog request and writes each item with its label (security-labels R19)', () => {
		expect(isCatalogRequest(request('team@conference.rc.tld'))).toBe(true);
		expect(isCatalogRequest(p("<iq type='get' id='d1'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>"))).toBe(false);

		const reply = buildCatalogReply(request('team@conference.rc.tld'), catalog);
		expect(reply.attrs).toMatchObject({ type: 'result', id: 'c1', to: 'alice@remote.tld/pc', from: 'team@conference.rc.tld' });
		const element = reply.getChild('catalog', 'urn:xmpp:sec-label:catalog:2');
		expect(element?.attrs).toMatchObject({ to: 'team@conference.rc.tld', name: 'ops', restrict: 'true' });
		const items = element?.getChildren('item') ?? [];
		expect(items.map((item) => [item.attrs.selector, item.attrs.default])).toEqual([
			['UNCLASSIFIED', undefined],
			['SECRET', 'true'],
		]);
		expect(items[1].getChild('securitylabel', 'urn:xmpp:sec-label:0')?.toString()).toBe(p(LABEL).toString());
	});

	it('answers for a hosted room with the labels the asking server may use there (security-labels R19)', async () => {
		const labelCatalog = jest.fn().mockResolvedValue(catalog);
		const { router, answered } = setup({ labelCatalog });

		router.dispatch(request('team@conference.rc.tld'));

		expect(labelCatalog).toHaveBeenCalledWith({ roomId: 'team', requesterDomain: 'remote.tld' });
		expect((await answered())[0].getChild('catalog', 'urn:xmpp:sec-label:catalog:2')?.getChildren('item')).toHaveLength(2);
	});

	it('answers for the server itself without a room', async () => {
		const labelCatalog = jest.fn().mockResolvedValue(catalog);
		const { router, answered } = setup({ labelCatalog });

		router.dispatch(request('rc.tld'));

		expect(labelCatalog).toHaveBeenCalledWith({ roomId: undefined, requesterDomain: 'remote.tld' });
		expect((await answered())[0].attrs.type).toBe('result');
	});

	it.each([
		['labels are off', { labelsOn: false, labelCatalog: jest.fn() }, 'team@conference.rc.tld', 'service-unavailable'],
		['the room gives no catalog', { labelCatalog: jest.fn().mockResolvedValue(undefined) }, 'team@conference.rc.tld', 'item-not-found'],
		[
			'the catalog fails',
			{ labelCatalog: jest.fn().mockRejectedValue(new Error('down')) },
			'team@conference.rc.tld',
			'internal-server-error',
		],
		['a user is asked', { labelCatalog: jest.fn() }, 'bob@rc.tld', 'service-unavailable'],
	])('answers with an error when %s', async (_, options, to, condition) => {
		const { router, answered } = setup(options);

		router.dispatch(request(to));

		const [reply] = await answered();
		expect(reply.attrs.type).toBe('error');
		expect(reply.getChild('error')?.getChild(condition)).toBeDefined();
	});
});
