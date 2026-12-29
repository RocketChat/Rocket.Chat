import { DOMParser } from '@xmldom/xmldom';

import type { ExchangeErrorCode } from '../errors.js';
import { ExchangeError } from '../errors.js';

export const TYPES_NS = 'http://schemas.microsoft.com/exchange/services/2006/types';
export const MESSAGES_NS = 'http://schemas.microsoft.com/exchange/services/2006/messages';
/** Where a SOAP fault names its `ResponseCode`. An operation uses `MESSAGES_NS` for the same element. */
export const ERRORS_NS = 'http://schemas.microsoft.com/exchange/services/2006/errors';

/**
 *  The last one is an error, kept here deliberately since a batched `GetItem` asks about ids a previous `FindItem` returned,
 *  so an item deleted in between is a race rather than a fault, and failing the batch would discard the items that are still there
 */
const BENIGN_RESPONSE_CODES = new Set(['NoError', 'ErrorNameResolutionMultipleResults', 'ErrorItemNotFound']);

const RESPONSE_CODE_TO_ERROR: Record<string, { code: ExchangeErrorCode; message: string }> = {
	ErrorAccessDenied: { code: 'authorization-failed', message: 'The service account is not allowed to access this mailbox' },
	ErrorImpersonateUserDenied: {
		code: 'authorization-failed',
		message: 'The service account lacks the ApplicationImpersonation role for this mailbox',
	},
	ErrorImpersonationDenied: { code: 'authorization-failed', message: 'Impersonation was denied by the Exchange server' },
	ErrorNonExistentMailbox: { code: 'mailbox-not-found', message: 'The mailbox does not exist on this Exchange server' },
	ErrorNameResolutionNoResults: { code: 'mailbox-not-found', message: 'Exchange could not resolve the mailbox address' },
	ErrorInvalidSyncStateData: { code: 'sync-state-invalid', message: 'The stored sync state is no longer valid and must be reset' },
	ErrorServerBusy: { code: 'rate-limited', message: 'Exchange is throttling the service account' },
};

const parseXml = (xml: string): Document => {
	let fatal: string | undefined;

	const parsed = new DOMParser({
		errorHandler: {
			fatalError: (err: unknown) => {
				fatal = err instanceof Error ? err.message : String(err);
			},
		},
	}).parseFromString(xml, 'text/xml');

	if (fatal || !parsed?.documentElement) {
		throw new ExchangeError('unexpected-response', 'Exchange returned a body that is not valid XML', {
			detail: fatal,
		});
	}

	return parsed;
};

export const textOf = (node: Element | null | undefined): string | undefined => {
	const value = node?.textContent?.trim();
	return value || undefined;
};

export const firstByTag = (scope: Document | Element, ns: string, tag: string): Element | undefined =>
	scope.getElementsByTagNameNS(ns, tag)[0] ?? undefined;

export const allByTag = (scope: Document | Element, ns: string, tag: string): Element[] =>
	Array.from(scope.getElementsByTagNameNS(ns, tag) as unknown as ArrayLike<Element>);

export const attributeOf = (scope: Document | Element | undefined, tag: string, attribute: string): string | undefined => {
	const found = scope && firstByTag(scope, TYPES_NS, tag);
	return found?.getAttribute(attribute) ?? undefined;
};

/** Several contact fields are keyed dictionaries rather than plain lists */
export const dictionaryEntries = (scope: Element, tag: string): { key: string; value: string }[] => {
	const dictionary = firstByTag(scope, TYPES_NS, tag);

	if (!dictionary) {
		return [];
	}

	return allByTag(dictionary, TYPES_NS, 'Entry')
		.map((entry) => ({ key: entry.getAttribute('Key') ?? '', value: textOf(entry) ?? '' }))
		.filter(({ value }) => value);
};

export const parseEwsDateTime = (value: string | undefined): Date | undefined => {
	if (!value) {
		return undefined;
	}

	// We ask for UTC through `TimeZoneContext`, so a value arriving without a zone is still UTC. Reading it
	// as local time would shift the event by the host offset, silently
	const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value);
	const parsed = new Date(hasZone ? value : `${value}Z`);

	return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const responseCodesIn = (scope: Document | Element): Element[] => [
	...allByTag(scope, MESSAGES_NS, 'ResponseCode'),
	...allByTag(scope, ERRORS_NS, 'ResponseCode'),
];

const messageXmlValue = (scope: Document | Element, name: string): string | undefined =>
	textOf(allByTag(scope, TYPES_NS, 'Value').find((node) => node.getAttribute('Name') === name));

const backOffMsIn = (scope: Document | Element): number | undefined => {
	const ms = Number.parseInt(messageXmlValue(scope, 'BackOffMilliseconds') ?? '', 10);

	return Number.isFinite(ms) && ms >= 0 ? ms : undefined;
};

/** Exchange can also report throttling as an `ErrorInternalServerError` whose inner error is `ErrorServerBusy`. */
const unwrapServerBusy = (code: string, scope: Document | Element): string =>
	code === 'ErrorInternalServerError' && messageXmlValue(scope, 'InnerErrorResponseCode') === 'ErrorServerBusy' ? 'ErrorServerBusy' : code;

/** A batch is resent whole, so it waits out the longest back-off among its throttled messages. */
const longestBackOffIn = (doc: Document): number | undefined => {
	const backOffs = responseCodesIn(doc).flatMap((node) => {
		const message = node.parentNode as Element;
		const backOffMs = unwrapServerBusy(textOf(node) ?? '', message) === 'ErrorServerBusy' ? backOffMsIn(message) : undefined;

		return backOffMs === undefined ? [] : [backOffMs];
	});

	return backOffs.length ? Math.max(...backOffs) : undefined;
};

const toExchangeError = (
	code: string,
	detail: string | undefined,
	scope: Document | Element,
	retryAfterMs = backOffMsIn(scope),
): ExchangeError => {
	const mapped = RESPONSE_CODE_TO_ERROR[unwrapServerBusy(code, scope)];

	return mapped
		? new ExchangeError(mapped.code, mapped.message, { detail: detail ?? code, retryAfterMs })
		: new ExchangeError('unexpected-response', `Exchange returned ${code}`, { detail });
};

/**
 * Exchange returns faults with HTTP 500, so the transport cannot tell them from a real server error. Matched
 * by local name because the prefix is the server's choice: Exchange sends `s:Fault`, which a lookup for
 * `soap:Fault` never sees, and missing the fault is what makes a rejected mailbox read as an empty calendar.
 */
const assertNoSoapFault = (doc: Document): void => {
	const fault = firstByTag(doc, '*', 'Fault');
	if (!fault) {
		return;
	}

	const reason = textOf(fault.getElementsByTagName('faultstring')[0]) ?? textOf(firstByTag(fault, MESSAGES_NS, 'MessageText'));
	const code = textOf(responseCodesIn(fault)[0]);

	if (code) {
		throw toExchangeError(code, reason?.slice(0, 300), fault);
	}

	throw new ExchangeError('unexpected-response', 'Exchange rejected the request', {
		detail: (reason ?? 'Unknown SOAP fault').slice(0, 300),
	});
};

const assertNoResponseCodeErrors = (doc: Document): void => {
	for (const node of responseCodesIn(doc)) {
		const code = textOf(node);
		if (!code || BENIGN_RESPONSE_CODES.has(code)) {
			continue;
		}

		const message = node.parentNode as Element;
		throw toExchangeError(code, textOf(firstByTag(message, MESSAGES_NS, 'MessageText')), message, longestBackOffIn(doc));
	}
};

const SOAP_ENVELOPE_NAMESPACES = new Set(['http://schemas.xmlsoap.org/soap/envelope/', 'http://www.w3.org/2003/05/soap-envelope']);

const assertIsSoapEnvelope = (doc: Document): void => {
	const root = doc.documentElement;
	const localName = root.localName ?? root.nodeName.replace(/^.*:/, '');

	if (localName !== 'Envelope' || !SOAP_ENVELOPE_NAMESPACES.has(root.namespaceURI ?? '')) {
		throw new ExchangeError('unexpected-response', 'Exchange returned a document that is not a SOAP envelope', {
			detail: `root element was <${root.nodeName}> in ${root.namespaceURI ?? 'no namespace'}`,
		});
	}
};

/**
 * Shared across every operation because EWS reports failure two ways, and handling only the first is how
 * a partial failure gets read as success:
 *
 * 1. A SOAP fault, when the whole request was rejected.
 * 2. A per-item `ResponseCode` inside an HTTP 200, when some items succeeded and others did not.
 */
export const parseEwsResponse = (xml: string): Document => {
	const doc = parseXml(xml);
	assertIsSoapEnvelope(doc);
	assertNoSoapFault(doc);
	assertNoResponseCodeErrors(doc);
	return doc;
};
