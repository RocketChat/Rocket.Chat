import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { xml } from '@xmpp/client';

import { federationPolling } from './helper/config';
import { createLocalUser, createPlainGroup, listMessages, overrideSetting, teardown } from './helper/rocketchat';
import type { LocalUser, RocketChat, RoomRef } from './helper/rocketchat';
import { NS } from './helper/stanza';
import { assertFederationReachable, registerXmppUser, setupSuite } from './helper/suite';
import type { XmppUser } from './helper/xmpp-client';
import { api } from '../../../../../apps/meteor/tests/data/api-data';
import { retry } from '../../../../../apps/meteor/tests/data/retry';

type Endpoint = Parameters<typeof api>[0];
type RequestConfig = LocalUser['config'];

const NS_PUBSUB = 'http://jabber.org/protocol/pubsub';
const NS_PUBSUB_EVENT = 'http://jabber.org/protocol/pubsub#event';
const NS_PUBSUB_ERRORS = 'http://jabber.org/protocol/pubsub#errors';
const NS_FDP = 'urn:xmpp:fdp:0';

/** Calls one of the forms endpoints, whatever it answers */
async function call(user: RequestConfig, method: 'get' | 'post', path: string, params: Record<string, unknown>) {
	const request = user.request[method](api(path as Endpoint)).set(user.credentials);
	const res = method === 'get' ? await request.query(params) : await request.send(params);
	return { status: res.status, body: res.body as Record<string, any> };
}

/** A completed SITREP test form with the given values, every other field left out */
const sitrep = (formType: string, values: Record<string, string>) =>
	xml(
		'x',
		{ xmlns: NS.dataForms, type: 'submit' },
		xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, formType)),
		...Object.entries(values).map(([name, value]) => xml('field', { var: name }, xml('value', {}, value))),
	);

const VALID = { unit: '1-BN', dtg: '2026-12-07T10:00:00Z', location: 'Grid 123', status: 'amber' };

describe('XMPP federation: forms over pub-sub (fmn-spiral-6 pubsub-forms)', () => {
	let rc: RocketChat;
	let alice: XmppUser;
	let bob: LocalUser;
	let room: RoomRef;
	let pubsub: string;
	let name: string;
	let formType: string;
	let formId: string;

	before(async () => {
		rc = await setupSuite();
		alice = await registerXmppUser(rc, 'alice');
		await assertFederationReachable(rc, alice);
		bob = await createLocalUser(rc, 'bob');
		room = await createPlainGroup(rc, bob);
		await overrideSetting(rc, 'XMPP_Server_Forms', true);
		pubsub = `pubsub.${rc.domain}`;

		const imported = await call(rc.admin, 'post', 'xmpp/forms.importTestForm', { rid: room._id });
		assert.equal(imported.status, 200, JSON.stringify(imported.body));
		formId = imported.body.form._id;
		rc.cleanup.add(async () => {
			await call(rc.admin, 'post', 'xmpp/forms.retract', { formId });
		});
		name = `${rc.domain}/sitrep-test`;
		formType = `https://${rc.domain}/xmpp/forms/sitrep-test`;
	});

	after(() => teardown(rc));

	/** The completed forms of the form's room, newest first */
	const completedForms = async (): Promise<IMessage[]> =>
		(await listMessages(bob, room)).filter((message) => message.xmppForm?.formId === formId);

	it('R1: the server lists the pub-sub service, which says it is one and carries XEP-0346 forms', async () => {
		const items = await alice.discoItems(rc.domain);
		assert.ok(
			items
				.getChild('query', NS.discoItems)
				?.getChildren('item')
				.some((item) => item.attrs.jid === pubsub),
		);

		const info = (await alice.discoInfo(pubsub)).getChild('query', NS.discoInfo);
		const identities = info?.getChildren('identity').map(({ attrs }) => `${attrs.category}/${attrs.type}`) ?? [];
		assert.ok(identities.includes('pubsub/service'));
		assert.ok(identities.includes(`pubsub/${NS_FDP}`));
	});

	it('R2: lists the template node of the test form, whose item is the empty form', async () => {
		const nodes = (await alice.discoItems(pubsub)).getChild('query', NS.discoItems)?.getChildren('item') ?? [];
		assert.ok(nodes.some((item) => item.attrs.node === `fdp/template/${name}`));

		const result = await alice.iq(
			'get',
			pubsub,
			xml('pubsub', { xmlns: NS_PUBSUB }, xml('items', { node: `fdp/template/${name}`, max_items: '1' })),
		);
		const form = result.getChild('pubsub', NS_PUBSUB)?.getChild('items')?.getChild('item')?.getChild('x', NS.dataForms);
		assert.equal(form?.attrs.type, 'form');
		assert.equal(
			form
				?.getChildren('field')
				.find((field) => field.attrs.var === 'FORM_TYPE')
				?.getChildText('value'),
			formType,
		);
	});

	it('R3: refuses to create a node', async () => {
		await assert.rejects(alice.iq('set', pubsub, xml('pubsub', { xmlns: NS_PUBSUB }, xml('create', { node: 'mine' }))), {
			condition: 'forbidden',
		});
	});

	it('R4, R7, R8: a subscriber is told of a completed form, which lands in the room as its author and is read back', async () => {
		await alice.iq(
			'set',
			pubsub,
			xml('pubsub', { xmlns: NS_PUBSUB }, xml('subscribe', { node: `fdp/submitted/${name}`, jid: alice.bareJid })),
		);
		const mark = alice.received(() => true).length;

		await alice.iq(
			'set',
			pubsub,
			xml('pubsub', { xmlns: NS_PUBSUB }, xml('publish', { node: `fdp/submitted/${name}` }, xml('item', {}, sitrep(formType, VALID)))),
		);

		await alice.waitFor(
			(stanza) =>
				stanza.is('message') && stanza.getChild('event', NS_PUBSUB_EVENT)?.getChild('items')?.attrs.node === `fdp/submitted/${name}`,
			'the notification of the completed form',
			{ after: mark },
		);
		let stored: IMessage | undefined;
		await retry(
			'the completed form in the room',
			async () => {
				[stored] = await completedForms();
				assert.ok(stored);
			},
			federationPolling,
		);
		assert.equal(stored?.attachments?.[0]?.title, 'SITREP (test)');
		assert.ok(stored?.u.username.includes(alice.username));

		const read = await alice.iq('get', pubsub, xml('pubsub', { xmlns: NS_PUBSUB }, xml('items', { node: `fdp/submitted/${name}` })));
		const ids = read
			.getChild('pubsub', NS_PUBSUB)
			?.getChild('items')
			?.getChildren('item')
			.map((item) => item.attrs.id);
		assert.ok(ids?.includes(stored?._id));
	});

	it('R5: refuses a completed form missing a required field, and stores nothing', async () => {
		const before = (await completedForms()).length;

		await assert.rejects(
			alice.iq(
				'set',
				pubsub,
				xml(
					'pubsub',
					{ xmlns: NS_PUBSUB },
					xml('publish', { node: `fdp/submitted/${name}` }, xml('item', {}, sitrep(formType, { unit: '1-BN' }))),
				),
			),
			(err: { condition?: string; application?: { is: (name: string, ns: string) => boolean } }) =>
				err.condition === 'bad-request' && !!err.application?.is('invalid-payload', NS_PUBSUB_ERRORS),
		);
		assert.equal((await completedForms()).length, before);
	});

	it('R9: a member fills in the form from the room, and subscribers are told', async () => {
		const mark = alice.received(() => true).length;

		const sent = await call(bob.config, 'post', 'xmpp/forms.submit', {
			formId,
			values: { unit: ['2-BN'], dtg: ['2026-12-07T11:00:00Z'], location: ['Grid 456'], status: ['green'] },
		});

		assert.equal(sent.status, 200, JSON.stringify(sent.body));
		await alice.waitFor(
			(stanza) =>
				stanza.is('message') &&
				!!stanza
					.getChild('event', NS_PUBSUB_EVENT)
					?.getChild('items')
					?.getChild('item')
					?.getChild('x', NS.dataForms)
					?.getChildren('field')
					.some((field) => field.attrs.var === 'unit' && field.getChildText('value') === '2-BN'),
			'the notification of the form filled in from the room',
			{ after: mark },
		);
	});

	it('R1: answers nothing but service-unavailable while forms are off', async () => {
		await overrideSetting(rc, 'XMPP_Server_Forms', false);

		// The XMPP service learns of a setting change through an event, so the first requests may still be answered
		await retry('forms to be off', () => assert.rejects(alice.discoInfo(pubsub), { condition: 'service-unavailable' }), federationPolling);
		const items = (await alice.discoItems(rc.domain)).getChild('query', NS.discoItems)?.getChildren('item') ?? [];
		assert.ok(!items.some((item) => item.attrs.jid === pubsub));
	});
});
