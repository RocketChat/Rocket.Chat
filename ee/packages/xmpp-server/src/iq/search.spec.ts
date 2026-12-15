import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { IqRegistry } from './IqRegistry';
import { buildServerInfo } from './disco';
import type { UserSearchHit } from './search';
import { buildSearchSubmit, parseSearchForm, parseSearchResults, registerUserSearch, USER_SEARCH_MAX_RESULTS } from './search';
import { resolveConfig } from '../config';
import type { Logger } from '../logger';
import { NS_SEARCH } from '../xml/namespaces';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const stanza = (text: string): Element => parse(text) as unknown as Element;

const dataFormFields = (iq: Element): Element[] =>
	iq.getChild('query', NS_SEARCH)?.getChild('x', 'jabber:x:data')?.getChildren('field') ?? [];

describe('another server search form (fmn-spiral-6 remote-rooms R6)', () => {
	it('R6: reads the data form first, keeping FORM_TYPE and hidden fields for the submission and offering only visible fields', () => {
		const form = parseSearchForm(
			stanza(`<iq type='result' from='search.remote.tld' id='s1'><query xmlns='jabber:iq:search'>
				<instructions>Legacy text</instructions><first/><last/>
				<x xmlns='jabber:x:data' type='form'>
					<instructions>Find someone</instructions>
					<field var='FORM_TYPE' type='hidden'><value>jabber:iq:search</value></field>
					<field var='realm' type='hidden'><value>staff</value></field>
					<field var='note' type='fixed'><value>Read me</value></field>
					<field var='nick' type='text-single' label='Nickname'><required/></field>
					<field var='email' type='text-single'/>
				</x></query></iq>`),
		);

		expect(form).toEqual({
			instructions: 'Find someone',
			fields: [
				{ var: 'nick', type: 'text-single', label: 'Nickname', required: true },
				{ var: 'email', type: 'text-single', required: false },
			],
			dataForm: true,
			hidden: [
				{ var: 'FORM_TYPE', values: ['jabber:iq:search'] },
				{ var: 'realm', values: ['staff'] },
			],
		});
	});

	it('R6: reads the legacy fields when no data form comes, and offers nothing when the server has no field', () => {
		expect(
			parseSearchForm(
				stanza(`<iq type='result' id='s1'><query xmlns='jabber:iq:search'><instructions>Hi</instructions><nick/><email/></query></iq>`),
			),
		).toEqual({
			instructions: 'Hi',
			fields: [
				{ var: 'nick', type: 'text-single', required: false },
				{ var: 'email', type: 'text-single', required: false },
			],
			dataForm: false,
			hidden: [],
		});
		expect(parseSearchForm(stanza(`<iq type='result' id='s1'><query xmlns='jabber:iq:search'/></iq>`))).toBeUndefined();
	});

	it('R6: submits only the filled fields, in the data form shape with its hidden fields', () => {
		const iq = buildSearchSubmit(
			'rc.tld',
			'search.remote.tld',
			{
				fields: [
					{ var: 'nick', type: 'text-single', required: false },
					{ var: 'last', type: 'text-single', required: false },
				],
				dataForm: true,
				hidden: [{ var: 'FORM_TYPE', values: ['jabber:iq:search'] }],
			},
			{ nick: ' ali ', last: '  ' },
		);

		expect(iq.attrs).toMatchObject({ type: 'set', from: 'rc.tld', to: 'search.remote.tld' });
		expect(iq.getChild('query', NS_SEARCH)?.getChild('x', 'jabber:x:data')?.attrs.type).toBe('submit');
		expect(dataFormFields(iq).map((field) => [field.attrs.var, field.getChildText('value')])).toEqual([
			['FORM_TYPE', 'jabber:iq:search'],
			['nick', 'ali'],
		]);
	});

	it('R6: submits the legacy elements when the form had no data form', () => {
		const iq = buildSearchSubmit(
			'rc.tld',
			'search.remote.tld',
			{ fields: [{ var: 'first', type: 'text-single', required: false }], dataForm: false, hidden: [] },
			{ first: 'Ada' },
		);
		expect(iq.getChild('query', NS_SEARCH)?.getChildText('first')).toBe('Ada');
		expect(iq.getChild('query', NS_SEARCH)?.getChild('x')).toBeUndefined();
	});

	it('R6: reads data form results by their jid field, and leaves out an item without a JID', () => {
		const results = parseSearchResults(
			stanza(`<iq type='result' id='s2'><query xmlns='jabber:iq:search'><x xmlns='jabber:x:data' type='result'>
				<field var='FORM_TYPE' type='hidden'><value>jabber:iq:search</value></field>
				<reported><field var='jid' type='jid-single' label='JID'/><field var='nick' label='Nickname'/><field var='email'/></reported>
				<item><field var='jid'><value>ada@remote.tld</value></field><field var='nick'><value>ada</value></field><field var='email'><value>a@x</value></field></item>
				<item><field var='nick'><value>nobody</value></field></item>
			</x></query></iq>`),
		);

		expect(results).toEqual({
			columns: [{ var: 'nick', label: 'Nickname' }, { var: 'email' }],
			items: [{ jid: 'ada@remote.tld', fields: { nick: 'ada', email: 'a@x' } }],
		});
	});

	it('R6: reads legacy result items, with a column for each field any item carries', () => {
		const results = parseSearchResults(
			stanza(`<iq type='result' id='s2'><query xmlns='jabber:iq:search'>
				<item jid='ada@remote.tld'><first>Ada</first><nick>ada</nick></item>
				<item jid='bob@remote.tld'><nick>bob</nick></item>
				<item><nick>nobody</nick></item>
			</query></iq>`),
		);

		expect(results.columns).toEqual([{ var: 'first' }, { var: 'nick' }]);
		expect(results.items).toEqual([
			{ jid: 'ada@remote.tld', fields: { first: 'Ada', nick: 'ada' } },
			{ jid: 'bob@remote.tld', fields: { nick: 'bob' } },
		]);
	});
});

describe('this server user search (fmn-spiral-6 remote-rooms R7)', () => {
	const hit = (index: number): UserSearchHit => ({ jid: `user${index}@rc.tld`, nick: `user${index}`, first: 'User', last: String(index) });

	const setup = ({ on = true, hits = [hit(1)] }: { on?: boolean; hits?: UserSearchHit[] } = {}) => {
		const searchUsers = jest.fn().mockResolvedValue(hits);
		const config = resolveConfig({
			domain: 'rc.tld',
			requireTls: false,
			logger: silentLogger,
			userSearchOn: () => on,
			delegates: { searchUsers },
		});
		const registry = new IqRegistry();
		registerUserSearch(registry, config);
		return { registry, searchUsers, config };
	};

	const formRequest = (to = 'rc.tld') =>
		stanza(`<iq type='get' from='alice@remote.tld/pc' to='${to}' id='f1'><query xmlns='jabber:iq:search'/></iq>`);

	it('R7: offers nickname, first and last name, in both the legacy and the data form shape', async () => {
		const reply = await setup().registry.answer(formRequest());
		const query = reply.getChild('query', NS_SEARCH);

		expect(reply.attrs).toMatchObject({ type: 'result', to: 'alice@remote.tld/pc', from: 'rc.tld', id: 'f1' });
		expect(['first', 'last', 'nick'].every((name) => !!query?.getChild(name))).toBe(true);
		expect(query?.getChild('email')).toBeUndefined();
		expect(dataFormFields(reply).map((field) => field.attrs.var)).toEqual(['FORM_TYPE', 'nick', 'first', 'last']);
	});

	it('R7: answers service-unavailable while user search is off, and to a request for another address', async () => {
		const off = await setup({ on: false }).registry.answer(formRequest());
		expect(off.attrs.type).toBe('error');
		expect(off.getChild('error')?.getChild('service-unavailable')).toBeDefined();

		const elsewhere = await setup().registry.answer(formRequest('conference.rc.tld'));
		expect(elsewhere.getChild('error')?.getChild('service-unavailable')).toBeDefined();
	});

	it('R7: searches with the fields of a data form submission and answers in the same shape, without e-mail', async () => {
		const { registry, searchUsers } = setup();
		const reply = await registry.answer(
			stanza(`<iq type='set' from='alice@remote.tld/pc' to='rc.tld' id='q1'><query xmlns='jabber:iq:search'>
				<x xmlns='jabber:x:data' type='submit'>
					<field var='FORM_TYPE' type='hidden'><value>jabber:iq:search</value></field>
					<field var='nick'><value> user </value></field><field var='last'><value></value></field>
				</x></query></iq>`),
		);

		expect(searchUsers).toHaveBeenCalledWith({ query: { nick: 'user' }, requesterJid: 'alice@remote.tld', limit: USER_SEARCH_MAX_RESULTS });
		const x = reply.getChild('query', NS_SEARCH)?.getChild('x', 'jabber:x:data');
		expect(x?.attrs.type).toBe('result');
		const item = x?.getChildren('item')[0];
		expect(item?.getChildren('field').map((field) => [field.attrs.var, field.getChildText('value')])).toEqual([
			['jid', 'user1@rc.tld'],
			['nick', 'user1'],
			['first', 'User'],
			['last', '1'],
		]);
		expect(reply.toString()).not.toContain('email');
	});

	it('R7: answers a legacy search with legacy items, at most 50 of them', async () => {
		const many = Array.from({ length: 60 }, (_, index) => hit(index));
		const reply = await setup({ hits: many }).registry.answer(
			stanza(
				`<iq type='set' from='alice@remote.tld/pc' to='rc.tld' id='q2'><query xmlns='jabber:iq:search'><first>User</first></query></iq>`,
			),
		);
		const items = reply.getChild('query', NS_SEARCH)?.getChildren('item') ?? [];

		expect(items).toHaveLength(USER_SEARCH_MAX_RESULTS);
		expect(items[0].attrs.jid).toBe('user0@rc.tld');
		expect(items[0].getChildText('nick')).toBe('user0');
	});

	it('R7: refuses a search with no field filled with not-acceptable, without searching', async () => {
		const { registry, searchUsers } = setup();
		const reply = await registry.answer(
			stanza(`<iq type='set' from='alice@remote.tld/pc' to='rc.tld' id='q3'><query xmlns='jabber:iq:search'><nick> </nick></query></iq>`),
		);

		expect(reply.getChild('error')?.getChild('not-acceptable')).toBeDefined();
		expect(searchUsers).not.toHaveBeenCalled();
	});

	it('R7: advertises jabber:iq:search in the domain disco#info only while user search is on', () => {
		const features = (config: ReturnType<typeof setup>['config']) =>
			buildServerInfo(config)
				.getChildren('feature')
				.map((feature) => feature.attrs.var);

		expect(features(setup({ on: true }).config)).toContain(NS_SEARCH);
		expect(features(setup({ on: false }).config)).not.toContain(NS_SEARCH);
	});
});
