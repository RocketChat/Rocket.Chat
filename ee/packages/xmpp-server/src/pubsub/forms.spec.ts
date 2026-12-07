import { Emitter } from '@rocket.chat/emitter';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { buildItemNotification, buildNodeDeletedNotification, parseFormNode, PUBSUB_FEATURES, registerFormsService } from './forms';
import type { PubSubForm, PubSubFormDelegates } from './forms';
import { buildSubmittedForm } from './template';
import { isHostedDomain, resolveConfig } from '../config';
import type { XMPPServerEventMap } from '../events';
import { IqRegistry } from '../iq/IqRegistry';
import { buildDiscoReply } from '../iq/disco';
import type { Logger } from '../logger';
import { StanzaRouter } from '../router/StanzaRouter';
import {
	NS_DISCO_INFO,
	NS_DISCO_ITEMS,
	NS_FDP,
	NS_PUBSUB,
	NS_PUBSUB_ERRORS,
	NS_PUBSUB_EVENT,
	NS_SEC_LABEL,
	NS_STANAG_4778_XMPP,
} from '../xml/namespaces';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const stanza = (text: string): Element => parse(text) as unknown as Element;

const FORM: PubSubForm = {
	name: 'rc.tld/sitrep',
	version: '3',
	template: {
		formType: 'https://rc.tld/xmpp/forms/sitrep',
		title: 'SITREP',
		fields: [{ var: 'unit', label: 'Unit', type: 'text-single', required: true }],
	},
};
const TEMPLATE = 'fdp/template/rc.tld/sitrep';
const SUBMITTED = 'fdp/submitted/rc.tld/sitrep';
const LABEL = `<securitylabel xmlns='${NS_SEC_LABEL}'><displaymarking>SECRET</displaymarking><label/></securitylabel>`;

const setup = ({ on = true, delegates = {} }: { on?: boolean; delegates?: PubSubFormDelegates } = {}) => {
	const stubs = {
		listForms: jest.fn().mockResolvedValue([FORM]),
		findForm: jest.fn(async ({ name }: { name: string }) => (name === FORM.name ? FORM : undefined)),
		formItems: jest.fn().mockResolvedValue({ items: [], complete: true }),
		publishForm: jest.fn().mockResolvedValue({ ok: true, id: 'm1' }),
		subscribeForm: jest.fn().mockResolvedValue({ ok: true, subid: 's1' }),
		unsubscribeForm: jest.fn().mockResolvedValue(true),
		formSubscriptions: jest.fn().mockResolvedValue([{ name: FORM.name, jid: 'ada@remote.tld/pc', subid: 's1' }]),
		...delegates,
	};
	const config = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger, formsOn: () => on, delegates: stubs });
	const registry = new IqRegistry();
	const replies: Element[] = [];
	// The router registers disco for the server and its rooms first, as it does in the server
	const router = new StanzaRouter({
		config,
		events: new Emitter<XMPPServerEventMap>(),
		logger: silentLogger,
		reply: (reply) => replies.push(reply),
		listPublicRooms: () => [],
		iq: registry,
	});
	registerFormsService(registry, config);
	const ask = (body: string, type: 'get' | 'set' = 'get', to = 'pubsub.rc.tld') =>
		registry.answer(stanza(`<iq type='${type}' from='ada@remote.tld/pc' to='${to}' id='q1'>${body}</iq>`));
	return { ...stubs, config, registry, router, replies, ask };
};

const pubsub = (body: string) => `<pubsub xmlns='${NS_PUBSUB}'>${body}</pubsub>`;
const conditionOf = (reply: Element) => reply.getChild('error')?.getChildElements()[0]?.name;
const pubsubConditionOf = (reply: Element) =>
	reply
		.getChild('error')
		?.getChildElements()
		.find((child) => child.getNS() === NS_PUBSUB_ERRORS)?.name;
const submit = (unit: string, extra = '') =>
	`<publish node='${SUBMITTED}'><item>${buildSubmittedForm(FORM.template.formType, [{ var: 'unit', values: [unit] }]).toString()}${extra}</item></publish>`;

describe('the forms service (fmn-spiral-6 pubsub-forms)', () => {
	it('R1: serves pubsub.<domain>, which the server takes stanzas for', () => {
		const { config } = setup();

		expect(config.pubsubDomain).toBe('pubsub.rc.tld');
		expect(isHostedDomain(config, 'pubsub.rc.tld')).toBe(true);
	});

	it('R1: describes itself as a pub-sub service carrying XEP-0346 forms, without pending subscriptions', async () => {
		const reply = await setup().ask(`<query xmlns='${NS_DISCO_INFO}'/>`);
		const query = reply.getChild('query', NS_DISCO_INFO);
		const features = query?.getChildren('feature').map((feature) => feature.attrs.var) ?? [];

		expect(query?.getChildren('identity').map((identity) => `${identity.attrs.category}/${identity.attrs.type}`)).toEqual([
			'pubsub/service',
			`pubsub/${NS_FDP}`,
		]);
		expect(features).toEqual(expect.arrayContaining([NS_PUBSUB, ...PUBSUB_FEATURES]));
		expect(features).not.toContain(`${NS_PUBSUB}#get-pending`);
	});

	it('R1: is listed by the server domain only while forms are on', () => {
		const items = (on: boolean) =>
			buildDiscoReply(
				stanza(`<iq type='get' from='ada@remote.tld/pc' to='rc.tld' id='d1'><query xmlns='${NS_DISCO_ITEMS}'/></iq>`),
				setup({ on }).config,
				() => [],
			)
				?.getChild('query', NS_DISCO_ITEMS)
				?.getChildren('item')
				.map((item) => item.attrs.jid);

		expect(items(true)).toContain('pubsub.rc.tld');
		expect(items(false)).not.toContain('pubsub.rc.tld');
	});

	it('R1: answers every request with service-unavailable while forms are off, ping included', async () => {
		const { router, replies, findForm } = setup({ on: false });

		router.dispatch(stanza(`<iq type='get' from='ada@remote.tld/pc' to='pubsub.rc.tld' id='p1'><ping xmlns='urn:xmpp:ping'/></iq>`));
		router.dispatch(
			stanza(`<iq type='get' from='ada@remote.tld/pc' to='pubsub.rc.tld' id='p2'>${pubsub(`<items node='${TEMPLATE}'/>`)}</iq>`),
		);
		await new Promise((resolve) => setImmediate(resolve));

		expect(replies.map(conditionOf)).toEqual(['service-unavailable', 'service-unavailable']);
		expect(findForm).not.toHaveBeenCalled();
	});

	it('R2, R10: lists the template node of each form the requester may see', async () => {
		const { ask, listForms } = setup();
		const reply = await ask(`<query xmlns='${NS_DISCO_ITEMS}'/>`);

		expect(listForms).toHaveBeenCalledWith({ requesterJid: 'ada@remote.tld/pc' });
		expect(
			reply
				.getChild('query', NS_DISCO_ITEMS)
				?.getChildren('item')
				.map((item) => item.attrs),
		).toEqual([{ jid: 'pubsub.rc.tld', node: TEMPLATE, name: 'SITREP' }]);
	});

	it('R2, R10: knows no node of a form the requester may not see', async () => {
		const reply = await setup().ask(`<query xmlns='${NS_DISCO_INFO}' node='fdp/template/rc.tld/hidden'/>`);

		expect(conditionOf(reply)).toBe('item-not-found');
	});

	it('R2, R4: gives the template as the single item of the template node, under its version', async () => {
		const reply = await setup().ask(pubsub(`<items node='${TEMPLATE}' max_items='1'/>`));
		const item = reply.getChild('pubsub', NS_PUBSUB)?.getChild('items')?.getChild('item');

		expect(item?.attrs.id).toBe('3');
		expect(item?.getChild('x', 'jabber:x:data')?.attrs.type).toBe('form');
	});

	it('R3: refuses node creation, configuration, retraction, owner requests and publishing a template', async () => {
		const { ask, publishForm } = setup();

		for (const [body, type] of [
			[pubsub(`<create node='mine'/>`), 'set'],
			[pubsub(`<configure node='${SUBMITTED}'/>`), 'set'],
			[pubsub(`<retract node='${SUBMITTED}'><item id='m1'/></retract>`), 'set'],
			[`<pubsub xmlns='${NS_PUBSUB}#owner'><delete node='${SUBMITTED}'/></pubsub>`, 'set'],
			[`<pubsub xmlns='${NS_PUBSUB}#owner'><purge node='${SUBMITTED}'/></pubsub>`, 'set'],
			[pubsub(submit('1-BN').replace(SUBMITTED, TEMPLATE)), 'set'],
		] as const) {
			expect(conditionOf(await ask(body, type))).toBe('forbidden');
		}
		expect(publishForm).not.toHaveBeenCalled();
	});

	it('R4, R8: reads a page of completed forms, each with its label in both forms, paging older with RSM', async () => {
		const label = stanza(
			`<securitylabel xmlns='${NS_SEC_LABEL}'><label><ConfidentialityLabel xmlns='urn:nato:stanag:4774:confidentialitymetadatalabel:1:0'/></label></securitylabel>`,
		);
		const payload = buildSubmittedForm(FORM.template.formType, [{ var: 'unit', values: ['1-BN'] }]);
		const { ask, formItems } = setup({
			delegates: { formItems: jest.fn().mockResolvedValue({ items: [{ id: 'm2', payload, securityLabel: label }], complete: false }) },
		});

		const reply = await ask(
			pubsub(`<items node='${SUBMITTED}'/><set xmlns='http://jabber.org/protocol/rsm'><max>500</max><after>m3</after></set>`),
		);

		expect(formItems).toHaveBeenCalledWith({ name: FORM.name, requesterJid: 'ada@remote.tld/pc', before: 'm3', max: 50 });
		const item = reply.getChild('pubsub', NS_PUBSUB)?.getChild('items')?.getChild('item');
		expect(item?.attrs.id).toBe('m2');
		expect(item?.getChildElements().map((child) => child.name)).toEqual(['x', 'securitylabel', 'BindingData']);
		expect(reply.getChild('pubsub', NS_PUBSUB)?.getChild('set')?.getChildText('last')).toBe('m2');
	});

	it('R4: refuses to read completed forms the requester may not read', async () => {
		const reply = await setup({ delegates: { formItems: jest.fn().mockResolvedValue({ forbidden: true }) } }).ask(
			pubsub(`<items node='${SUBMITTED}'><item id='m1'/></items>`),
		);

		expect(conditionOf(reply)).toBe('forbidden');
	});

	it('R4, R5: publishes a valid completed form, passing its label on, and answers its item id', async () => {
		const { ask, publishForm } = setup();

		const reply = await ask(pubsub(submit('1-BN', LABEL)), 'set');

		expect(publishForm).toHaveBeenCalledWith({
			name: FORM.name,
			requesterJid: 'ada@remote.tld/pc',
			fields: [{ var: 'unit', label: 'Unit', type: 'text-single', values: ['1-BN'] }],
			securityLabels: [expect.objectContaining({ name: 'securitylabel' })],
		});
		expect(reply.getChild('pubsub', NS_PUBSUB)?.getChild('publish')?.getChild('item')?.attrs.id).toBe('m1');
	});

	it('R5: refuses an invalid completed form with invalid-payload, storing nothing', async () => {
		const { ask, publishForm } = setup();

		for (const body of [
			submit(''),
			`<publish node='${SUBMITTED}'><item><entry xmlns='http://www.w3.org/2005/Atom'/></item></publish>`,
			`<publish node='${SUBMITTED}'><item>${buildSubmittedForm('urn:other', [{ var: 'unit', values: ['1'] }]).toString()}</item></publish>`,
			submit('1-BN').replace('</field>', `<media xmlns='urn:xmpp:media-element'/></field>`),
		]) {
			const reply = await ask(pubsub(body), 'set');
			expect(conditionOf(reply)).toBe('bad-request');
			expect(pubsubConditionOf(reply)).toBe('invalid-payload');
		}
		expect(publishForm).not.toHaveBeenCalled();
	});

	it("R6: answers a refused label with the stanza error the room's decision names", async () => {
		const reply = await setup({
			delegates: { publishForm: jest.fn().mockResolvedValue({ ok: false, condition: 'policy-violation' }) },
		}).ask(pubsub(submit('1-BN', LABEL)), 'set');

		expect(conditionOf(reply)).toBe('policy-violation');
		expect(reply.getChild('error')?.attrs.type).toBe('modify');
	});

	it('R4: subscribes and unsubscribes the requester, never another JID, and never to a template', async () => {
		const { ask, subscribeForm, unsubscribeForm } = setup();

		const subscribed = await ask(pubsub(`<subscribe node='${SUBMITTED}' jid='ada@remote.tld/pc'/>`), 'set');
		expect(subscribed.getChild('pubsub', NS_PUBSUB)?.getChild('subscription')?.attrs).toMatchObject({
			jid: 'ada@remote.tld/pc',
			subid: 's1',
			subscription: 'subscribed',
		});
		expect(subscribeForm).toHaveBeenCalledWith({ name: FORM.name, requesterJid: 'ada@remote.tld/pc', jid: 'ada@remote.tld/pc' });

		expect(pubsubConditionOf(await ask(pubsub(`<subscribe node='${SUBMITTED}' jid='eve@remote.tld'/>`), 'set'))).toBe('invalid-jid');
		expect(conditionOf(await ask(pubsub(`<subscribe node='${TEMPLATE}' jid='ada@remote.tld'/>`), 'set'))).toBe('forbidden');

		const unsubscribed = await ask(pubsub(`<unsubscribe node='${SUBMITTED}' jid='ada@remote.tld/pc'/>`), 'set');
		expect(unsubscribed.attrs.type).toBe('result');
		expect(unsubscribeForm).toHaveBeenCalledWith({ name: FORM.name, requesterJid: 'ada@remote.tld/pc', jid: 'ada@remote.tld/pc' });
	});

	it('R4: answers not-subscribed to an unsubscribe without a subscription, and a full service with resource-constraint', async () => {
		const { ask } = setup({
			delegates: {
				unsubscribeForm: jest.fn().mockResolvedValue(false),
				subscribeForm: jest.fn().mockResolvedValue({ ok: false, reason: 'limit' }),
			},
		});

		expect(pubsubConditionOf(await ask(pubsub(`<unsubscribe node='${SUBMITTED}' jid='ada@remote.tld'/>`), 'set'))).toBe('not-subscribed');
		expect(conditionOf(await ask(pubsub(`<subscribe node='${SUBMITTED}' jid='ada@remote.tld'/>`), 'set'))).toBe('resource-constraint');
	});

	it('R4: lists the subscriptions the requester holds', async () => {
		const reply = await setup().ask(pubsub('<subscriptions/>'));

		expect(reply.getChild('pubsub', NS_PUBSUB)?.getChild('subscriptions')?.getChild('subscription')?.attrs).toEqual({
			node: SUBMITTED,
			jid: 'ada@remote.tld/pc',
			subid: 's1',
			subscription: 'subscribed',
		});
	});

	it('R8: notifies a subscriber with the item and its label, and a retraction as a deleted node', () => {
		const label = stanza(LABEL);
		const notification = buildItemNotification({
			from: 'pubsub.rc.tld',
			to: 'ada@remote.tld',
			node: SUBMITTED,
			item: { id: 'm1', payload: buildSubmittedForm('urn:x', []), securityLabel: label },
		});

		expect(notification.getChild('event', NS_PUBSUB_EVENT)?.getChild('items')?.attrs.node).toBe(SUBMITTED);
		expect(notification.getChild('securitylabel', NS_SEC_LABEL)).toBeDefined();
		expect(notification.getChild('BindingData', NS_STANAG_4778_XMPP)).toBeUndefined();
		expect(
			buildNodeDeletedNotification({ from: 'pubsub.rc.tld', to: 'ada@remote.tld', node: SUBMITTED })
				.getChild('event', NS_PUBSUB_EVENT)
				?.getChild('delete')?.attrs.node,
		).toBe(SUBMITTED);
	});

	it('R2: reads which node of which form a node id names', () => {
		expect(parseFormNode(TEMPLATE)).toEqual({ kind: 'template', name: 'rc.tld/sitrep' });
		expect(parseFormNode(SUBMITTED)).toEqual({ kind: 'submitted', name: 'rc.tld/sitrep' });
		expect(parseFormNode('fdp/template/')).toBeUndefined();
		expect(parseFormNode('urn:xmpp:microblog:0')).toBeUndefined();
	});
});
