import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as exchange from '@rocket.chat/exchange';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const watchMultiple = mocks.fn<(keys: string[], callback: () => Promise<void>) => unknown>();
const settings = { get: mocks.fn<(key: string) => unknown>(), watchMultiple };
const DAY = 24 * 60 * 60 * 1000;

const midnight = new Date('2026-08-31T00:00:00Z');

const registry = requireFresh<typeof import('@rocket.chat/exchange/dist/registry')>(require, '@rocket.chat/exchange/dist/registry');
const { detachExchangeProvider, getCalendarSyncWindow, getExchangeProvider, isServerSyncEnabled } = registry;

describe('Exchange provider registry', () => {
	let registerExchangeProviderWatchers: (typeof import('./ExchangeProviderRegistry'))['registerExchangeProviderWatchers'];

	before(() => {
		mock.module('../../../../server/settings', { exports: { settings } });
		mock.module('@rocket.chat/exchange', { exports: { ...exchange, ...registry } });
		({ registerExchangeProviderWatchers } = requireFresh<typeof import('./ExchangeProviderRegistry')>(
			require,
			'./ExchangeProviderRegistry',
		));
	});

	after(() => {
		mock.restoreAll();
	});

	describe('sync window length', () => {
		beforeEach(() => {
			mocks.clearAllMocks();
			registerExchangeProviderWatchers();
		});

		(
			[
				['the configured length', 2, 2],
				['zero, which would sync nothing at all', 0, 2],
				['a fractional value the int field should not have allowed', 0.5, 2],
				['a negative value', -12, 1],
				['more than the hard limit of a week', 5000, 7],
			] as const
		).forEach(([scenario, configured, expectedDays]) => {
			it(`uses ${scenario}`, () => {
				settings.get.mockReturnValue(configured);

				expect(getCalendarSyncWindow(midnight, 0).end).toEqual(new Date(midnight.getTime() + expectedDays * DAY));
			});
		});

		it('defaults when the setting is missing rather than producing an invalid range', () => {
			settings.get.mockReturnValue(undefined);

			expect(getCalendarSyncWindow(midnight, 0).end).toEqual(new Date(midnight.getTime() + 2 * DAY));
		});
	});

	describe('provider selection', () => {
		const configured = (over: Record<string, unknown> = {}) => {
			const values: Record<string, unknown> = {
				Outlook_Calendar_Enabled: true,
				Exchange_Mode: 'server',
				Exchange_Sync_Provider: 'graph',
				Exchange_Graph_Tenant_Id: 'contoso',
				Exchange_Graph_Client_Id: 'client',
				Exchange_Graph_Client_Secret: 'secret',
				Exchange_EWS_Url: 'https://exchange.corp.example/EWS/Exchange.asmx',
				Exchange_EWS_Username: 'CORP\\svc',
				Exchange_EWS_Password: 'pw',
				Exchange_EWS_Auth_Method: 'ntlm',
				...over,
			};
			settings.get.mockImplementation((key: string) => values[key] as string);
		};

		const rebuild = () => {
			registerExchangeProviderWatchers();
			watchMultiple.mock.calls[watchMultiple.mock.calls.length - 1][1]();
		};

		beforeEach(() => {
			mocks.clearAllMocks();
			detachExchangeProvider();
		});

		['graph', 'ews'].forEach((providerId) => {
			it(`builds the ${providerId} provider when it is the configured type`, () => {
				configured({ Exchange_Sync_Provider: providerId });

				rebuild();

				expect(getExchangeProvider().id).toBe(providerId);
			});
		});

		(
			[
				['the integration is off', { Outlook_Calendar_Enabled: false }],
				['the mode is legacy', { Exchange_Mode: 'legacy' }],
				['the configured type is not one we implement', { Exchange_Sync_Provider: 'imap' }],
			] as const
		).forEach(([scenario, over]) => {
			it(`builds nothing when ${scenario}`, () => {
				configured(over);

				rebuild();

				expect(isServerSyncEnabled()).toBe(false);
				expect(getExchangeProvider).toThrow(expect.objectContaining({ code: 'not-configured' }));
			});
		});
	});
});
