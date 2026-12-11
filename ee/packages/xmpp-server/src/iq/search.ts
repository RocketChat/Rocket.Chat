import type Element from 'ltx/lib/Element';

import type { ResolvedXMPPServerConfig } from '../config';
import type { IqRegistry } from './IqRegistry';
import { xml } from '../xml/build';
import { parseDataForm } from '../xml/dataForm';
import { buildStanzaError } from '../xml/errors';
import { NS_DATA_FORMS, NS_SEARCH } from '../xml/namespaces';

/** The most users one search of this server answers with (fmn-spiral-6 remote-rooms R7) */
export const USER_SEARCH_MAX_RESULTS = 50;

/** The fields XEP-0055 defines outside a data form */
const LEGACY_FIELDS = ['first', 'last', 'nick', 'email'] as const;

/** A field of another server's search form */
export type SearchFormField = { var: string; type: string; label?: string; required: boolean };

/** Another server's search form; `dataForm` tells whether it is an XEP-0004 form, whose hidden fields go back with the search */
export type SearchForm = {
	instructions?: string;
	fields: SearchFormField[];
	dataForm: boolean;
	hidden: Array<{ var: string; values: string[] }>;
};

/** What another server's search found: the columns it reports and, for each user, their JID and those columns' values */
export type SearchResults = {
	columns: Array<{ var: string; label?: string }>;
	items: Array<{ jid: string; fields: Record<string, string> }>;
};

/** What a remote server searches this server's users by (R7) */
export type UserSearchQuery = { nick?: string; first?: string; last?: string };

/** One user this server's search found: never an e-mail address (R7) */
export type UserSearchHit = { jid: string; nick: string; first?: string; last?: string };

const searchQuery = (...children: Element[]): Element => xml('query', { xmlns: NS_SEARCH }, ...children);

/** Asks `to` for its search form (XEP-0055 section 2.1) */
export function buildSearchFormRequest(from: string, to: string): Element {
	return xml('iq', { type: 'get', from, to }, searchQuery());
}

/** The search form a `jabber:iq:search` result offers, data form first; none when it offers no field */
export function parseSearchForm(result: Element): SearchForm | undefined {
	const query = result.getChild('query', NS_SEARCH);
	if (!query) {
		return undefined;
	}
	const form = parseDataForm(query);
	if (form) {
		const visible = form.fields.filter((field) => field.type !== 'hidden' && field.type !== 'fixed');
		return {
			...((form.instructions ?? query.getChildText('instructions')) && {
				instructions: (form.instructions ?? query.getChildText('instructions')) as string,
			}),
			fields: visible.map(({ var: name, type, label, required }) => ({ var: name, type, required, ...(label && { label }) })),
			dataForm: true,
			hidden: [
				...(form.formType ? [{ var: 'FORM_TYPE', values: [form.formType] }] : []),
				...form.fields.filter((field) => field.type === 'hidden').map((field) => ({ var: field.var, values: field.values })),
			],
		};
	}
	const fields = LEGACY_FIELDS.filter((name) => !!query.getChild(name)).map((name) => ({
		var: name,
		type: 'text-single',
		required: false,
	}));
	if (!fields.length) {
		return undefined;
	}
	return {
		...(query.getChildText('instructions') && { instructions: query.getChildText('instructions') as string }),
		fields,
		dataForm: false,
		hidden: [],
	};
}

/** Submits `values` to the search form `form` describes, in the form's own shape; empty values are left out */
export function buildSearchSubmit(from: string, to: string, form: SearchForm, values: Record<string, string>): Element {
	const filled = form.fields.filter((field) => values[field.var]?.trim());
	if (!form.dataForm) {
		return xml('iq', { type: 'set', from, to }, searchQuery(...filled.map((field) => xml(field.var, {}, values[field.var].trim()))));
	}
	return xml(
		'iq',
		{ type: 'set', from, to },
		searchQuery(
			xml(
				'x',
				{ xmlns: NS_DATA_FORMS, type: 'submit' },
				...form.hidden.map((field) =>
					xml(
						'field',
						{ var: field.var, ...(field.var === 'FORM_TYPE' && { type: 'hidden' }) },
						...field.values.map((value) => xml('value', {}, value)),
					),
				),
				...filled.map((field) => xml('field', { var: field.var }, xml('value', {}, values[field.var].trim()))),
			),
		),
	);
}

/** The users a `jabber:iq:search` result lists, from a data form result or from legacy items; an item without a JID is left out */
export function parseSearchResults(result: Element): SearchResults {
	const query = result.getChild('query', NS_SEARCH);
	if (!query) {
		return { columns: [], items: [] };
	}
	const form = parseDataForm(query);
	if (form) {
		const columns = form.reported.filter((column) => column.var !== 'jid' && column.type !== 'hidden');
		return {
			columns: columns.map(({ var: name, label }) => ({ var: name, ...(label && { label }) })),
			items: form.items.flatMap((fields) => {
				const jid = fields.find((field) => field.var === 'jid')?.values[0];
				return jid
					? [
							{
								jid,
								fields: Object.fromEntries(
									fields.filter((field) => field.var !== 'jid').map((field) => [field.var, field.values.join(', ')]),
								),
							},
						]
					: [];
			}),
		};
	}
	const items = query.getChildren('item').filter((item) => !!item.attrs.jid);
	const present = LEGACY_FIELDS.filter((name) => items.some((item) => item.getChild(name)));
	return {
		columns: present.map((name) => ({ var: name })),
		items: items.map((item) => ({
			jid: item.attrs.jid,
			fields: Object.fromEntries(present.flatMap((name) => (item.getChild(name) ? [[name, item.getChildText(name) ?? '']] : []))),
		})),
	};
}

const resultFor = (iq: Element, query: Element): Element =>
	xml('iq', { from: iq.attrs.to, to: iq.attrs.from, id: iq.attrs.id, type: 'result' }, query);

const formField = (name: keyof UserSearchQuery, label: string): Element => xml('field', { var: name, type: 'text-single', label });

/** This server's search form: nickname, first and last name, in both XEP-0055 shapes (R7) */
export function buildUserSearchForm(iq: Element): Element {
	return resultFor(
		iq,
		searchQuery(
			xml('instructions', {}, 'Fill in a field to search for users of this server.'),
			xml('first'),
			xml('last'),
			xml('nick'),
			xml(
				'x',
				{ xmlns: NS_DATA_FORMS, type: 'form' },
				xml('title', {}, 'User directory'),
				xml('instructions', {}, 'Fill in a field to search for users of this server.'),
				xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, NS_SEARCH)),
				formField('nick', 'Nickname'),
				formField('first', 'First name'),
				formField('last', 'Last name'),
			),
		),
	);
}

/** What a search request asks for, in either XEP-0055 shape; empty values are left out */
export function parseUserSearchQuery(iq: Element): { query: UserSearchQuery; dataForm: boolean } {
	const payload = iq.getChild('query', NS_SEARCH);
	const form = payload && parseDataForm(payload);
	const valueOf = (name: keyof UserSearchQuery): string | undefined =>
		(form ? form.fields.find((field) => field.var === name)?.values[0] : payload?.getChildText(name))?.trim() || undefined;
	const query: UserSearchQuery = {};
	for (const name of ['nick', 'first', 'last'] as const) {
		const value = valueOf(name);
		if (value) {
			query[name] = value;
		}
	}
	return { query, dataForm: !!form };
}

/** The users a search found, at most {@link USER_SEARCH_MAX_RESULTS}, in the shape the request used (R7) */
export function buildUserSearchResults(iq: Element, hits: UserSearchHit[], dataForm: boolean): Element {
	const shown = hits.slice(0, USER_SEARCH_MAX_RESULTS);
	if (!dataForm) {
		return resultFor(
			iq,
			searchQuery(
				...shown.map((hit) =>
					xml('item', { jid: hit.jid }, xml('first', {}, hit.first ?? ''), xml('last', {}, hit.last ?? ''), xml('nick', {}, hit.nick)),
				),
			),
		);
	}
	const value = (name: string, text: string | undefined): Element => xml('field', { var: name }, xml('value', {}, text ?? ''));
	return resultFor(
		iq,
		searchQuery(
			xml(
				'x',
				{ xmlns: NS_DATA_FORMS, type: 'result' },
				xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, NS_SEARCH)),
				xml(
					'reported',
					{},
					xml('field', { var: 'jid', type: 'jid-single', label: 'JID' }),
					xml('field', { var: 'nick', type: 'text-single', label: 'Nickname' }),
					xml('field', { var: 'first', type: 'text-single', label: 'First name' }),
					xml('field', { var: 'last', type: 'text-single', label: 'Last name' }),
				),
				...shown.map((hit) =>
					xml('item', {}, value('jid', hit.jid), value('nick', hit.nick), value('first', hit.first), value('last', hit.last)),
				),
			),
		),
	);
}

/**
 * Answers user searches on this server's domain while user search is on and the integration layer can search
 * (fmn-spiral-6 remote-rooms R7); anything else is left to the registry's `service-unavailable`.
 */
export function registerUserSearch(registry: IqRegistry, config: ResolvedXMPPServerConfig): void {
	const answers = (iq: Element): boolean =>
		iq.attrs.to === config.domain && config.userSearchOn() && !!config.delegates.searchUsers && !!iq.attrs.from;

	registry.register('get', 'query', NS_SEARCH, (iq) => (answers(iq) ? buildUserSearchForm(iq) : undefined));
	registry.register('set', 'query', NS_SEARCH, async (iq) => {
		const { searchUsers } = config.delegates;
		if (!searchUsers || !answers(iq)) {
			return undefined;
		}
		const { query, dataForm } = parseUserSearchQuery(iq);
		if (!Object.keys(query).length) {
			return buildStanzaError(iq, 'not-acceptable', 'modify', 'Fill in at least one field');
		}
		const hits = await searchUsers({ query, requesterJid: iq.attrs.from.split('/')[0], limit: USER_SEARCH_MAX_RESULTS });
		return buildUserSearchResults(iq, hits, dataForm);
	});
}
