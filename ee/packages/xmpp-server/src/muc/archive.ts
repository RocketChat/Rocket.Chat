import type Element from 'ltx/lib/Element';

import type { MucArchivedMessage } from '../config';
import { xml } from '../xml/build';
import { NS_DATA_FORMS, NS_DELAY, NS_FORWARD, NS_MAM, NS_OCCUPANT_ID, NS_RSM } from '../xml/namespaces';
import { securityLabelChildren } from '../xml/securityLabel';

/** The page a query asks for when it names no size, and the largest it may ask for (fmn-spiral-6 history R6) */
export const DEFAULT_ARCHIVE_PAGE = 50;
export const MAX_ARCHIVE_PAGE = 100;

/** An archive query as the room reads it (XEP-0313 section 4, XEP-0059) */
export type ArchiveQuery = {
	queryId?: string;
	start?: Date;
	end?: Date;
	/** Page past the message with this archive id */
	after?: string;
	/** Page up to the message with this archive id */
	before?: string;
	/** Read the page from the end of the archive: `<before/>` without an id */
	fromEnd: boolean;
	max: number;
};

/** Why a query cannot be read, as the stanza error that answers it */
export type ArchiveQueryError = { condition: 'bad-request' | 'feature-not-implemented'; text: string };

const parseDate = (value: string | undefined): Date | undefined | 'invalid' => {
	if (value === undefined || value === '') {
		return undefined;
	}
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? 'invalid' : date;
};

/** Reads an archive query; a filter or paging option this room does not support is an error, never ignored (R6). */
export function parseArchiveQuery(query: Element): ArchiveQuery | ArchiveQueryError {
	const form = query.getChild('x', NS_DATA_FORMS);
	const fields = new Map<string, string>();
	for (const field of form?.getChildren('field') ?? []) {
		fields.set(field.attrs.var ?? '', field.getChildText('value') ?? '');
	}
	const formType = fields.get('FORM_TYPE');
	if (form && formType !== undefined && formType !== NS_MAM) {
		return { condition: 'bad-request', text: `Unknown form ${formType}` };
	}
	const unsupported = [...fields.keys()].filter((name) => !['FORM_TYPE', 'start', 'end'].includes(name));
	if (unsupported.length) {
		return { condition: 'feature-not-implemented', text: `Unsupported filter: ${unsupported.join(', ')}` };
	}
	const start = parseDate(fields.get('start'));
	const end = parseDate(fields.get('end'));
	if (start === 'invalid' || end === 'invalid') {
		return { condition: 'bad-request', text: 'start and end must be XEP-0082 date-times' };
	}

	const set = query.getChild('set', NS_RSM);
	if (set?.getChild('index')) {
		return { condition: 'feature-not-implemented', text: 'Paging by index is not supported' };
	}
	const maxText = set?.getChildText('max');
	if (maxText !== undefined && maxText !== null && !/^\d+$/.test(maxText)) {
		return { condition: 'bad-request', text: 'max must be a count' };
	}
	const before = set?.getChild('before');
	const after = set?.getChildText('after') || undefined;
	const beforeId = before?.getText() || undefined;

	return {
		...(query.attrs.queryid && { queryId: query.attrs.queryid }),
		...(start && { start }),
		...(end && { end }),
		...(after && { after }),
		...(beforeId && { before: beforeId }),
		fromEnd: !!before && !beforeId,
		max: Math.min(MAX_ARCHIVE_PAGE, maxText ? Number(maxText) : DEFAULT_ARCHIVE_PAGE),
	};
}

/** One archived message, forwarded to the requester as a query result (XEP-0313 section 4.2, XEP-0297) */
export function buildArchiveResult(params: {
	roomJid: string;
	to: string;
	queryId?: string;
	message: MucArchivedMessage;
	securityLabel?: Element;
	/** XEP-0421 */
	occupantId?: string;
}): Element {
	const { roomJid, to, queryId, message, securityLabel, occupantId } = params;
	return xml(
		'message',
		{ from: roomJid, to },
		xml(
			'result',
			{ xmlns: NS_MAM, queryid: queryId, id: message.id },
			xml(
				'forwarded',
				{ xmlns: NS_FORWARD },
				xml('delay', { xmlns: NS_DELAY, stamp: message.ts.toISOString() }),
				xml(
					'message',
					{ xmlns: 'jabber:client', from: `${roomJid}/${message.nick}`, type: 'groupchat' },
					xml('body', {}, message.body),
					securityLabelChildren(securityLabel),
					occupantId ? xml('occupant-id', { xmlns: NS_OCCUPANT_ID, id: occupantId }) : undefined,
				),
			),
		),
	);
}

/** The answer that closes a query: the ids of the first and last results sent, and whether the archive has no more (XEP-0313 section 4.3) */
export function buildArchiveFin(iq: Element, sent: MucArchivedMessage[], complete: boolean): Element {
	const set = xml('set', { xmlns: NS_RSM });
	if (sent.length) {
		set.cnode(xml('first', {}, sent[0].id));
		set.cnode(xml('last', {}, sent[sent.length - 1].id));
	} else {
		set.cnode(xml('count', {}, '0'));
	}
	return xml(
		'iq',
		{ type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from },
		xml('fin', { xmlns: NS_MAM, ...(complete && { complete: 'true' }) }, set),
	);
}

/** The form a client fills to filter a query (XEP-0313 section 5.1.1) */
export function buildArchiveForm(iq: Element): Element {
	const field = (name: string, type: string, value?: string) =>
		xml('field', { var: name, type }, value === undefined ? undefined : xml('value', {}, value));
	return xml(
		'iq',
		{ type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from },
		xml(
			'query',
			{ xmlns: NS_MAM },
			xml(
				'x',
				{ xmlns: NS_DATA_FORMS, type: 'form' },
				field('FORM_TYPE', 'hidden', NS_MAM),
				field('start', 'text-single'),
				field('end', 'text-single'),
			),
		),
	);
}
