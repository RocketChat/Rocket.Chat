import type { DateRange } from '../definition/types.js';
import { MAX_CONTACT_PHOTO_BYTES } from '../sync/limits.js';
import { ExchangeEwsProvider } from './ExchangeEwsProvider.js';
import type { IEwsTransport } from './IEwsTransport.js';

const T = 'http://schemas.microsoft.com/exchange/services/2006/types';
const M = 'http://schemas.microsoft.com/exchange/services/2006/messages';
const E = 'http://schemas.microsoft.com/exchange/services/2006/errors';

const soap = (body: string, prefix = 'soap') =>
	`<?xml version="1.0" encoding="utf-8"?><${prefix}:Envelope xmlns:${prefix}="http://schemas.xmlsoap.org/soap/envelope/" xmlns:t="${T}" xmlns:m="${M}"><${prefix}:Body>${body}</${prefix}:Body></${prefix}:Envelope>`;

const okResponse = (inner: string) => soap(`<m:ResponseMessages><m:ResponseCode>NoError</m:ResponseCode>${inner}</m:ResponseMessages>`);

const calendarViewOk = (...ids: string[]) =>
	okResponse(
		`<m:RootFolder><t:Items>${ids.map((id) => `<t:CalendarItem><t:ItemId Id="${id}"/></t:CalendarItem>`).join('')}</t:Items></m:RootFolder>`,
	);

// A transport that replays queued responses and records what it was asked to send.
class FakeTransport implements IEwsTransport {
	public sent: string[] = [];

	constructor(private responses: string[]) {}

	async post(soapEnvelope: string): Promise<string> {
		this.sent.push(soapEnvelope);
		const next = this.responses.shift();
		if (next === undefined) {
			throw new Error(`FakeTransport ran out of responses after ${this.sent.length} calls`);
		}
		return next;
	}

	close = jest.fn();
}

const timeWindow = { start: new Date('2026-08-21T00:00:00Z'), end: new Date('2026-08-22T00:00:00Z') };

const cursorFor = (syncState: string, window: DateRange = timeWindow) =>
	`${window.start.toISOString()}|${window.end.toISOString()}|${syncState}`;

const MAILBOX = 'user@corp.example';

describe('ExchangeEwsProvider', () => {
	it('closes its transport when cleaned up', () => {
		const transport = new FakeTransport([]);

		new ExchangeEwsProvider(transport).cleanup();

		expect(transport.close).toHaveBeenCalledTimes(1);
	});

	describe('testConnection', () => {
		const SERVICE_ACCOUNT = 'svc@corp.example';

		it('resolves the service account, with no impersonation header', async () => {
			const transport = new FakeTransport([okResponse('<m:ResolutionSet TotalItemsInView="1"/>')]);

			await expect(new ExchangeEwsProvider(transport, SERVICE_ACCOUNT).testConnection()).resolves.toBeUndefined();

			expect(transport.sent[0]).toContain('<m:ResolveNames');
			expect(transport.sent[0]).toContain(SERVICE_ACCOUNT);
			expect(transport.sent[0]).not.toContain('<t:ExchangeImpersonation>');
		});

		it('treats an unresolvable name as success, because the round trip already proved the credentials', async () => {
			const transport = new FakeTransport([
				soap('<m:ResponseMessages><m:ResponseCode>ErrorNameResolutionNoResults</m:ResponseCode></m:ResponseMessages>'),
			]);

			await expect(new ExchangeEwsProvider(transport, SERVICE_ACCOUNT).testConnection()).resolves.toBeUndefined();
		});

		it('still fails on a genuine authorization problem', async () => {
			const transport = new FakeTransport([
				soap('<m:ResponseMessages><m:ResponseCode>ErrorAccessDenied</m:ResponseCode></m:ResponseMessages>'),
			]);

			await expect(new ExchangeEwsProvider(transport, SERVICE_ACCOUNT).testConnection()).rejects.toMatchObject({
				code: 'authorization-failed',
			});
		});
	});

	describe('impersonation', () => {
		it('sends an ExchangeImpersonation header naming the target mailbox', async () => {
			const transport = new FakeTransport([okResponse('<m:Changes/>')]);

			await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow, cursorFor('S0'));

			expect(transport.sent[0]).toContain('<t:ExchangeImpersonation>');
			expect(transport.sent[0]).toContain(`<t:PrimarySmtpAddress>${MAILBOX}</t:PrimarySmtpAddress>`);
		});

		it('escapes the mailbox so a stray ampersand cannot break the envelope', async () => {
			const AMBIGUOUS_MAILBOX = 'a&b@corp.example';

			const transport = new FakeTransport([okResponse('<m:Changes/>')]);

			await new ExchangeEwsProvider(transport).listEvents(AMBIGUOUS_MAILBOX, timeWindow, cursorFor('S0'));

			expect(transport.sent[0]).toContain('a&amp;b@corp.example');
			expect(transport.sent[0]).not.toContain(AMBIGUOUS_MAILBOX);
		});

		it('pins the request server version and asks for UTC', async () => {
			const transport = new FakeTransport([okResponse('<m:Changes/>')]);

			await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow, cursorFor('S0'));

			expect(transport.sent[0]).toContain('<t:RequestServerVersion Version="Exchange2013"/>');
			expect(transport.sent[0]).toContain('<t:TimeZoneDefinition Id="UTC"/>');
		});
	});

	describe('listEvents', () => {
		it('addresses the calendar directly, with no folder lookup of its own', async () => {
			const transport = new FakeTransport([
				okResponse('<m:SyncState>S2</m:SyncState><m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes/>'),
				okResponse('<m:SyncState>S3</m:SyncState><m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes/>'),
			]);
			const provider = new ExchangeEwsProvider(transport);

			await provider.listEvents(MAILBOX, timeWindow, cursorFor('S1'));
			await provider.listEvents(MAILBOX, timeWindow, cursorFor('S2'));

			expect(transport.sent).toHaveLength(2);
			expect(transport.sent[0]).not.toContain('<m:FindFolder');
			expect(transport.sent[0]).toContain('<m:SyncFolderId><t:DistinguishedFolderId Id="calendar"/></m:SyncFolderId>');
			expect(transport.sent[0]).toContain(`<m:SyncState>S1</m:SyncState>`);
			expect(transport.sent[1]).toContain(`<m:SyncState>S2</m:SyncState>`);
		});

		it('omits SyncState on an initial sync', async () => {
			const transport = new FakeTransport([okResponse('<m:Changes/>'), calendarViewOk()]);

			await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			expect(transport.sent[0]).not.toContain('<m:SyncState>');
		});

		it('drains the delta pages, carrying the last sync state, and expands the window once', async () => {
			const transport = new FakeTransport([
				okResponse(
					`<m:SyncState>S1</m:SyncState><m:IncludesLastItemInRange>false</m:IncludesLastItemInRange><m:Changes><t:Create><t:ItemId Id="STILL-THERE"/></t:Create></m:Changes>`,
				),
				okResponse('<m:SyncState>S2</m:SyncState><m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes/>'),
				calendarViewOk('STILL-THERE'),
				okResponse(
					'<m:Items><t:CalendarItem><t:ItemId Id="STILL-THERE"/><t:Start>2026-08-21T10:00:00Z</t:Start></t:CalendarItem></m:Items>',
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			expect(page).toMatchObject({ cursor: cursorFor('S2'), hasMore: false, coverage: 'full' });
			expect(transport.sent.filter((body) => body.includes('<m:SyncFolderItems'))).toHaveLength(2);
			expect(transport.sent.filter((body) => body.includes('<m:CalendarView'))).toHaveLength(1);
		});

		it('takes a full window snapshot once anything changed, deletions included', async () => {
			const DELETED_ID = 'GONE';
			const SURVIVING_ID = 'STILL-THERE';

			const transport = new FakeTransport([
				okResponse(
					`<m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes><t:Delete><t:ItemId Id="${DELETED_ID}"/></t:Delete></m:Changes>`,
				),
				calendarViewOk(SURVIVING_ID),
				okResponse(
					`<m:Items><t:CalendarItem><t:ItemId Id="${SURVIVING_ID}"/><t:Start>2026-08-21T10:00:00Z</t:Start></t:CalendarItem></m:Items>`,
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			// The delete record is never surfaced: the caller removes what is absent from a complete set.
			expect(page.coverage).toBe('full');
			expect(page.items.map((event) => event?.externalId)).toEqual([SURVIVING_ID]);
		});

		it('reports nothing and skips the snapshot when the delta is empty and the window has not moved', async () => {
			const transport = new FakeTransport([
				okResponse(`<m:SyncState>S2</m:SyncState><m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes/>`),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow, cursorFor('S1'));

			expect(page).toMatchObject({ items: [], cursor: cursorFor('S2'), coverage: 'delta' });
			// Just the probe. An empty delta must not cost a window fetch.
			expect(transport.sent).toHaveLength(1);
		});

		it('snapshots an empty delta anyway when the cursor was issued for another window', async () => {
			const CALENDAR_ITEM = 'ALREADY-THERE';
			const transport = new FakeTransport([
				okResponse('<m:SyncState>S1</m:SyncState><m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes/>'),
				calendarViewOk(CALENDAR_ITEM),
				okResponse(
					`<m:Items><t:CalendarItem><t:ItemId Id="${CALENDAR_ITEM}"/><t:Start>2026-08-21T10:00:00Z</t:Start></t:CalendarItem></m:Items>`,
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(
				MAILBOX,
				timeWindow,
				cursorFor('S0', { start: new Date('2026-08-20T00:00:00Z'), end: new Date('2026-08-21T00:00:00Z') }),
			);

			expect(page.coverage).toBe('full');
			expect(page.items.map((event) => event?.externalId)).toEqual([CALENDAR_ITEM]);
		});

		it('fetches detail for created and updated items and normalizes them', async () => {
			const ITEM_ID = 'ITEM-1';
			const SUBJECT = 'Sprint review';
			const DESCRIPTION = 'Agenda here';
			const START = '2026-08-21T10:00:00Z';
			const END = '2026-08-21T11:00:00Z';
			const REMINDER_MINUTES = 15;

			const transport = new FakeTransport([
				okResponse(
					`<m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes><t:Create><t:CalendarItem><t:ItemId Id="${ITEM_ID}"/></t:CalendarItem></t:Create></m:Changes>`,
				),
				calendarViewOk(ITEM_ID),
				okResponse(
					'<m:Items><t:CalendarItem>' +
						`<t:ItemId Id="${ITEM_ID}"/>` +
						`<t:Subject>${SUBJECT}</t:Subject>` +
						`<t:Body BodyType="Text">${DESCRIPTION}</t:Body>` +
						`<t:Start>${START}</t:Start>` +
						`<t:End>${END}</t:End>` +
						'<t:IsCancelled>false</t:IsCancelled>' +
						'<t:LegacyFreeBusyStatus>Busy</t:LegacyFreeBusyStatus>' +
						`<t:ReminderMinutesBeforeStart>${REMINDER_MINUTES}</t:ReminderMinutesBeforeStart>` +
						'</t:CalendarItem></m:Items>',
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			expect(page.items).toEqual([
				{
					kind: 'upsert',
					externalId: ITEM_ID,
					subject: SUBJECT,
					description: DESCRIPTION,
					startTime: new Date(START),
					endTime: new Date(END),
					isCancelled: false,
					busy: true,
					reminderMinutesBeforeStart: REMINDER_MINUTES,
				},
			]);
		});

		it('leaves out the lead minutes of an item whose reminder is off', async () => {
			const ITEM_ID = 'ITEM-1';

			const transport = new FakeTransport([
				okResponse(
					`<m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes><t:Create><t:CalendarItem><t:ItemId Id="${ITEM_ID}"/></t:CalendarItem></t:Create></m:Changes>`,
				),
				calendarViewOk(ITEM_ID),
				okResponse(
					'<m:Items><t:CalendarItem>' +
						`<t:ItemId Id="${ITEM_ID}"/>` +
						'<t:Start>2026-08-21T10:00:00Z</t:Start>' +
						'<t:ReminderIsSet>false</t:ReminderIsSet>' +
						'<t:ReminderMinutesBeforeStart>15</t:ReminderMinutesBeforeStart>' +
						'</t:CalendarItem></m:Items>',
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents('user@corp.example', timeWindow);

			expect(page.items[0]).not.toHaveProperty('reminderMinutesBeforeStart');
		});

		it.each([
			['Free', false],
			['Tentative', false],
			['OOF', false],
			['Busy', true],
		])('treats LegacyFreeBusyStatus %s as busy=%s, matching the Graph provider', async (status, expected) => {
			const transport = new FakeTransport([
				okResponse(
					'<m:IncludesLastItemInRange>true</m:IncludesLastItemInRange><m:Changes><t:Create><t:CalendarItem><t:ItemId Id="I"/></t:CalendarItem></t:Create></m:Changes>',
				),
				calendarViewOk('I'),
				okResponse(
					`<m:Items><t:CalendarItem><t:ItemId Id="I"/><t:Start>2026-08-21T10:00:00Z</t:Start><t:LegacyFreeBusyStatus>${status}</t:LegacyFreeBusyStatus></t:CalendarItem></m:Items>`,
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			expect(page.items[0]).toMatchObject({ busy: expected });
		});
	});

	describe('recurring series', () => {
		const WINDOW_START = '2026-08-24T00:00:00Z';
		const WINDOW_END = '2026-08-31T00:00:00Z';

		const timeWindow = { start: new Date(WINDOW_START), end: new Date(WINDOW_END) };

		const MASTER_ID = 'MASTER-1';
		const OCCURRENCE_ID = 'OCC-1';
		const OTHER_OCCURRENCE_ID = 'OCC-2';

		const item = (id: string, start: string, type: string) =>
			`<t:CalendarItem><t:ItemId Id="${id}"/><t:Subject>Standup</t:Subject><t:Start>${start}</t:Start>` +
			`<t:End>${start}</t:End><t:CalendarItemType>${type}</t:CalendarItemType></t:CalendarItem>`;

		it('stores the expanded occurrences, never the master', async () => {
			const transport = new FakeTransport([
				okResponse(`<m:Changes><t:Update><t:ItemId Id="${MASTER_ID}"/></t:Update></m:Changes>`),
				calendarViewOk(OCCURRENCE_ID, OTHER_OCCURRENCE_ID),
				okResponse(
					`<m:Items>${item(OCCURRENCE_ID, '2026-08-24T09:00:00Z', 'Occurrence')}${item(OTHER_OCCURRENCE_ID, '2026-08-25T09:00:00Z', 'Occurrence')}</m:Items>`,
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			expect(page.items.map((event) => 'externalId' in event && event.externalId)).toEqual([OCCURRENCE_ID, OTHER_OCCURRENCE_ID]);
			expect(transport.sent[1]).toContain(`<m:CalendarView StartDate="${WINDOW_START}" EndDate="${WINDOW_END}"`);
			expect(transport.sent[1]).toContain('<t:DistinguishedFolderId Id="calendar"/>');
		});

		it('drops a master that reaches the detail fetch, since its Start is only the first occurrence', async () => {
			const transport = new FakeTransport([
				okResponse(`<m:Changes><t:Update><t:ItemId Id="${MASTER_ID}"/></t:Update></m:Changes>`),
				calendarViewOk(MASTER_ID, OCCURRENCE_ID),
				okResponse(
					`<m:Items>${item(MASTER_ID, '2026-08-24T09:00:00Z', 'RecurringMaster')}${item(OCCURRENCE_ID, '2026-08-25T09:00:00Z', 'Occurrence')}</m:Items>`,
				),
			]);

			const page = await new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow);

			expect(page.items.map((event) => 'externalId' in event && event.externalId)).toEqual([OCCURRENCE_ID]);
		});
	});

	describe('throttling', () => {
		const serverBusy = (backOffMs: number) =>
			soap(
				'<s:Fault><faultstring>The server cannot service this request right now. Try again later.</faultstring><detail>' +
					`<e:ResponseCode xmlns:e="${E}">ErrorServerBusy</e:ResponseCode>` +
					`<t:MessageXml><t:Value Name="BackOffMilliseconds">${backOffMs}</t:Value></t:MessageXml>` +
					'</detail></s:Fault>',
				's',
			);

		beforeEach(() => {
			jest.useFakeTimers();
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it('waits the back-off Exchange asked for, then sends the same request again', async () => {
			const transport = new FakeTransport([serverBusy(2000), okResponse('<m:Changes/>')]);

			const sync = new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow, cursorFor('S0'));

			await jest.advanceTimersByTimeAsync(1999);
			expect(transport.sent).toHaveLength(1);

			await jest.advanceTimersByTimeAsync(1);
			await sync;
			expect(transport.sent).toEqual([transport.sent[0], transport.sent[0]]);
		});

		it('gives up with rate-limited when the back-off does not fit the budget, and sends nothing more while it holds', async () => {
			const transport = new FakeTransport([serverBusy(300000)]);
			const provider = new ExchangeEwsProvider(transport);

			await expect(provider.listEvents(MAILBOX, timeWindow, cursorFor('S0'))).rejects.toMatchObject({ code: 'rate-limited' });
			await expect(provider.listContacts(MAILBOX, 'contacts')).rejects.toMatchObject({ code: 'rate-limited' });

			expect(transport.sent).toHaveLength(1);
		});
	});

	describe('error channels', () => {
		it.each(['s', 'soap', 'SOAP-ENV'])('surfaces a SOAP fault sent with the %s prefix', async (prefix) => {
			const transport = new FakeTransport([soap(`<${prefix}:Fault><faultstring>Bad request</faultstring></${prefix}:Fault>`, prefix)]);

			await expect(new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow)).rejects.toMatchObject({
				code: 'unexpected-response',
				message: 'Exchange rejected the request',
			});
		});

		it('reads the code out of a fault detail, so an unknown mailbox is never an empty calendar', async () => {
			const transport = new FakeTransport([
				soap(
					'<s:Fault><faultstring>The specified object was not found in the store.</faultstring><detail>' +
						`<e:ResponseCode xmlns:e="${E}">ErrorNonExistentMailbox</e:ResponseCode>` +
						'</detail></s:Fault>',
					's',
				),
			]);

			await expect(new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow)).rejects.toMatchObject({
				code: 'mailbox-not-found',
			});
		});

		it.each([
			['ErrorAccessDenied', 'authorization-failed'],
			['ErrorImpersonateUserDenied', 'authorization-failed'],
			['ErrorNonExistentMailbox', 'mailbox-not-found'],
			['ErrorInvalidSyncStateData', 'sync-state-invalid'],
		])('maps the per-item ResponseCode %s to %s', async (responseCode, code) => {
			const transport = new FakeTransport([
				soap(`<m:ResponseMessages><m:ResponseCode>${responseCode}</m:ResponseCode></m:ResponseMessages>`),
			]);

			await expect(new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow)).rejects.toMatchObject({ code });
		});

		it('rejects a proxy error page instead of reading it as an empty calendar', async () => {
			// Well formed HTML parses as XML and matches nothing, so without the envelope guard this reads as an empty calendar.
			const transport = new FakeTransport(['<html><body>502 Bad Gateway</body></html>']);

			await expect(new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow)).rejects.toMatchObject({
				code: 'unexpected-response',
				message: 'Exchange returned a document that is not a SOAP envelope',
			});
		});

		it('rejects an Envelope that is not in a SOAP namespace', async () => {
			const transport = new FakeTransport(['<Envelope xmlns="urn:acme:portal"><Body/></Envelope>']);

			await expect(new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow)).rejects.toMatchObject({
				code: 'unexpected-response',
				message: 'Exchange returned a document that is not a SOAP envelope',
			});
		});

		it('rejects a body that is not XML at all', async () => {
			const transport = new FakeTransport(['502 Bad Gateway']);

			await expect(new ExchangeEwsProvider(transport).listEvents(MAILBOX, timeWindow)).rejects.toMatchObject({
				code: 'unexpected-response',
				message: 'Exchange returned a body that is not valid XML',
			});
		});
	});

	describe('listContacts', () => {
		const DEFAULT_CONTACTS_FOLDER_ID = 'contacts';
		const GIVEN_NAME = 'John';
		const SURNAME = 'Doe';
		const CONTACT_NAME = `${GIVEN_NAME} ${SURNAME}`;
		const CONTACT_ID = 'c1';
		const OTHER_CONTACT_ID = 'c2';

		const changes = (inner: string, over: { syncState?: string; last?: boolean } = {}) =>
			okResponse(
				`<m:SyncState>${over.syncState ?? 'state-1'}</m:SyncState><m:IncludesLastItemInRange>${
					over.last === false ? 'false' : 'true'
				}</m:IncludesLastItemInRange><m:Changes>${inner}</m:Changes>`,
			);

		const created = (...ids: string[]) => ids.map((id) => `<t:Create><t:Contact><t:ItemId Id="${id}"/></t:Contact></t:Create>`).join('');

		const removed = (...ids: string[]) => ids.map((id) => `<t:Delete><t:ItemId Id="${id}"/></t:Delete>`).join('');

		const contactItems = (...contacts: string[]) => okResponse(`<m:Items>${contacts.join('')}</m:Items>`);

		const contact = (id: string, inner = `<t:DisplayName>${CONTACT_NAME}</t:DisplayName>`) =>
			`<t:Contact><t:ItemId Id="${id}"/>${inner}</t:Contact>`;

		const listContactsAnswering = async (responses: string[]) => {
			const transport = new FakeTransport(responses);
			const page = await new ExchangeEwsProvider(transport).listContacts(MAILBOX, DEFAULT_CONTACTS_FOLDER_ID);

			return { page, transport };
		};

		it('loads the fields in a second call, because the delta only carries ids', async () => {
			const { page, transport } = await listContactsAnswering([changes(created(CONTACT_ID)), contactItems(contact(CONTACT_ID))]);

			expect(transport.sent[0]).toContain('<m:SyncFolderItems');
			expect(transport.sent[1]).toContain('<m:GetItem');
			expect(page.items).toMatchObject([
				{ kind: 'upsert', externalId: CONTACT_ID, folderId: DEFAULT_CONTACTS_FOLDER_ID, displayName: CONTACT_NAME },
			]);
		});

		it('loads a page of more than 100 changes 100 at a time, keeping every contact', async () => {
			const ids = Array.from({ length: 250 }, (_, i) => `c${i}`);
			const chunks = [ids.slice(0, 100), ids.slice(100, 200), ids.slice(200)];

			const { page, transport } = await listContactsAnswering([
				changes(created(...ids)),
				...chunks.map((chunk) => contactItems(...chunk.map((id) => contact(id)))),
			]);

			const requested = transport.sent.slice(1).map((body) => [...body.matchAll(/<t:ItemId Id="([^"]+)"/g)].map(([, id]) => id));
			expect(requested).toEqual(chunks);
			expect(page.items.map(({ externalId }) => externalId)).toEqual(ids);
		});

		it('avoids the second call when nothing changed', async () => {
			const { page, transport } = await listContactsAnswering([changes('')]);

			expect(transport.sent).toHaveLength(1);
			expect(page.items).toEqual([]);
		});

		it('reports a deleted contact without having to load it', async () => {
			const { page, transport } = await listContactsAnswering([changes(removed(CONTACT_ID))]);

			expect(transport.sent).toHaveLength(1);
			expect(page.items).toEqual([{ kind: 'deleted', externalId: CONTACT_ID, folderId: DEFAULT_CONTACTS_FOLDER_ID }]);
		});

		it('reads the keyed dictionaries EWS stores addresses and numbers in', async () => {
			const WORK_EMAIL = 'john@corp.example';
			const HOME_EMAIL = 'john@home.example';
			const MOBILE_PHONE = '+5491123456789';
			const BUSINESS_PHONE = '+541143211000';

			const { page } = await listContactsAnswering([
				changes(created(CONTACT_ID)),
				contactItems(
					contact(
						CONTACT_ID,
						`<t:DisplayName>${CONTACT_NAME}</t:DisplayName>
						<t:EmailAddresses><t:Entry Key="EmailAddress1">${WORK_EMAIL}</t:Entry><t:Entry Key="EmailAddress2">${HOME_EMAIL}</t:Entry></t:EmailAddresses>
						<t:PhoneNumbers><t:Entry Key="MobilePhone">${MOBILE_PHONE}</t:Entry><t:Entry Key="BusinessPhone2">${BUSINESS_PHONE}</t:Entry></t:PhoneNumbers>`,
					),
				),
			]);

			expect(page.items[0]).toMatchObject({
				emails: [{ address: WORK_EMAIL }, { address: HOME_EMAIL }],
				phones: [
					{ raw: MOBILE_PHONE, label: 'mobile' },
					{ raw: BUSINESS_PHONE, label: 'business' },
				],
			});
		});

		it('reads the categories, which arrive as a list of strings rather than a dictionary', async () => {
			const CATEGORIES = ['Suppliers', 'VIP'];
			const { page } = await listContactsAnswering([
				changes(created(CONTACT_ID)),
				contactItems(
					contact(
						CONTACT_ID,
						`<t:DisplayName>${CONTACT_NAME}</t:DisplayName><t:Categories>${CATEGORIES.map(
							(category) => `<t:String>${category}</t:String>`,
						).join('')}</t:Categories>`,
					),
				),
			]);

			expect(page.items[0]).toMatchObject({ categories: CATEGORIES });
		});

		it('reads the Outlook favorite, which EWS only carries as an extended property', async () => {
			const favoriteProperty = (value: string) =>
				`<t:DisplayName>${CONTACT_NAME}</t:DisplayName><t:ExtendedProperty><t:ExtendedFieldURI DistinguishedPropertySetId="Address" PropertyName="IsFavorite" PropertyType="Boolean"/><t:Value>${value}</t:Value></t:ExtendedProperty>`;

			const { page, transport } = await listContactsAnswering([
				changes(created(CONTACT_ID, OTHER_CONTACT_ID)),
				contactItems(contact(CONTACT_ID, favoriteProperty('true')), contact(OTHER_CONTACT_ID, favoriteProperty('false'))),
			]);

			expect(transport.sent[1]).toContain('PropertyName="IsFavorite"');
			expect(page.items[0]).toMatchObject({ favorite: true });
			expect(page.items[1]).not.toHaveProperty('favorite');
		});

		it('names a contact by its parts, then by an address, when EWS sends no display name', async () => {
			const ONLY_EMAIL = 'only@corp.example';
			const { page } = await listContactsAnswering([
				changes(created(CONTACT_ID, OTHER_CONTACT_ID)),
				contactItems(
					contact(CONTACT_ID, `<t:GivenName>${GIVEN_NAME}</t:GivenName><t:Surname>${SURNAME}</t:Surname>`),
					contact(OTHER_CONTACT_ID, `<t:EmailAddresses><t:Entry Key="EmailAddress1">${ONLY_EMAIL}</t:Entry></t:EmailAddresses>`),
				),
			]);

			const displayNames = page.items.map((item) => (item.kind === 'upsert' ? item.displayName : undefined));
			expect(displayNames).toEqual([CONTACT_NAME, ONLY_EMAIL]);
		});

		it('skips a contact with nothing to resolve it by rather than storing it nameless', async () => {
			const { page } = await listContactsAnswering([
				changes(created(CONTACT_ID, OTHER_CONTACT_ID)),
				contactItems(contact(CONTACT_ID, ''), contact(OTHER_CONTACT_ID)),
			]);

			expect(page.items.map(({ externalId }) => externalId)).toEqual([OTHER_CONTACT_ID]);
		});

		it('never claims to have read the folder whole', async () => {
			const { page } = await listContactsAnswering([changes(created(CONTACT_ID)), contactItems(contact(CONTACT_ID))]);

			expect(page.coverage).toBe('delta');
		});
	});

	describe('getContactPhotos', () => {
		const CONTACT_ID = 'c1';
		const PHOTO_ID = 'att-1';

		const JPEG = Buffer.from([0xff, 0xd8, 0xff]).toString('base64');

		const attachmentsOf = (...contacts: { id: string; attachments: string[] }[]) =>
			okResponse(
				`<m:Items>${contacts
					.map(
						({ id, attachments }) => `<t:Contact><t:ItemId Id="${id}"/><t:Attachments>${attachments.join('')}</t:Attachments></t:Contact>`,
					)
					.join('')}</m:Items>`,
			);

		const fileAttachment = (id: string, isPhoto: boolean) =>
			`<t:FileAttachment><t:AttachmentId Id="${id}"/><t:IsContactPhoto>${isPhoto}</t:IsContactPhoto></t:FileAttachment>`;

		const attachmentContent = (id: string, content = JPEG) =>
			`<t:FileAttachment><t:AttachmentId Id="${id}"/><t:Content>${content}</t:Content></t:FileAttachment>`;

		const photoContent = (id: string, over: { content?: string; contentType?: string } = {}) =>
			okResponse(
				`<m:Attachments><t:FileAttachment><t:AttachmentId Id="${id}"/>${
					over.contentType === undefined ? '' : `<t:ContentType>${over.contentType}</t:ContentType>`
				}<t:Content>${over.content ?? JPEG}</t:Content></t:FileAttachment></m:Attachments>`,
			);

		const getContactPhotosAnswering = async (responses: string[], ids = [CONTACT_ID]) => {
			const transport = new FakeTransport(responses);
			const photos = [];
			for await (const photo of new ExchangeEwsProvider(transport).getContactPhotos(MAILBOX, 'default', ids)) {
				photos.push(photo);
			}

			return { photos, transport };
		};

		it('finds the picture attachment first, then reads its bytes', async () => {
			const DEFAULT_CONTENT_TYPE = 'image/jpeg';

			const { photos, transport } = await getContactPhotosAnswering([
				attachmentsOf({ id: CONTACT_ID, attachments: [fileAttachment(PHOTO_ID, true)] }),
				photoContent(PHOTO_ID),
			]);

			expect(transport.sent[0]).toContain('<m:GetItem');
			expect(transport.sent[1]).toContain('<m:GetAttachment');
			expect(photos).toMatchObject([{ externalId: CONTACT_ID, contentType: DEFAULT_CONTENT_TYPE }]);
		});

		it('ignores the ordinary attachments a contact may also carry', async () => {
			const DOCUMENT_ID = 'cv.pdf';

			const { photos, transport } = await getContactPhotosAnswering([
				attachmentsOf({ id: CONTACT_ID, attachments: [fileAttachment(DOCUMENT_ID, false)] }),
			]);

			expect(transport.sent).toHaveLength(1);
			expect(photos).toEqual([]);
		});

		it('ties each photo back to the contact it was found on', async () => {
			const OTHER_CONTACT_ID = 'c2';
			const OTHER_PHOTO_ID = 'att-2';

			const { photos } = await getContactPhotosAnswering(
				[
					attachmentsOf(
						{ id: CONTACT_ID, attachments: [fileAttachment(PHOTO_ID, true)] },
						{ id: OTHER_CONTACT_ID, attachments: [fileAttachment(OTHER_PHOTO_ID, true)] },
					),
					okResponse(`<m:Attachments>${attachmentContent(OTHER_PHOTO_ID)}${attachmentContent(PHOTO_ID)}</m:Attachments>`),
				],
				[CONTACT_ID, OTHER_CONTACT_ID],
			);

			expect(photos.map(({ externalId }) => externalId)).toEqual([OTHER_CONTACT_ID, CONTACT_ID]);
		});

		it('skips a photo above the size cap rather than storing it', async () => {
			const { photos } = await getContactPhotosAnswering([
				attachmentsOf({ id: CONTACT_ID, attachments: [fileAttachment(PHOTO_ID, true)] }),
				photoContent(PHOTO_ID, { content: Buffer.alloc(MAX_CONTACT_PHOTO_BYTES + 1).toString('base64') }),
			]);

			expect(photos).toEqual([]);
		});

		it('skips an attachment that came back without content', async () => {
			const { photos } = await getContactPhotosAnswering([
				attachmentsOf({ id: CONTACT_ID, attachments: [fileAttachment(PHOTO_ID, true)] }),
				photoContent(PHOTO_ID, { content: '' }),
			]);

			expect(photos).toEqual([]);
		});
	});
});
