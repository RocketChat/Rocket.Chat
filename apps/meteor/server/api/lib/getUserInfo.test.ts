import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';
import type { CachedSettings } from '../../settings/CachedSettings';

const mockInfoVersion = sinon.stub().returns('7.5.0');

const settings = new Map<string, unknown>();

let getUserInfo: typeof import('./getUserInfo').getUserInfo;

describe('getUserInfo', () => {
	let originalRuntime: PropertyDescriptor | undefined;
	before(() => {
		originalRuntime = Object.getOwnPropertyDescriptor(globalThis, '__meteor_runtime_config__');
		mock.module('../../../rocketchat.info', {
			exports: {
				Info: {
					get version() {
						return mockInfoVersion();
					},
				},
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: {
					getByRegexp(_id) {
						return [...settings].filter(([key]) => key.match(_id)) as any;
					},
					get(_id) {
						return settings.get(_id) as any;
					},
					set(record) {
						settings.set(record._id, record.value);
					},
				} satisfies Partial<CachedSettings>,
			},
		});
		({ getUserInfo } = requireFresh<typeof import('./getUserInfo')>(
			require,
			'./getUserInfo',
			'../../lib/utils/lib/getUserPreference',
			'../../lib/utils/getURL',
			'../../lib/statusVisibility/settings',
		));
		// @ts-expect-error __meteor_runtime_config__ is not defined in the type definitions
		global.__meteor_runtime_config__ = {
			ROOT_URL: 'http://localhost:3000',
			ROOT_URL_PATH_PREFIX: '',
		};
	});
	after(() => {
		mock.restoreAll();
		if (originalRuntime) Object.defineProperty(globalThis, '__meteor_runtime_config__', originalRuntime);
		else Reflect.deleteProperty(globalThis, '__meteor_runtime_config__');
	});
	let user: Parameters<typeof getUserInfo>[0];

	beforeEach(() => {
		settings.clear();
		settings.set('Site_Url', 'http://localhost:3000');
		user = {
			_id: '123',
			createdAt: new Date(),
			roles: [],
			type: 'user',
			active: true,
			_updatedAt: new Date(),
		};
	});

	it('should return user info', async () => {
		const userInfo = await getUserInfo(user);

		expect(userInfo).to.deep.include({
			_id: '123',
			type: 'user',
			roles: [],
			active: true,
			email: undefined,
			avatarUrl: 'http://localhost:3000/avatar/undefined',
			settings: {
				calendar: {},
				profile: {},
				preferences: {},
			},
		});
		expect(userInfo._updatedAt).to.be.instanceOf(Date);
		expect(userInfo.createdAt).to.be.instanceOf(Date);
	});

	it("should NOT return user preferences when 'pullPreferences' param is false", async () => {
		const userInfo = await getUserInfo(user, false);
		expect(userInfo.settings).to.not.have.property('preferences');
	});

	describe('email handling', () => {
		it('should not include email if no emails are present', async () => {
			user.emails = [];
			const userInfo = await getUserInfo(user);
			expect(userInfo.email).to.equal(undefined);
		});

		it('should include email if one email is present and verified', async () => {
			user.emails = [{ address: 'test@example.com', verified: true }];
			const userInfo = await getUserInfo(user);
			expect(userInfo.email).to.deep.equal('test@example.com');
		});

		it('should not include email if one email is present and not verified', async () => {
			user.emails = [{ address: 'test@example.com', verified: false }];
			const userInfo = await getUserInfo(user);
			expect(userInfo.email).to.equal(undefined);
		});

		it('should include email if multiple emails are present and one is verified', async () => {
			user.emails = [
				{ address: 'test@example.com', verified: false },
				{ address: 'test2@example.com', verified: true },
			];
			const userInfo = await getUserInfo(user);
			expect(userInfo.email).to.deep.equal('test2@example.com');
		});

		it('should not include email if multiple emails are present and none are verified', async () => {
			user.emails = [
				{ address: 'test@example.com', verified: false },
				{ address: 'test2@example.com', verified: false },
			];
			const userInfo = await getUserInfo(user);
			expect(userInfo.email).to.equal(undefined);
		});
	});

	describe('outlook calendar settings', () => {
		beforeEach(() => {
			settings.set('Outlook_Calendar_Enabled', true);
			settings.set('Outlook_Calendar_Exchange_Url', 'https://outlook.office365.com/');
			settings.set('Outlook_Calendar_Outlook_Url', 'https://outlook.office365.com/owa/#calendar/view/month');
			settings.set('Outlook_Calendar_Url_Mapping', JSON.stringify({}));
			user.emails = [{ address: 'test@example.com', verified: true }];
		});

		it('should return empty calendar settings if Outlook is disabled', async () => {
			settings.set('Outlook_Calendar_Enabled', false);
			const userInfo = await getUserInfo(user);
			expect(userInfo.settings?.calendar).to.deep.equal({});
		});

		it('should return calendar settings with Outlook enabled and default URLs', async () => {
			const userInfo = await getUserInfo(user);
			expect(userInfo.settings?.calendar?.outlook).to.deep.equal({
				Enabled: true,
				Exchange_Url: 'https://outlook.office365.com/',
				Outlook_Url: 'https://outlook.office365.com/owa/#calendar/view/month',
			});
		});

		it('should return calendar settings with Outlook enabled and domain mapping', async () => {
			settings.set(
				'Outlook_Calendar_Url_Mapping',
				JSON.stringify({
					'example.com': { Exchange_Url: 'https://custom.exchange.com/', Outlook_Url: 'https://custom.outlook.com/' },
				}),
			);
			const userInfo = await getUserInfo(user);
			expect(userInfo.settings?.calendar).to.deep.equal({
				outlook: {
					Enabled: true,
					Exchange_Url: 'https://custom.exchange.com/',
					Outlook_Url: 'https://custom.outlook.com/',
				},
			});
		});

		it('should return calendar settings with outlook disabled but enabled for specific domain', async () => {
			settings.set('Outlook_Calendar_Enabled', false);
			settings.set(
				'Outlook_Calendar_Url_Mapping',
				JSON.stringify({
					'specific.com': { Enabled: true, Exchange_Url: 'https://specific.exchange.com/', Outlook_Url: 'https://specific.outlook.com/' },
				}),
			);
			user.emails = [{ address: 'me@specific.com', verified: true }];
			const userInfo = await getUserInfo(user);
			expect(userInfo.settings?.calendar).to.deep.equal({
				outlook: {
					Enabled: true,
					Exchange_Url: 'https://specific.exchange.com/',
					Outlook_Url: 'https://specific.outlook.com/',
				},
			});
		});

		it('should return calendar settings with Outlook enabled and default mapping for unknown domain', async () => {
			user.emails = [{ address: 'unknown@example.com', verified: true }];
			const userInfo = await getUserInfo(user);
			expect(userInfo.settings?.calendar).to.deep.equal({
				outlook: {
					Enabled: true,
					Exchange_Url: 'https://outlook.office365.com/',
					Outlook_Url: 'https://outlook.office365.com/owa/#calendar/view/month',
				},
			});
		});

		it('should handle invalid JSON in Outlook_Calendar_Url_Mapping', async () => {
			settings.set('Outlook_Calendar_Url_Mapping', 'invalid json');
			const userInfo = await getUserInfo(user);
			expect(userInfo.settings?.calendar).to.deep.equal({
				outlook: {
					Enabled: true,
					Exchange_Url: 'https://outlook.office365.com/',
					Outlook_Url: 'https://outlook.office365.com/owa/#calendar/view/month',
				},
			});
		});
	});

	describe('version update banner filtering', () => {
		beforeEach(() => {
			mockInfoVersion.returns('7.5.0');
		});

		it('should filter out versionUpdate banners for versions <= current installed', async () => {
			user.banners = {
				'versionUpdate-6_2_0': {
					id: 'versionUpdate-6_2_0',
					priority: 10,
					title: 'Update',
					text: 'New version',
					modifiers: [],
					link: '',
					read: false,
				},
			};
			const userInfo = await getUserInfo(user);
			expect(userInfo.banners).to.deep.equal({});
		});

		it('should keep versionUpdate banners for versions > current installed', async () => {
			user.banners = {
				'versionUpdate-8_0_0': {
					id: 'versionUpdate-8_0_0',
					priority: 10,
					title: 'Update',
					text: 'New version',
					modifiers: [],
					link: '',
					read: false,
				},
			};
			const userInfo = await getUserInfo(user);
			expect(userInfo.banners).to.have.property('versionUpdate-8_0_0');
		});

		it('should keep non-versionUpdate banners unchanged', async () => {
			user.banners = {
				'other-banner': { id: 'other-banner', priority: 10, title: 'Other', text: 'Other banner', modifiers: [], link: '', read: false },
			};
			const userInfo = await getUserInfo(user);
			expect(userInfo.banners).to.have.property('other-banner');
		});
	});
});
