import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';
import { MucService } from './MucService';
import { buildConfigForm, parseOwnerQuery } from './owner';
import type { MucRoomConfig } from './owner';
import { resolveConfig } from '../config';
import type { Logger } from '../logger';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const OWNER = 'http://jabber.org/protocol/muc#owner';
const CONFIG = 'http://jabber.org/protocol/muc#roomconfig';

const submit = (fields: Record<string, string>, formType: string | null = CONFIG) =>
	p(
		`<iq type='set' id='c1' from='bob@remote.tld/pc' to='team@conference.rc.tld'><query xmlns='${OWNER}'><x xmlns='jabber:x:data' type='submit'>${
			formType === null ? '' : `<field var='FORM_TYPE'><value>${formType}</value></field>`
		}${Object.entries(fields)
			.map(([name, value]) => `<field var='${name}'><value>${value}</value></field>`)
			.join('')}</x></query></iq>`,
	);

const ROOM = 'team@conference.rc.tld';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const errorOf = (stanza: Element | undefined) => stanza?.getChild('error')?.getChildElements()[0]?.name;

const ownerIq = (type: 'get' | 'set', content = '') =>
	p(`<iq type='${type}' id='o1' from='alice@remote.tld/pc' to='${ROOM}'><query xmlns='${OWNER}'>${content}</query></iq>`);

const CURRENT: MucRoomConfig = {
	name: 'Team',
	description: 'Planning',
	public: true,
	passwordProtected: false,
	moderated: true,
	whois: 'moderators',
	persistent: true,
};

describe('owner requests (fmn-spiral-6 managed-rooms R11)', () => {
	it('reads a get as a request for the form, and a cancelled form as nothing to change', () => {
		expect(parseOwnerQuery(p(`<iq type='get' id='g'><query xmlns='${OWNER}'/></iq>`))).toEqual({ kind: 'form' });
		expect(
			parseOwnerQuery(p(`<iq type='set' id='s'><query xmlns='${OWNER}'><x xmlns='jabber:x:data' type='cancel'/></query></iq>`)),
		).toEqual({
			kind: 'cancel',
		});
	});

	it('reads a destroy and its reason (XEP-0045 §10.9)', () => {
		expect(
			parseOwnerQuery(p(`<iq type='set' id='d'><query xmlns='${OWNER}'><destroy><reason>Moving on</reason></destroy></query></iq>`)),
		).toEqual({ kind: 'destroy', reason: 'Moving on' });
		expect(parseOwnerQuery(p(`<iq type='set' id='d'><query xmlns='${OWNER}'><destroy/></query></iq>`))).toEqual({ kind: 'destroy' });
	});

	it('reads only the fields a submitted form carries, and ignores the ones this room does not offer', () => {
		expect(
			parseOwnerQuery(
				submit({
					'muc#roomconfig_roomname': 'Ops',
					'muc#roomconfig_membersonly': '1',
					'muc#roomconfig_moderatedroom': 'false',
					'muc#roomconfig_whois': 'anyone',
					'muc#roomconfig_maxusers': '30',
				}),
			),
		).toEqual({ kind: 'submit', change: { name: 'Ops', public: false, moderated: false, whois: 'anyone' } });
	});

	it('takes a password only when one is given, so an untouched form keeps the room’s (R2)', () => {
		const resubmitted = submit({ 'muc#roomconfig_passwordprotectedroom': '1', 'muc#roomconfig_roomsecret': '' });
		expect(parseOwnerQuery(resubmitted)).toEqual({ kind: 'submit', change: { passwordProtected: true } });
		expect(parseOwnerQuery(submit({ 'muc#roomconfig_roomsecret': 's3cret' }))).toEqual({ kind: 'submit', change: { password: 's3cret' } });
	});

	it('refuses with not-acceptable a room both public and members-only, or an unknown whois (R1)', () => {
		const condition = (fields: Record<string, string>) => (parseOwnerQuery(submit(fields)) as { condition?: string }).condition;
		expect(condition({ 'muc#roomconfig_publicroom': '1', 'muc#roomconfig_membersonly': '1' })).toBe('not-acceptable');
		expect(condition({ 'muc#roomconfig_whois': 'none' })).toBe('not-acceptable');
		expect(condition({ 'muc#roomconfig_moderatedroom': 'yes' })).toBe('not-acceptable');
	});

	it('hands a temporary or persistent room to Rocket.Chat, which decides whether the profile allows it (R15)', () => {
		expect(parseOwnerQuery(submit({ 'muc#roomconfig_persistentroom': '0' }))).toEqual({ kind: 'submit', change: { persistent: false } });
		expect(parseOwnerQuery(submit({ 'muc#roomconfig_persistentroom': '1' }))).toEqual({ kind: 'submit', change: { persistent: true } });
		expect(parseOwnerQuery(submit({ 'muc#roomconfig_persistentroom': 'maybe' }))).toMatchObject({ condition: 'not-acceptable' });
	});

	it('refuses with bad-request another form, or a set with neither form nor destroy', () => {
		expect(parseOwnerQuery(submit({}, 'urn:xmpp:mam:2'))).toMatchObject({ condition: 'bad-request' });
		expect(parseOwnerQuery(p(`<iq type='set' id='s'><query xmlns='${OWNER}'/></iq>`))).toMatchObject({ condition: 'bad-request' });
		expect(parseOwnerQuery(submit({}, null))).toEqual({ kind: 'submit', change: {} });
	});

	it('fills the form with the room’s settings and never its password (R2)', () => {
		const form = buildConfigForm(p(`<iq type='get' id='g' from='bob@remote.tld/pc' to='team@conference.rc.tld'/>`), {
			...CURRENT,
			passwordProtected: true,
		});
		expect(form.attrs).toMatchObject({ type: 'result', id: 'g', to: 'bob@remote.tld/pc', from: 'team@conference.rc.tld' });
		const x = form.getChild('query', OWNER)?.getChild('x', 'jabber:x:data');
		const values = Object.fromEntries((x?.getChildren('field') ?? []).map((field) => [field.attrs.var, field.getChildText('value')]));
		expect(values).toEqual({
			'FORM_TYPE': CONFIG,
			'muc#roomconfig_roomname': 'Team',
			'muc#roomconfig_roomdesc': 'Planning',
			'muc#roomconfig_publicroom': '1',
			'muc#roomconfig_membersonly': '0',
			'muc#roomconfig_passwordprotectedroom': '1',
			'muc#roomconfig_roomsecret': null,
			'muc#roomconfig_moderatedroom': '1',
			'muc#roomconfig_whois': 'moderators',
			'muc#roomconfig_persistentroom': '1',
		});
	});

	it('shows a temporary room as not persistent (R15)', () => {
		const form = buildConfigForm(p(`<iq type='get' id='g' from='bob@remote.tld/pc' to='team@conference.rc.tld'/>`), {
			...CURRENT,
			persistent: false,
		});
		const persistent = form
			.getChild('query', OWNER)
			?.getChild('x', 'jabber:x:data')
			?.getChildren('field')
			.find((field) => field.attrs.var === 'muc#roomconfig_persistentroom');
		expect(persistent?.getChildText('value')).toBe('0');
	});
});

describe('a hosted room answering its owner (fmn-spiral-6 managed-rooms R11)', () => {
	const setup = (deps: Partial<MucRoomDeps> = {}) => {
		const roomConfiguration = jest.fn(async () => ({ allowed: true as const, config: CURRENT }));
		const configure = jest.fn(async () => ({ ok: true as const }));
		const destroy = jest.fn(async () => ({ ok: true as const }));
		const room = new MucRoom({
			roomJid: ROOM,
			send: () => undefined,
			emit: () => undefined,
			roomConfiguration,
			configure,
			destroy,
			...deps,
		});
		return { room, roomConfiguration, configure, destroy };
	};

	it('sends the form Rocket.Chat fills, or the refusal it gives', async () => {
		const { room, roomConfiguration } = setup();

		const form = await room.answerOwnerQuery(ownerIq('get'));
		expect(form.getChild('query', OWNER)?.getChild('x', 'jabber:x:data')?.attrs.type).toBe('form');
		expect(roomConfiguration).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'alice@remote.tld/pc' });

		roomConfiguration.mockResolvedValueOnce({ allowed: false, condition: 'forbidden' } as never);
		expect(errorOf(await room.answerOwnerQuery(ownerIq('get')))).toBe('forbidden');
	});

	it('hands a submitted form and a destroy to Rocket.Chat as the requester, and answers with its outcome', async () => {
		const { room, configure, destroy } = setup();
		const form = `<x xmlns='jabber:x:data' type='submit'><field var='muc#roomconfig_moderatedroom'><value>1</value></field></x>`;

		expect((await room.answerOwnerQuery(ownerIq('set', form))).attrs.type).toBe('result');
		expect(configure).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'alice@remote.tld/pc', change: { moderated: true } });

		configure.mockResolvedValueOnce({ ok: false, condition: 'not-acceptable', text: 'Only a public room takes a password' } as never);
		const refused = await room.answerOwnerQuery(ownerIq('set', form));
		expect(errorOf(refused)).toBe('not-acceptable');
		expect(refused.getChild('error')?.attrs.type).toBe('modify');

		expect((await room.answerOwnerQuery(ownerIq('set', '<destroy><reason>Done</reason></destroy>'))).attrs.type).toBe('result');
		expect(destroy).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'alice@remote.tld/pc', reason: 'Done' });
	});

	it('answers a cancelled form without changing anything, and a malformed request with bad-request', async () => {
		const { room, configure } = setup();
		expect((await room.answerOwnerQuery(ownerIq('set', "<x xmlns='jabber:x:data' type='cancel'/>"))).attrs.type).toBe('result');
		expect(errorOf(await room.answerOwnerQuery(ownerIq('set')))).toBe('bad-request');
		expect(configure).not.toHaveBeenCalled();
	});

	it('answers no owner request unless room administration is on', async () => {
		const service = (roomAdministration: boolean) => {
			const muc = new MucService({
				config: resolveConfig({
					domain: 'rc.tld',
					requireTls: false,
					logger: silentLogger,
					roomAdministration,
					delegates: {
						roomConfiguration: async () => ({ allowed: true, config: CURRENT }),
						configureRoom: async () => ({ ok: true }),
						destroyRoom: async () => ({ ok: true }),
					},
				}),
				events: { emit: () => undefined } as never,
				logger: silentLogger,
				send: () => undefined,
			});
			muc.createRoom({ roomId: 'team', public: true });
			return muc;
		};

		expect(errorOf(await service(false).answerOwnerQuery(ownerIq('get')))).toBe('service-unavailable');
		expect((await service(true).answerOwnerQuery(ownerIq('get')))?.attrs.type).toBe('result');
	});
});
