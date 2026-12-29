import type { ExtendedFetchOptions, Response } from '@rocket.chat/server-fetch';

import type { IExchangeProvider } from '../definition/IExchangeProvider.js';
import type {
	ContactFolder,
	ContactFolderListing,
	DateRange,
	EventPage,
	ExchangeContact,
	ExchangeContactEmail,
	ExchangeContactPhoto,
	ExchangeContactPhone,
	ExchangeEvent,
	ExchangeProviderCapabilities,
	Page,
} from '../definition/types.js';
import { ExchangeError, isExchangeError } from '../errors.js';
import { fetchGraphWithRetry } from '../http/fetchGraphWithRetry.js';
import { logger } from '../logger.js';
import { MAX_CONTACT_PHOTO_BYTES } from '../sync/limits.js';
import { DEFAULT_GRAPH_HOST, GraphTokenClient } from './GraphTokenClient.js';
import type { GraphTokenClientConfig } from './GraphTokenClient.js';

const GRAPH_API_VERSION = 'v1.0';

const REQUEST_TIMEOUT_MS = 30000;

/** Outlook takes at most four requests at once from one app on one mailbox. */
const MASTER_FETCH_BATCH_SIZE = 4;

const CACHED_SERIES_MASTERS_TTL_MS = 5 * 60 * 1000;

/** Without this, Graph answers in the mailbox's own timezone with the zone in a sibling field. */
const PREFER_UTC = 'outlook.timezone="UTC"';

/** Graph's default delta page is small and undocumented, and the page caps downstream count pages, not items. */
const PREFER_PAGE_SIZE = 'odata.maxpagesize=100';

/** Pinned rather than left to Graph, so the page cap below is worth a number we know. Matches EWS. */
const CONTACT_FOLDER_PAGE_SIZE = 100;

/** The walk spends a request per folder on top of paging, so this bounds the whole tree. A backstop, not a working limit. */
const MAX_FOLDER_REQUESTS = 200;

const DEFAULT_CONTACT_FOLDER_ID = 'default';

const CONTACT_FIELDS =
	'id,displayName,givenName,surname,companyName,emailAddresses,mobilePhone,businessPhones,homePhones,categories,officeLocation';

/** Graph's own ceiling, not a tuning knob: a `$batch` carrying more than 20 requests is rejected */
const GRAPH_BATCH_SIZE = 20;

type GraphDateTimeTimeZone = {
	dateTime?: unknown;
	timeZone?: unknown;
};

type GraphEvent = {
	'id'?: unknown;
	'type'?: unknown;
	'seriesMasterId'?: unknown;
	'subject'?: unknown;
	'bodyPreview'?: unknown;
	'body'?: { content?: unknown };
	'start'?: GraphDateTimeTimeZone;
	'end'?: GraphDateTimeTimeZone;
	'isCancelled'?: unknown;
	'showAs'?: unknown;
	'isReminderOn'?: unknown;
	'reminderMinutesBeforeStart'?: unknown;
	'@removed'?: unknown;
};

type GraphDeltaResponse = {
	'value'?: unknown;
	'@odata.nextLink'?: unknown;
	'@odata.deltaLink'?: unknown;
};

type GraphContactFolder = {
	id?: unknown;
	displayName?: unknown;
};

type GraphContact = {
	'id'?: unknown;
	'displayName'?: unknown;
	'givenName'?: unknown;
	'surname'?: unknown;
	'companyName'?: unknown;
	'emailAddresses'?: unknown;
	'mobilePhone'?: unknown;
	'businessPhones'?: unknown;
	'homePhones'?: unknown;
	'categories'?: unknown;
	'officeLocation'?: unknown;
	'@removed'?: unknown;
};

type GraphBatchResponse = {
	responses?: Array<{
		id: string;
		status: number;
		headers?: Record<string, string>;
		body?: string;
	}>;
};

/**
 * Graph sends `2026-08-21T10:00:00.0000000` with no zone suffix. Since we always request UTC, the marker
 * is appended rather than letting the runtime guess the server's local zone.
 */
export const parseGraphDateTime = (value: GraphDateTimeTimeZone | undefined): Date | undefined => {
	if (!value || typeof value.dateTime !== 'string' || !value.dateTime) {
		return undefined;
	}

	const raw = value.dateTime;
	const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(raw);
	const parsed = new Date(hasZone ? raw : `${raw}Z`);

	return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const asString = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);

// Graph gives one number as a bare string and the rest as arrays, so both arrive here.
const asStringArray = (value: unknown): string[] =>
	(Array.isArray(value) ? value : [value]).map((entry) => asString(entry)).filter((entry): entry is string => entry !== undefined);

const toPhones = (value: unknown, label: string): ExchangeContactPhone[] => asStringArray(value).map((raw) => ({ raw, label }));

const toEmails = (value: unknown): ExchangeContactEmail[] =>
	(Array.isArray(value) ? value : [])
		.map((entry) => asString((entry as { address?: unknown } | null)?.address))
		.filter((address): address is string => address !== undefined)
		.map((address) => ({ address }));

export class MicrosoftGraphProvider implements IExchangeProvider {
	public readonly id = 'graph' as const;

	public readonly capabilities: ExchangeProviderCapabilities = {
		supportsWebhooks: true,
		syncsFavorites: false,
	};

	private readonly tokenClient: GraphTokenClient;

	private readonly configuredGraphHost: string;

	private readonly cachedSeriesMastersByNextLink = new Map<string, { cachedMasters: Map<string, GraphEvent>; storedAt: number }>();

	constructor(config: GraphTokenClientConfig, tokenClient = new GraphTokenClient(config)) {
		this.tokenClient = tokenClient;
		this.configuredGraphHost = config.graphHost || DEFAULT_GRAPH_HOST;
	}

	private get graphHost(): string {
		try {
			return new URL(this.configuredGraphHost).origin;
		} catch {
			throw new ExchangeError('endpoint-not-recognized', 'The configured host is not a Microsoft endpoint', {
				detail: this.configuredGraphHost,
			});
		}
	}

	public async testConnection(): Promise<void> {
		await this.tokenClient.getAccessToken();
	}

	public async listEvents(mailbox: string, timeWindow: DateRange, cursor?: string): Promise<EventPage> {
		const payload = await this.requestJson<GraphDeltaResponse>(
			cursor ?? this.calendarViewDeltaUrl(mailbox, timeWindow),
			{ headers: { Prefer: `${PREFER_UTC}, ${PREFER_PAGE_SIZE}` } },
			{ delta: true },
		);

		const raw = Array.isArray(payload.value) ? (payload.value as GraphEvent[]) : [];
		const nextLink = asString(payload['@odata.nextLink']);
		const cachedMasters = this.takeCachedSeriesMasters(cursor);
		const { events, unresolvedSeries } = await this.resolveSeries(mailbox, raw, cachedMasters);

		if (nextLink) {
			this.cachedSeriesMastersByNextLink.set(nextLink, { cachedMasters, storedAt: Date.now() });
		}

		return {
			items: events.map((event) => this.toExchangeEvent(event)).filter((event): event is ExchangeEvent => event !== undefined),
			// A `nextLink` resumes this round, a `deltaLink` opens the next one. Both come back as the cursor.
			cursor: nextLink ?? asString(payload['@odata.deltaLink']),
			hasMore: Boolean(nextLink),
			coverage: unresolvedSeries.length ? 'partial' : 'delta',
			resyncedSeries: this.resyncedSeries(raw),
			unresolvedSeries,
		};
	}

	public async listContactFolders(mailbox: string): Promise<ContactFolderListing> {
		const folders: ContactFolder[] = [{ id: DEFAULT_CONTACT_FOLDER_ID, displayName: 'Contacts' }];

		// Graph lists one level per call where EWS hands over the tree
		const pending = [this.contactFoldersUrl(mailbox)];

		for (let request = 0; request < pending.length; request++) {
			if (request >= MAX_FOLDER_REQUESTS) {
				logger.error({ msg: 'Graph contact folders paged out, the rest of them will not sync', mailbox, listed: folders.length });

				return { folders, complete: false };
			}

			const payload = await this.requestJson<GraphDeltaResponse>(pending[request]);
			const raw = Array.isArray(payload.value) ? (payload.value as GraphContactFolder[]) : [];

			for (const folder of raw) {
				const id = asString(folder.id);

				if (!id) {
					logger.warn({ msg: 'Skipping Graph contact folder without an id' });
					continue;
				}

				folders.push({ id, displayName: asString(folder.displayName) ?? '' });
				pending.push(this.contactFoldersUrl(mailbox, id));
			}

			const nextLink = asString(payload['@odata.nextLink']);

			if (nextLink) {
				pending.push(nextLink);
			}
		}

		return { folders, complete: true };
	}

	public async listContacts(mailbox: string, folderId: string, cursor?: string): Promise<Page<ExchangeContact>> {
		const payload = await this.requestJson<GraphDeltaResponse>(
			cursor ?? this.contactsDeltaUrl(mailbox, folderId),
			{ headers: { Prefer: PREFER_PAGE_SIZE } },
			{ delta: true },
		);

		const raw = Array.isArray(payload.value) ? (payload.value as GraphContact[]) : [];
		const nextLink = asString(payload['@odata.nextLink']);

		return {
			items: raw
				.map((contact) => this.toExchangeContact(contact, folderId))
				.filter((contact): contact is ExchangeContact => contact !== undefined),
			cursor: nextLink ?? asString(payload['@odata.deltaLink']),
			hasMore: Boolean(nextLink),
			coverage: 'delta',
		};
	}

	public async *getContactPhotos(mailbox: string, folderId: string, externalIds: string[]): AsyncIterable<ExchangeContactPhoto> {
		const batchUrl = `${this.graphHost}/${GRAPH_API_VERSION}/$batch`;
		const contactsPath = this.contactsPath(mailbox, folderId);
		let failedStatus: number | undefined;

		for (let i = 0; i < externalIds.length; i += GRAPH_BATCH_SIZE) {
			const chunk = externalIds.slice(i, i + GRAPH_BATCH_SIZE);
			const batch: ExchangeContactPhoto[] = [];
			let throttled = false;

			const batchPayload = {
				requests: chunk.map((externalId) => ({
					id: externalId,
					method: 'GET',
					url: `${contactsPath}/${encodeURIComponent(externalId)}/photo/$value`,
				})),
			};

			const batchResult = await this.requestJson<GraphBatchResponse>(batchUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(batchPayload),
			});

			for (const res of batchResult.responses ?? []) {
				if (res.status === 429) {
					throttled = true;
					continue;
				}

				if (res.status === 404) {
					batch.push({ kind: 'deleted', externalId: res.id });
					continue;
				}

				if (res.status !== 200) {
					failedStatus ??= res.status;
					continue;
				}

				if (!res.body) {
					continue;
				}

				const base64Length = res.body.length;
				if (!base64Length) {
					continue;
				}

				let padding = 0;
				if (res.body.endsWith('==')) {
					padding = 2;
				} else if (res.body.endsWith('=')) {
					padding = 1;
				}

				const estimatedByteLength = (base64Length * 3) / 4 - padding;
				if (estimatedByteLength > MAX_CONTACT_PHOTO_BYTES) {
					logger.warn({
						msg: 'Skipping a Graph contact photo above the size cap (pre-allocation check)',
						externalId: res.id,
						bytes: estimatedByteLength,
					});
					continue;
				}

				const data = new Uint8Array(Buffer.from(res.body, 'base64'));

				if (!data.byteLength) {
					continue;
				}

				const contentType = res.headers?.['Content-Type'] ?? res.headers?.['content-type'] ?? 'image/jpeg';

				batch.push({
					kind: 'upsert',
					externalId: res.id,
					data,
					contentType,
				});
			}

			yield* batch;

			if (throttled) {
				throw new ExchangeError('mailbox-rate-limited', 'Microsoft Graph throttled the contact photos of this mailbox');
			}
		}

		if (failedStatus !== undefined) {
			throw new ExchangeError('unexpected-response', `Microsoft Graph answered a contact photo read with ${failedStatus}`);
		}
	}

	private contactFoldersUrl(mailbox: string, parentId?: string): string {
		const scope = parentId ? `contactFolders/${encodeURIComponent(parentId)}/childFolders` : 'contactFolders';

		return `${this.graphHost}/${GRAPH_API_VERSION}/users/${encodeURIComponent(
			mailbox,
		)}/${scope}?$select=id,displayName&$top=${CONTACT_FOLDER_PAGE_SIZE}`;
	}

	private contactsPath(mailbox: string, folderId: string): string {
		const scope = folderId === DEFAULT_CONTACT_FOLDER_ID ? 'contacts' : `contactFolders/${encodeURIComponent(folderId)}/contacts`;

		return `/users/${encodeURIComponent(mailbox)}/${scope}`;
	}

	private contactsDeltaUrl(mailbox: string, folderId: string): string {
		return `${this.graphHost}/${GRAPH_API_VERSION}${this.contactsPath(mailbox, folderId)}/delta?$select=${CONTACT_FIELDS}`;
	}

	private toExchangeContact(contact: GraphContact, folderId: string): ExchangeContact | undefined {
		const externalId = asString(contact.id);
		if (!externalId) {
			logger.warn({ msg: 'Skipping Graph contact without an id' });
			return undefined;
		}

		if (contact['@removed']) {
			return { kind: 'deleted', externalId, folderId };
		}

		const emails = toEmails(contact.emailAddresses);
		const categories = asStringArray(contact.categories);
		const phones = [
			...toPhones(contact.mobilePhone, 'mobile'),
			...toPhones(contact.businessPhones, 'business'),
			...toPhones(contact.homePhones, 'home'),
		];

		const givenName = asString(contact.givenName);
		const surname = asString(contact.surname);
		const companyName = asString(contact.companyName);
		const officeLocation = asString(contact.officeLocation);

		const fullName = [givenName, surname].filter(Boolean).join(' ');
		const displayName = asString(contact.displayName) || fullName || emails[0]?.address || phones[0]?.raw;

		if (!displayName) {
			logger.warn({ msg: 'Skipping Graph contact with nothing to resolve it by', externalId });
			return undefined;
		}

		return {
			kind: 'upsert',
			externalId,
			folderId,
			displayName,
			...(givenName && { givenName }),
			...(surname && { surname }),
			...(companyName && { companyName }),
			...(officeLocation && { officeLocation }),
			emails,
			phones,
			categories,
		};
	}

	/** The cached masters of the read continued by `cursor`, or none when `cursor` starts a read. */
	private takeCachedSeriesMasters(cursor: string | undefined): Map<string, GraphEvent> {
		const now = Date.now();
		for (const [nextLink, { storedAt }] of this.cachedSeriesMastersByNextLink) {
			if (now - storedAt > CACHED_SERIES_MASTERS_TTL_MS) {
				this.cachedSeriesMastersByNextLink.delete(nextLink);
			}
		}

		const carried = cursor ? this.cachedSeriesMastersByNextLink.get(cursor) : undefined;

		if (cursor) {
			this.cachedSeriesMastersByNextLink.delete(cursor);
		}

		return carried?.cachedMasters ?? new Map<string, GraphEvent>();
	}

	/**
	 * Turns a delta page into the events of the window. A recurring series arrives as its master plus one
	 * stub per occurrence: the stub carries the times and nothing else, so it is read on top of its master,
	 * and the master itself is dropped because the occurrences are what happens in the window.
	 */
	private async resolveSeries(
		mailbox: string,
		raw: GraphEvent[],
		cachedMasters: Map<string, GraphEvent>,
	): Promise<{ events: GraphEvent[]; unresolvedSeries: string[] }> {
		for (const event of raw) {
			const id = asString(event.id);
			if (id && event.type === 'seriesMaster') {
				cachedMasters.set(id, event);
			}
		}

		const missing = new Set<string>();
		for (const event of raw) {
			const masterId = asString(event.seriesMasterId);
			if (masterId && !event['@removed'] && !cachedMasters.has(masterId)) {
				missing.add(masterId);
			}
		}

		const ids = [...missing];
		for (let i = 0; i < ids.length; i += MASTER_FETCH_BATCH_SIZE) {
			const fetched = await Promise.all(
				ids.slice(i, i + MASTER_FETCH_BATCH_SIZE).map(async (id) => [id, await this.fetchSeriesMaster(mailbox, id)] as const),
			);

			for (const [id, master] of fetched) {
				if (master) {
					cachedMasters.set(id, master);
				}
			}
		}

		const resolved: GraphEvent[] = [];
		const unresolvedSeries: string[] = [];

		for (const event of raw) {
			if (event.type === 'seriesMaster' && !event['@removed']) {
				continue;
			}

			const masterId = asString(event.seriesMasterId);

			if (!masterId || event['@removed']) {
				resolved.push(event);
				continue;
			}

			const master = cachedMasters.get(masterId);

			if (!master) {
				unresolvedSeries.push(masterId);
				continue;
			}

			// Spread order is intended anything the occurrence states itself wins over the series
			resolved.push({ ...master, ...event });
		}

		if (unresolvedSeries.length) {
			logger.warn({
				msg: 'Occurrences left out of this round, so the stored events keep what they have',
				mailbox,
				unresolved: unresolvedSeries.length,
			});
		}

		return { events: resolved, unresolvedSeries };
	}

	/**
	 * The series this page re-expanded. Only a master that came in the page itself counts: one we had to
	 * fetch means the page held occurrences without it, which says nothing about the ones it left out.
	 */
	private resyncedSeries(raw: GraphEvent[]): string[] {
		const ids = new Set<string>();

		for (const event of raw) {
			const id = asString(event.id);
			if (id && event.type === 'seriesMaster' && !event['@removed']) {
				ids.add(id);
			}
		}

		return [...ids];
	}

	private async fetchSeriesMaster(mailbox: string, id: string): Promise<GraphEvent | undefined> {
		const url = `${this.graphHost}/${GRAPH_API_VERSION}/users/${encodeURIComponent(mailbox)}/events/${encodeURIComponent(id)}`;

		try {
			return await this.requestJson<GraphEvent>(url, { headers: { Prefer: PREFER_UTC } });
		} catch (err) {
			if (isExchangeError(err) && err.code === 'mailbox-rate-limited') {
				throw err;
			}

			logger.warn({ msg: 'Could not read the series master of a recurring event', mailbox, masterId: id, err });
			return undefined;
		}
	}

	private calendarViewDeltaUrl(mailbox: string, timeWindow: DateRange): string {
		const params = new URLSearchParams({
			startDateTime: timeWindow.start.toISOString(),
			endDateTime: timeWindow.end.toISOString(),
		});

		return `${this.graphHost}/${GRAPH_API_VERSION}/users/${encodeURIComponent(mailbox)}/calendarView/delta?${params.toString()}`;
	}

	private toExchangeEvent(event: GraphEvent): ExchangeEvent | undefined {
		const externalId = asString(event.id);
		if (!externalId) {
			logger.warn({ msg: 'Skipping Graph event without an id' });
			return undefined;
		}

		if (event['@removed']) {
			return { kind: 'deleted', externalId };
		}

		const startTime = parseGraphDateTime(event.start);
		if (!startTime) {
			logger.warn({ msg: 'Skipping Graph event without a parseable start time', externalId });
			return undefined;
		}

		const endTime = parseGraphDateTime(event.end);
		const description = asString(event.body?.content) ?? asString(event.bodyPreview) ?? '';

		return {
			kind: 'upsert',
			externalId,
			...(asString(event.seriesMasterId) && { seriesMasterId: asString(event.seriesMasterId) }),
			subject: asString(event.subject) ?? '',
			description,
			startTime,
			...(endTime && { endTime }),
			isCancelled: event.isCancelled === true,
			busy: event.showAs === 'busy',
			...(event.isReminderOn !== false &&
				typeof event.reminderMinutesBeforeStart === 'number' && {
					reminderMinutesBeforeStart: event.reminderMinutesBeforeStart,
				}),
		};
	}

	private async requestJson<T>(
		url: string,
		init: Omit<ExtendedFetchOptions, 'ignoreSsrfValidation' | 'allowList'> = {},
		{ delta = false }: { delta?: boolean } = {},
	): Promise<T> {
		let response = await this.authorizedFetch(url, init);

		if (response.status === 401) {
			this.tokenClient.invalidate();
			response = await this.authorizedFetch(url, init);
		}

		if (!response.ok) {
			throw await this.toError(response, url, delta);
		}

		const payload = (await response.json().catch(() => undefined)) as T | undefined;
		if (payload === undefined) {
			throw new ExchangeError('unexpected-response', 'Microsoft Graph returned a body that is not JSON');
		}

		return payload;
	}

	private async authorizedFetch(url: string, init: Omit<ExtendedFetchOptions, 'ignoreSsrfValidation' | 'allowList'>): Promise<Response> {
		const token = await this.tokenClient.getAccessToken();

		return fetchGraphWithRetry(
			url,
			{
				...init,
				headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` },
				timeout: REQUEST_TIMEOUT_MS,
				ignoreSsrfValidation: false,
				allowList: this.tokenClient.allowList,
			},
			{ perMailbox: true },
		);
	}

	private async toError(response: Response, url: string, delta: boolean): Promise<ExchangeError> {
		const detail = (await response.text().catch(() => undefined))?.slice(0, 500);

		logger.warn({ msg: 'Microsoft Graph request failed', status: response.status, url });

		// Only a delta query has a sync state that Graph can expire
		if (delta && response.status === 410) {
			return new ExchangeError('sync-state-invalid', 'The stored delta link is no longer valid and must be reset', { detail });
		}

		switch (response.status) {
			case 401:
				return new ExchangeError('authentication-failed', 'Microsoft Graph rejected the access token', { detail });
			case 403:
				return new ExchangeError('authorization-failed', 'The app registration is not allowed to read this mailbox', { detail });
			case 404:
				return new ExchangeError('mailbox-not-found', 'Microsoft Graph could not find the mailbox', { detail });
			default:
				return new ExchangeError('unexpected-response', `Microsoft Graph returned ${response.status}`, { detail });
		}
	}
}
